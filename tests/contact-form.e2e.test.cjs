
const assert = require("node:assert/strict");
const path = require("node:path");
const { pathToFileURL } = require("node:url");
const { after, before, test } = require("node:test");
const { chromium } = require("playwright");

const root = path.resolve(__dirname, "..");
const pageUrl = pathToFileURL(path.join(root, "index.html")).href;
let browser;

before(async () => {
  const launchOptions = { headless: true };
  if (process.env.CBME_CHROME_EXECUTABLE) {
    launchOptions.executablePath = process.env.CBME_CHROME_EXECUTABLE;
  }
  browser = await chromium.launch(launchOptions);
});

after(async () => {
  if (browser) await browser.close();
});

async function openHomeWithFormspreeResponse(status, { preconsent = true } = {}) {
  const page = await browser.newPage();
  const requests = [];
  const externalRequests = [];
  if (preconsent) await page.addInitScript(() => {
    try { localStorage.setItem("cbme_analytics_consent_v1", "granted"); } catch (_error) {}
  });
  await page.route("**/*", async (route) => {
    const url = new URL(route.request().url());
    if (url.protocol === "https:") externalRequests.push(url.href);
    if (url.protocol === "file:") {
      await route.continue();
      return;
    }
    if (url.hostname === "formspree.io") {
      const request = route.request();
      if (request.method() === "OPTIONS") {
        await route.fulfill({
          status: 204,
          headers: {
            "Access-Control-Allow-Origin": "*",
            "Access-Control-Allow-Methods": "POST, OPTIONS",
            "Access-Control-Allow-Headers": "accept, content-type",
          },
        });
        return;
      }
      requests.push({
        url: request.url(),
        method: request.method(),
        body: request.postDataBuffer()?.toString("utf8") || "",
      });
      await route.fulfill({
        status,
        contentType: "application/json",
        headers: { "Access-Control-Allow-Origin": "*" },
        body: JSON.stringify({ ok: status < 400 }),
      });
      return;
    }
    await route.abort();
  });
  await page.goto(pageUrl, { waitUntil: "domcontentloaded" });
  return { page, requests, externalRequests };
}

async function fillRequiredAndOptionalFields(page) {
  const form = page.locator("#contact-form");
  await form.locator('input[name="name"]').fill("E2E Test Client");
  await form.locator('input[name="email"]').fill("e2e@example.test");
  await form.locator('textarea[name="message"]').fill("Automated form delivery check.");
  await form.locator("details summary").click();
  await form.locator('input[name="phone"]').fill("+34123456789");
  await form.locator('input[name="event_location"]').fill("Girona");
  await form.locator('input[name="event_date"]').fill("2027-06-12");
  await form.locator('input[name="guest_count"]').fill("72");
  await form.locator('select[name="event_type"]').selectOption("wedding");
}

test("sends the quote form, confirms success, and records one lead after Formspree accepts it", async () => {
  const { page, requests } = await openHomeWithFormspreeResponse(200);
  try {
    await fillRequiredAndOptionalFields(page);
    await page.locator('#contact-form button[type="submit"]').click();
    await page.waitForFunction(() => document.querySelector("[data-form-status]")?.textContent === "Gracias. Hemos recibido tu mensaje.");
    await page.waitForFunction(() => (window.dataLayer || []).some((args) => args[0] === "event" && args[1] === "generate_lead"));

    assert.equal(requests.length, 1);
    assert.ok(requests[0].url.startsWith("https://formspree.io/f/"));
    assert.equal(requests[0].method, "POST");
    assert.ok(requests[0].body.includes('name="email"'));
    assert.ok(requests[0].body.includes("e2e@example.test"));
    assert.ok(requests[0].body.includes('name="event_type"'));
    assert.ok(requests[0].body.includes("wedding"));

    const form = page.locator("#contact-form");
    assert.equal(await form.locator('input[name="email"]').inputValue(), "");
    assert.equal(await form.locator('textarea[name="message"]').inputValue(), "");
    assert.equal(await form.locator("[data-form-status]").textContent(), "Gracias. Hemos recibido tu mensaje.");

    const params = await page.evaluate(() => {
      for (const args of window.dataLayer || []) {
        const values = Array.from(args);
        if (values[0] === "event" && values[1] === "generate_lead") return values[2];
      }
      return null;
    });
    assert.equal(params.event_type, "wedding");
    assert.equal(params.guest_count_bucket, "51_100");
    assert.equal(params.form_page_path, new URL(page.url()).pathname);
    assert.equal(params.contact_method, "form");
    assert.equal(await page.evaluate(() => (window.dataLayer || []).filter((args) => args[0] === "event" && args[1] === "generate_lead").length), 1);
  } finally {
    await page.close();
  }
});

