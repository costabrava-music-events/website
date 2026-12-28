const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const path = require("node:path");
const { after, before, test } = require("node:test");
const { chromium } = require("playwright");

const root = path.resolve(__dirname, "..");
const origin = "https://costabravamusicevents.com";
const locales = ["es", "ca", "en", "fr", "de"];
const services = {
  dj: "dj-bodas-costa-brava.html",
  sound: "alquiler-sonido-eventos-girona.html",
  decor: "decoracion-eventos-costa-brava.html",
};
const guides = { es: "guias-locales.html", ca: "guies-locals.html", en: "local-guides.html", fr: "local-guides.html", de: "local-guides.html" };

// Reproduce the selectors and relative paths used by main.js before French and German were added.
const legacyScript = `(() => {
  const path = location.pathname;
  const locale = path.endsWith("/ca/") ? "ca" : path.endsWith("/en/") ? "en" : "es";
  const prefix = locale === "es" ? "./" : "../";
  const services = ${JSON.stringify(services)};
  const guides = { es: "guias-locales.html", ca: "guies-locals.html", en: "local-guides.html" };
  document.querySelectorAll("[data-service-link]").forEach((node) => {
    const slug = services[node.getAttribute("data-service-link")];
    if (slug) node.setAttribute("href", prefix + locale + "/" + slug);
  });
  document.querySelector("#local-guides-link")?.setAttribute("href", prefix + locale + "/" + guides[locale]);
  document.querySelector("#blog-link")?.setAttribute("href", prefix + locale + "/blog.html");
})();`;

let browser;
before(async () => {
  const options = { headless: true };
  if (process.env.CBME_CHROME_EXECUTABLE) options.executablePath = process.env.CBME_CHROME_EXECUTABLE;
  browser = await chromium.launch(options);
});
after(async () => { if (browser) await browser.close(); });

async function openHomepage(locale, mode) {
  const page = await browser.newPage();
  await page.route("**/*", async (route) => {
    const url = new URL(route.request().url());
    if (url.origin !== origin) return route.abort();
    const home = locale === "es" ? "/" : `/${locale}/`;
    if (url.pathname === home && route.request().resourceType() === "document") {
      const file = locale === "es" ? "index.html" : `${locale}/index.html`;
      return route.fulfill({ contentType: "text/html", body: readFileSync(path.join(root, file)) });
    }
    if (url.pathname === "/assets/js/main.js" && mode !== "static") {
      const body = mode === "legacy" ? legacyScript : readFileSync(path.join(root, "assets/js/main.js"));
      return route.fulfill({ contentType: "text/javascript", body });
    }
    return route.abort();
  });
  await page.goto(`${origin}${locale === "es" ? "/" : `/${locale}/`}`, { waitUntil: "domcontentloaded" });
  return page;
}

for (const mode of ["static", "current", "legacy"]) {
  test(`homepage links stay in their locale with ${mode} JavaScript`, async () => {
    for (const locale of locales) {
      const page = await openHomepage(locale, mode);
      try {
        const links = await page.locator("a[data-service-id], a[data-service-link]").evaluateAll((nodes) =>
          nodes.map((node) => ({ key: node.getAttribute("data-service-id") || node.getAttribute("data-service-link"), href: node.href })));
        assert.equal(links.length, Object.keys(services).length, locale);
        assert.deepEqual(links.map(({ key }) => key).sort(), Object.keys(services).sort(), locale);
        for (const { key, href } of links) {
          assert.equal(href, `${origin}/${locale}/${services[key]}`, `${locale} ${key} ${mode}`);
          assert.ok(readFileSync(path.join(root, locale, services[key])).length > 0);
        }
        for (const [label, slug] of [["footer_local_guides", guides[locale]], ["footer_blog", "blog.html"]]) {
          const href = await page.locator(`a[data-i18n="${label}"]`).evaluate((node) => node.href);
          assert.equal(href, `${origin}/${locale}/${slug}`, `${locale} ${label} ${mode}`);
        }
      } finally {
        await page.close();
      }
    }
  });
}
