const assert = require("node:assert/strict");
const fs = require("node:fs");
const http = require("node:http");
const path = require("node:path");
const { after, before, test } = require("node:test");
const { chromium } = require("playwright");

const root = path.resolve(__dirname, "..");
const contentTypes = {
  ".css": "text/css; charset=utf-8",
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".webp": "image/webp",
};
let browser;
let server;
let baseUrl;

before(async () => {
  server = http.createServer((request, response) => {
    const pathname = decodeURIComponent(new URL(request.url, "http://127.0.0.1").pathname);
    const relativePath = pathname === "/" ? "index.html" : pathname.replace(/^\/+/, "");
    const filePath = path.resolve(root, relativePath);
    if (!filePath.startsWith(root + path.sep)) {
      response.writeHead(403).end();
      return;
    }

    fs.readFile(filePath, (error, contents) => {
      if (error) {
        response.writeHead(404).end("Not found");
        return;
      }
      response.writeHead(200, {
        "Content-Type": contentTypes[path.extname(filePath)] || "application/octet-stream",
      });
      response.end(contents);
    });
  });
  await new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", resolve);
  });
  baseUrl = `http://127.0.0.1:${server.address().port}/`;

  const launchOptions = { headless: true };
  if (process.env.CBME_CHROME_EXECUTABLE) {
    launchOptions.executablePath = process.env.CBME_CHROME_EXECUTABLE;
  }
  browser = await chromium.launch(launchOptions);
});

after(async () => {
  if (browser) await browser.close();
  if (server?.listening) {
    await new Promise((resolve, reject) => {
      server.close((error) => error ? reject(error) : resolve());
    });
  }
});

async function openHomeWithFormspreeResponse(status) {
  const page = await browser.newPage();
  const requests = [];
  await page.route("**/*", async (route) => {
    const url = new URL(route.request().url());
    if (url.origin === new URL(baseUrl).origin) {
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
  await page.goto(baseUrl, { waitUntil: "domcontentloaded" });
  return { page, requests };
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
    assert.match(requests[0].body, /name="email"[\s\S]*?e2e@example\.test/);
    assert.match(requests[0].body, /name="event_type"[\s\S]*?wedding/);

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
