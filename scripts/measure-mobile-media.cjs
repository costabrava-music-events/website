#!/usr/bin/env node
// Compare two static checkouts with a cold mobile Chromium context.
const fs = require("node:fs");
const http = require("node:http");
const path = require("node:path");
const zlib = require("node:zlib");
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
    const textResource = /^text\//.test(mime[path.extname(file)] || "") ||
      [".js", ".svg"].includes(path.extname(file));
    const acceptsGzip = /\bgzip\b/.test(req.headers["accept-encoding"] || "");
    if (process.env.CBME_GZIP_STATIC === "1" && textResource && acceptsGzip) {
      res.setHeader("Content-Encoding", "gzip");
      res.setHeader("Vary", "Accept-Encoding");
      fs.createReadStream(file).pipe(zlib.createGzip()).pipe(res);
    } else {
      fs.createReadStream(file).pipe(res);
    }
  });
  return new Promise((resolve) => server.listen(0, "127.0.0.1", () => resolve({
    url: "http://127.0.0.1:" + server.address().port, close: () => server.close(),
  })));
}

async function sample(browser, url) {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1,
    isMobile: true, hasTouch: true, reducedMotion: "reduce" });
  try {
    const allowExternalStyles = process.env.CBME_ALLOW_EXTERNAL_STYLES === "1";
    await context.route("**/*", (route) => {
      const request = route.request();
      const sameOrigin = new URL(request.url()).origin === url;
      const allowedExternal = allowExternalStyles && ["stylesheet", "font"].includes(request.resourceType());
      return sameOrigin || allowedExternal ? route.continue() : route.abort();
    });
    await context.addInitScript(() => {
      window.__lcp = { startTime: 0, loadTime: 0, renderTime: 0, tagName: null, source: null, id: null };
      new PerformanceObserver((list) => { for (const entry of list.getEntries()) {
        const element = entry.element;
        window.__lcp = {
          startTime: entry.startTime,
          loadTime: entry.loadTime,
          renderTime: entry.renderTime,
          tagName: element?.tagName || null,
          source: element?.currentSrc || element?.src || entry.url || null,
          id: element?.id || null,
        };
      } })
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
      lcpMs: Math.round(window.__lcp.startTime),
      lcpLoadMs: Math.round(window.__lcp.loadTime),
      lcpRenderMs: Math.round(window.__lcp.renderTime),
      lcpElement: { tagName: window.__lcp.tagName, source: window.__lcp.source, id: window.__lcp.id },
      title: document.title,
      transferBytes: performance.getEntriesByType("resource").reduce((n, r) => n + r.transferSize, 0),
      lcpResource: (() => {
        const resource = performance.getEntriesByName(window.__lcp.source).at(-1);
        return resource ? { url: resource.name, startTimeMs: Math.round(resource.startTime),
          requestStartMs: Math.round(resource.requestStart), responseStartMs: Math.round(resource.responseStart),
          responseEndMs: Math.round(resource.responseEnd), transferBytes: resource.transferSize } : null;
      })(),
      lcpResourceRequests: performance.getEntriesByType("resource")
        .filter((resource) => /logo-hero-white-text-(?:400|512)\.webp/.test(resource.name))
        .map((resource) => ({ url: resource.name, startTimeMs: Math.round(resource.startTime),
          transferBytes: resource.transferSize })),
      navigation: (() => {
        const resource = performance.getEntriesByType("navigation")[0];
        return resource ? { transferBytes: resource.transferSize, encodedBodyBytes: resource.encodedBodySize,
          responseStartMs: Math.round(resource.responseStart), responseEndMs: Math.round(resource.responseEnd),
          domContentLoadedMs: Math.round(resource.domContentLoadedEventEnd) } : null;
      })(),
      stylesheets: [...document.querySelectorAll('link[rel="stylesheet"]')].map((link) => {
        const resource = performance.getEntriesByName(link.href).at(-1);
        return { url: link.href,
          startTimeMs: resource ? Math.round(resource.startTime) : null,
          requestStartMs: resource ? Math.round(resource.requestStart) : null,
          responseStartMs: resource ? Math.round(resource.responseStart) : null,
          responseEndMs: resource ? Math.round(resource.responseEnd) : null,
          durationMs: resource ? Math.round(resource.duration) : null,
          transferBytes: resource?.transferSize ?? null };
      }),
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
    const runCount = Math.max(1, Number.parseInt(process.env.CBME_PERF_RUNS || "3", 10));
    for (let run = 0; run < runCount; run++) {
      result.push({ run: run + 1, baseline: await sample(browser, servers[0].url),
        candidate: await sample(browser, servers[1].url) });
    }
    console.log(JSON.stringify({ capturedAt: new Date().toISOString(),
      comparisonUrl: process.env.CBME_PERF_PUBLIC_URL || "https://costabravamusicevents.com/",
      route: "/", browserVersion: browser.version(), viewport: "390x844", deviceScaleFactor: 1,
      latencyMs: 150, downloadBytesPerSecond: 200000, cpuThrottling: "none",
      externalRequests: process.env.CBME_ALLOW_EXTERNAL_STYLES === "1" ? "stylesheets-and-fonts" : "blocked",
      compression: process.env.CBME_GZIP_STATIC === "1" ? "gzip" : "none",
      cache: "cold", samples: result }, null, 2));
  } finally { await browser?.close(); servers.forEach((s) => s.close()); }
})().catch((error) => { console.error(error.message); process.exitCode = 1; });
