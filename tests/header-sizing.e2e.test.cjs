const assert = require("node:assert/strict");
const path = require("node:path");
const { pathToFileURL } = require("node:url");
const { after, before, test } = require("node:test");
const { chromium } = require("playwright");

const root = path.resolve(__dirname, "..");
let browser;

before(async () => {
  const options = { headless: true };
  if (process.env.CBME_CHROME_EXECUTABLE) {
    options.executablePath = process.env.CBME_CHROME_EXECUTABLE;
  }
  browser = await chromium.launch(options);
});

after(async () => {
  if (browser) await browser.close();
});

async function openHome(locale, width, seasonal) {
  const page = await browser.newPage({ viewport: { width, height: 900 } });
  await page.clock.install({
    time: new Date(seasonal ? "2026-12-28T12:00:00+01:00" : "2027-01-08T12:00:00+01:00"),
  });
  await page.route("**/*", (route) =>
    new URL(route.request().url()).protocol === "file:" ? route.continue() : route.abort()
  );
  const relative = locale === "es" ? "index.html" : `${locale}/index.html`;
  await page.goto(pathToFileURL(path.join(root, relative)).href, { waitUntil: "domcontentloaded" });
  await page.waitForFunction((holiday) => {
    const logo = document.querySelector(".cbme-hero-logo");
    return logo && logo.complete && logo.naturalWidth > 0 &&
      (holiday ? logo.currentSrc.includes("cbme-christmas-logo.png") : logo.currentSrc.includes("logo-hero-white-text"));
  }, seasonal);
  return page;
}

test("homepage controls align and both logo variants scale across breakpoints and languages", async () => {
  for (const seasonal of [false, true]) {
    for (const locale of ["es", "ca", "en", "fr", "de"]) {
      const widths = locale === "es" ? [320, 375, 639, 640, 768, 1440] : [320, 640, 1440];
      for (const width of widths) {
        const page = await openHome(locale, width, seasonal);
        try {
          const instagram = page.locator(".cbme-home-instagram:visible");
          const selector = page.locator("#language-selector");
          const select = selector.locator("select");
          const logo = page.locator(".cbme-hero-logo");
          assert.equal(await instagram.count(), 1);
          const [ig, box, input, mark] = await Promise.all(
            [instagram, selector, select, logo].map((element) => element.boundingBox())
          );
          assert.ok(ig && box && input && mark);
          assert.equal(ig.height, 44, `${locale} ${width} Instagram height`);
          assert.equal(box.height, ig.height, `${locale} ${width} selector height`);
          assert.equal(input.height, 44, "the selector retains its touch target");
          assert.ok(box.x >= 0 && box.x + box.width <= width, "selector fits viewport");
          assert.ok(ig.x >= 0 && ig.x + ig.width <= width, "Instagram fits viewport");
          const expected = Math.min(352, Math.max(176, 98 + width * 0.198));
          assert.ok(Math.abs(mark.height - expected) < 1, `logo height ${mark.height} vs ${expected}`);
          await instagram.focus();
          await page.keyboard.press("Tab");
          assert.ok(await select.evaluate((element) => element === document.activeElement));
          assert.notEqual(await select.evaluate((element) => getComputedStyle(element).outlineStyle), "none");
        } finally {
          await page.close();
        }
      }
    }
  }
});
