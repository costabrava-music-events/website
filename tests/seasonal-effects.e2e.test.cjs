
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

async function openHomeAt(instant) {
  const page = await browser.newPage();
  await page.clock.install({ time: new Date(instant) });
  await page.route("**/*", async (route) => {
    if (new URL(route.request().url()).protocol === "file:") {
      await route.continue();
      return;
    }
    await route.abort();
  });
  await page.goto(pageUrl, { waitUntil: "domcontentloaded" });
  return page;
}

test("shows the Santa logo through January 6 and restores the original at the deadline", async () => {
  const page = await openHomeAt("2027-01-06T23:59:30+01:00");
  try {
    const logo = page.locator('img[alt*="Costa Brava Music Events" i]').first();
    assert.ok(await logo.getAttribute("src"), "the home page should include the branded logo");

    await page.waitForFunction(() =>
      document.querySelector('img[alt*="Costa Brava Music Events" i]')
        ?.getAttribute("src")
        ?.endsWith("cbme-christmas-logo.png")
    );
    const originalSrc = await logo.getAttribute("data-cbme-original-src");
    assert.ok(originalSrc, "the seasonal script should retain the original logo source");
    assert.equal(await page.locator(".cbme-snowfall").count(), 1);
    assert.ok(await logo.evaluate((image) => image.complete && image.naturalWidth > 0));

    await page.clock.fastForward(30_000);
    assert.equal(await logo.getAttribute("src"), originalSrc);
    assert.equal(await page.locator(".cbme-snowfall").count(), 0);
  } finally {
    await page.close();
  }

  const afterEpiphany = await openHomeAt("2027-01-07T00:00:01+01:00");
  try {
    const logo = afterEpiphany.locator('img[alt*="Costa Brava Music Events" i]').first();
    assert.ok((await logo.getAttribute("src")).includes("logo-hero-white-text-512"));
    assert.equal(await afterEpiphany.locator(".cbme-snowfall").count(), 0);
  } finally {
    await afterEpiphany.close();
  }
});