test("keeps the form retryable and records no lead when Formspree rejects it", async () => {
  const { page, requests } = await openHomeWithFormspreeResponse(422);
  try {
    await fillRequiredAndOptionalFields(page);
    await page.locator('#contact-form button[type="submit"]').click();
    await page.waitForFunction(() => document.querySelector("[data-form-status]")?.textContent === "No se ha podido enviar el mensaje. Inténtalo de nuevo.");

    assert.equal(requests.length, 1);
    assert.equal(await page.locator('#contact-form input[name="email"]').inputValue(), "e2e@example.test");
    assert.equal(await page.locator('#contact-form textarea[name="message"]').inputValue(), "Automated form delivery check.");
    assert.equal(await page.locator('#contact-form button[type="submit"]').isDisabled(), false);
    assert.equal(await page.evaluate(() => (window.dataLayer || []).filter((args) => args[0] === "event" && args[1] === "generate_lead").length), 0);
  } finally {
    await page.close();
  }
});


test("keeps optional event details inside the contact form on desktop and mobile", async () => {
  const { page } = await openHomeWithFormspreeResponse(200);
  try {
    const form = page.locator("#contact-form");
    const details = form.locator("details");
    await details.locator("summary").click();

    for (const viewport of [
      { name: "desktop", width: 1440, height: 1000 },
      { name: "mobile", width: 390, height: 844 },
    ]) {
      await page.setViewportSize({ width: viewport.width, height: viewport.height });
      const layout = await details.evaluate((panel) => {
        const panelRect = panel.getBoundingClientRect();
        const gridRect = panel.parentElement.getBoundingClientRect();
        const controls = Array.from(panel.querySelectorAll("input, select")).map((control) => {
          const rect = control.getBoundingClientRect();
          return { left: rect.left, right: rect.right };
        });
        return {
          panel: { left: panelRect.left, right: panelRect.right },
          grid: { left: gridRect.left, right: gridRect.right },
          controls,
          clientWidth: panel.clientWidth,
          scrollWidth: panel.scrollWidth,
        };
      });

      assert.ok(Math.abs(layout.panel.left - layout.grid.left) <= 1, viewport.name + ": panel should start at the form grid edge");
      assert.ok(Math.abs(layout.panel.right - layout.grid.right) <= 1, viewport.name + ": panel should span the form grid");
      assert.equal(layout.controls.length, 5);
      assert.ok(layout.controls.every((control) => control.left >= layout.panel.left - 1 && control.right <= layout.panel.right + 1), viewport.name + ": event fields should stay inside the panel");
      assert.ok(layout.scrollWidth <= layout.clientWidth + 1, viewport.name + ": panel should not overflow horizontally");
    }
  } finally {
    await page.close();
  }
});

test("keeps analytics off until consent, and sends contact forms after rejection", async () => {
  const { page, requests, externalRequests } = await openHomeWithFormspreeResponse(200, { preconsent: false });
  try {
    await page.getByRole("button", { name: "Rechazar analítica" }).click();
    assert.equal(await page.evaluate(() => Boolean(window.dataLayer)), false);
    await fillRequiredAndOptionalFields(page);
    await page.locator('#contact-form button[type="submit"]').click();
    await page.waitForFunction(() => document.querySelector("[data-form-status]")?.textContent === "Gracias. Hemos recibido tu mensaje.");
    assert.equal(requests.length, 1);
    assert.equal(externalRequests.some((url) => url.includes("googletagmanager.com/gtag")), false);
    assert.equal(await page.evaluate(() => sessionStorage.getItem("cbme_utm_attribution")), null);
    await page.reload({ waitUntil: "domcontentloaded" });
    assert.equal(await page.getByRole("button", { name: "Rechazar analítica" }).count(), 0);
    assert.equal(await page.evaluate(() => Boolean(window.dataLayer)), false);
  } finally {
    await page.close();
  }
});

