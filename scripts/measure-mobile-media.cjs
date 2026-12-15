#!/usr/bin/env node
// Compare two static checkouts with a cold mobile Chromium context.
const fs = require("node:fs");
const http = require("node:http");
const path = require("node:path");
const { chromium } = require(process.env.CBME_PLAYWRIGHT_MODULE || "playwright");

const mime = { ".html": "text/html", ".css": "text/css", ".js": "text/javascript", ".webp": "image/webp",
  ".jpg": "image/jpeg", ".png": "image/png", ".svg": "image/svg+xml", ".mp4": "video/mp4" };
function serve(root) {
  root = path.resolve(root);
  const server = http.createServer((req, res) => {
    let file;
    try { file = path.resolve(root, "." + decodeURIComponent(new URL(req.url, "http://localhost").pathname)); }
    catch { res.writeHead(400).end(); return; }
    if (file !== root && !file.startsWith(root + path.sep)) { res.writeHead(403).end(); return; }
    if (fs.existsSync(file) && fs.statSync(file).isDirectory()) file = path.join(file, "index.html");
    if (!fs.existsSync(file) || !fs.statSync(file).isFile()) { res.writeHead(404).end(); return; }
    res.setHeader("Content-Type", mime[path.extname(file)] || "application/octet-stream");
    res.setHeader("Cache-Control", "no-store");
    fs.createReadStream(file).pipe(res);
  });
  return new Promise((resolve) => server.listen(0, "127.0.0.1", () => resolve({
    url: "http://127.0.0.1:" + server.address().port, close: () => server.close(),
  })));
}

async function sample(browser, url) {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1,
    isMobile: true, hasTouch: true, reducedMotion: "reduce" });
  try {
    await context.route("**/*", (route) => new URL(route.request().url()).origin === url ? route.continue() : route.abort());
    await context.addInitScript(() => {
      window.__lcp = 0;
      new PerformanceObserver((list) => { for (const entry of list.getEntries()) window.__lcp = entry.startTime; })
        .observe({ type: "largest-contentful-paint", buffered: true });
    });
    const page = await context.newPage();
    const cdp = await context.newCDPSession(page);
    await cdp.send("Network.enable");
    await cdp.send("Network.emulateNetworkConditions", { offline: false, latency: 150,
      downloadThroughput: 200000, uploadThroughput: 93750, connectionType: "cellular4g" });
    await page.goto(url + "/", { waitUntil: "domcontentloaded" });
    await page.waitForTimeout(10000);
    const initial = await page.evaluate(() => ({
      lcpMs: Math.round(window.__lcp),
      transferBytes: performance.getEntriesByType("resource").reduce((n, r) => n + r.transferSize, 0),
    }));
    const cards = await page.evaluate(async () => {
      const imgs = [...document.images].filter((img) => /(?:onedaydj|flamenco)(?:-|\.)/.test(img.src));
      await Promise.all(imgs.map(async (img) => { img.loading = "eager"; await img.decode().catch(() => {}); }));
      const urls = new Set(imgs.map((img) => img.currentSrc || img.src));
      const entries = performance.getEntriesByType("resource").filter((r) => urls.has(r.name));
      return { images: imgs.length, transferBytes: entries.reduce((n, r) => n + r.transferSize, 0),
        encodedBytes: entries.reduce((n, r) => n + r.encodedBodySize, 0) };
    });
    return { ...initial, cards };
  } finally { await context.close(); }
}

(async () => {
  if (!process.argv[2] || !process.argv[3]) throw Error("Usage: node scripts/measure-mobile-media.cjs BASELINE_ROOT CANDIDATE_ROOT");
  const servers = await Promise.all(process.argv.slice(2, 4).map(serve));
  let browser;
  try {
    browser = await chromium.launch({ headless: true, ...(process.env.CBME_CHROME_EXECUTABLE ?
      { executablePath: process.env.CBME_CHROME_EXECUTABLE } : {}) });
    const result = [];
    for (let run = 0; run < 3; run++) {
      result.push({ run: run + 1, baseline: await sample(browser, servers[0].url),
        candidate: await sample(browser, servers[1].url) });
    }
    console.log(JSON.stringify({ viewport: "390x844", latencyMs: 150, downloadBytesPerSecond: 200000,
      externalRequests: "blocked", cache: "cold", samples: result }, null, 2));
  } finally { await browser?.close(); servers.forEach((s) => s.close()); }
})().catch((error) => { console.error(error.message); process.exitCode = 1; });