test("supports consent and revocation from the persistent form control without a footer control", async () => {
  const { page, externalRequests } = await openHomeWithFormspreeResponse(200, { preconsent: false });
  try {
    await page.getByRole("button", { name: "Aceptar analítica" }).click();
    await page.waitForFunction(() => Boolean(window.dataLayer));
    assert.equal(await page.evaluate(() => localStorage.getItem("cbme_analytics_consent_v1")), "granted");
    assert.equal(await page.evaluate(() => sessionStorage.getItem("cbme_utm_attribution") !== null), true);
    assert.equal(await page.locator(".cbme-consent-settings").count(), 0);
    const formPreferences = page.getByRole("button", { name: "Cambiar preferencias de analítica" });
    assert.equal(await formPreferences.count(), 1);
    await formPreferences.click();
    const dialog = page.getByRole("dialog", { name: "Preferencias de analítica" });
    assert.equal(await dialog.isVisible(), true);
    const analyticsOption = dialog.locator('[data-analytics-option]');
    assert.equal(await analyticsOption.isChecked(), true);
    await analyticsOption.uncheck();
    await dialog.getByRole("button", { name: "Guardar preferencias" }).click();
    assert.equal(await page.evaluate(() => document.activeElement?.classList.contains("cbme-form-preferences-trigger")), true);
    await page.evaluate(() => {
      const key = "cbme_analytics_consent_v1";
      localStorage.setItem(key, "denied");
      window.dispatchEvent(new StorageEvent("storage", { key, newValue: "denied" }));
    });
    assert.equal(await page.evaluate(() => window["ga-disable-G-3LVTS738CB"]), true);
    assert.equal(await page.evaluate(() => localStorage.getItem("cbme_analytics_consent_v1")), "denied");
    assert.equal(await page.evaluate(() => sessionStorage.getItem("cbme_utm_attribution")), null);
    assert.ok(externalRequests.some((url) => url.includes("googletagmanager.com/gtag")));
    await page.reload({ waitUntil: "domcontentloaded" });
    assert.equal(await page.evaluate(() => Boolean(window.dataLayer)), false);
  } finally {
    await page.close();
  }
});

test("shows localized privacy copy and a working preference control beside all quote forms", async () => {
  const { page } = await openHomeWithFormspreeResponse(200);
  const routes = [
    ["index.html", "Cambiar preferencias de analítica", "Cancelar"],
    ["ca/index.html", "Canviar les preferències d'analítica", "Cancel·lar"],
    ["en/index.html", "Change analytics preferences", "Cancel"],
    ["fr/index.html", "Modifier mes préférences d’analyse", "Annuler"],
    ["de/index.html", "Analyse-Einstellungen ändern", "Abbrechen"],
    ["contact.html", "Cambiar preferencias de analítica", "Cancelar"],
    ["fr/contact.html", "Modifier mes préférences d’analyse", "Annuler"],
    ["de/contact.html", "Analyse-Einstellungen ändern", "Abbrechen"],
  ];
  try {
    for (const [route, buttonLabel, cancelLabel] of routes) {
      await page.goto(pathToFileURL(path.join(root, route)).href, { waitUntil: "domcontentloaded" });
      const notice = await page.locator('#contact-form [data-i18n="form_privacy"]').textContent();
      assert.match(notice, /Formspree/);
      assert.match(notice, /optional|opcional|facultative|optional/i);
      const trigger = page.getByRole("button", { name: buttonLabel, exact: true });
      assert.equal(await trigger.count(), 1, `${route}: preference trigger should be visible`);
      await trigger.click();
      assert.equal(await page.getByRole("dialog").isVisible(), true, `${route}: preferences dialog should open`);
      await page.getByRole("button", { name: cancelLabel, exact: true }).click();
      assert.equal(await page.evaluate(() => document.activeElement?.classList.contains("cbme-form-preferences-trigger")), true, `${route}: focus should return to the trigger`);
    }
  } finally {
    await page.close();
  }
});

test("offers localized analytics preferences and can configure before choosing", async () => {
  const { page } = await openHomeWithFormspreeResponse(200, { preconsent: false });
  try {
    await page.getByRole("button", { name: "Configurar" }).click();
    await page.getByRole("button", { name: "Cancelar" }).click();
    assert.equal(await page.getByRole("button", { name: "Aceptar analítica" }).isVisible(), true);
    for (const [locale, label] of [["ca", "Rebutjar analítica"], ["en", "Reject analytics"]]) {
      await page.goto(pathToFileURL(path.join(root, locale, "index.html")).href, { waitUntil: "domcontentloaded" });
      assert.equal(await page.getByRole("button", { name: label }).isVisible(), true);
    }
  } finally {
    await page.close();
  }
});
