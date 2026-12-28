const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const http = require("node:http");
const path = require("node:path");
const { after, before, test } = require("node:test");
const { chromium } = require("playwright");

const root = __dirname;
let browser, server, origin;

const mockApp = `
import { bindClientDirectory } from "./client-directory-ui.mjs";
const authorized = {
  id: "a".repeat(64), name: "Cliente autorizado", email: "autorizado@example.test",
  phone: "+34600123456", language: "ca", stage: "quoted", tags: ["empresa"], notes: "",
  marketingStatus: "opt_in", marketingEvidence: "Permiso registrado", marketingUpdatedAt: new Date()
};
let clients = [authorized, {
  ...authorized, id: "b".repeat(64), name: "Cliente sin permiso", email: "sinpermiso@example.test",
  tags: ["particular"], marketingStatus: "opt_out", marketingEvidence: "Baja anterior", marketingUpdatedAt: new Date()
}];
let signedIn = true;
window.primary = ""; window.linkedIds = [];
document.querySelector("#lockScreen").classList.add("is-hidden");
document.querySelector("#quoteApp").classList.remove("is-hidden");
window.directory = bindClientDirectory(document, {
  isAuthorized: () => signedIn,
  getPrimaryId: () => window.primary, getLinkedIds: () => window.linkedIds,
  onUseClient: (client) => { window.primary = client.id; window.linkedIds = [client.id]; window.directory.updateSelection(); return true; },
  onAddClient: (client) => { window.linkedIds.push(client.id); return true; },
  onOpenQuote: (id) => { window.openedQuote = id; },
  store: {
    listClients: async () => clients,
    listQuotes: async () => [{ id: "q1", quoteNumber: "CBME-1", eventName: "Evento", eventDate: "2026-12-01" }],
    listReviews: async () => [{ name: "Consulta", email: "contacto@example.test", reason: "identity_conflict",
      messageId: "mail1", receivedAt: new Date() }],
    saveContact: async (input, id) => {
      const client = { ...input, id: id || "c".repeat(64) };
      clients = clients.filter((entry) => entry.id !== client.id).concat(client);
      return client.id;
    }
  }
});
window.signOutForTest = () => { signedIn = false; window.directory.reset(); };
`;

before(async () => {
  server = http.createServer(async (request, response) => {
    const name = new URL(request.url, "http://localhost").pathname.split("/").pop() || "index.html";
    if (name === "app.js") {
      response.writeHead(200, { "Content-Type": "text/javascript" });
      response.end(mockApp);
      return;
    }
    const files = new Set(["index.html", "styles.css", "data.js", "client-directory-ui.mjs", "client-directory.mjs"]);
    if (!files.has(name)) { response.writeHead(204); response.end(); return; }
    try {
      let body = await fs.readFile(path.join(root, name));
      if (name === "index.html") {
        body = body.toString().replace(/<link[^>]+(?:fonts\.googleapis|fonts\.gstatic)[^>]*>/g, "");
      }
      const type = name.endsWith(".html") ? "text/html" : name.endsWith(".css") ? "text/css" : "text/javascript";
      response.writeHead(200, { "Content-Type": type });
      response.end(body);
    } catch { response.writeHead(404); response.end(); }
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  origin = "http://127.0.0.1:" + server.address().port;
  const launch = { headless: true };
  if (process.env.CBME_CHROME_EXECUTABLE) launch.executablePath = process.env.CBME_CHROME_EXECUTABLE;
  browser = await chromium.launch(launch);
});

after(async () => {
  if (browser) await browser.close();
  if (server) await new Promise((resolve) => server.close(resolve));
});

test("private client directory supports keyboard, history, review, restricted export and reset", async () => {
  for (const width of [375, 1440]) {
    const page = await browser.newPage({ viewport: { width, height: 900 }, acceptDownloads: true });
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await page.route("**/*", (route) => new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
    try {
      await page.goto(origin + "/presupuestos/index.html");
      await page.locator("#clientDirectory > summary").focus();
      await page.keyboard.press("Enter");
      await page.locator("#clientDirectorySelect option").nth(2).waitFor({ state: "attached" });
      await page.locator("#clientDirectorySearch").fill("autorizado");
      assert.equal(await page.locator("#clientDirectorySelect option").count(), 2);
      await page.locator("#clientDirectorySelect").selectOption("a".repeat(64));
      await page.getByText("CBME-1 · Evento · 2026-12-01").click();
      assert.equal(await page.evaluate(() => window.openedQuote), "q1");
      await page.locator("#clientDirectoryUse").click();
      assert.equal(await page.evaluate(() => window.primary), "a".repeat(64));
      await page.locator("#clientDirectorySearch").fill("");
      await page.locator("#clientDirectoryTag").selectOption("particular");
      assert.equal(await page.locator("#clientDirectorySelect option").count(), 2);
      assert.equal(await page.locator("#clientDirectoryExport").isDisabled(), true);
      await page.locator("#clientDirectorySelect").selectOption("b".repeat(64));
      await page.locator("#clientDirectoryAddSecondary").click();
      assert.deepEqual(await page.evaluate(() => [window.primary, ...window.linkedIds]), ["a".repeat(64), "a".repeat(64), "b".repeat(64)]);
      assert.equal(await page.locator("#clientDirectoryAddSecondary").isDisabled(), true);
      await page.locator("#directory-marketingStatus").selectOption("opt_in");
      await page.getByText(/registra una nueva referencia de autorización/).waitFor();
      await page.locator("#directory-marketingStatus").selectOption("opt_out");
      await page.locator("#clientDirectoryEditor button[type=submit]").click();
      await page.getByText("Ficha guardada.", { exact: true }).waitFor();
      await page.locator("#clientDirectoryTag").selectOption("");

      await page.locator("#clientDirectorySearch").fill("sinpermiso@example.test");
      assert.equal(await page.locator("#clientDirectoryExport").isDisabled(), true);
      await page.locator("#clientDirectorySearch").fill("");
      const downloadPromise = page.waitForEvent("download");
      await page.locator("#clientDirectoryExport").click();
      const download = await downloadPromise;
      const csv = await fs.readFile(await download.path(), "utf8");
      assert.match(csv, /autorizado@example\.test/);
      assert.doesNotMatch(csv, /sinpermiso@example\.test/);
      await page.locator("#clientDirectoryNew").click();
      assert.equal(await page.evaluate(() => document.activeElement.id), "directory-name");
      await page.locator("#directory-name").fill("Nueva ficha");
      await page.locator("#directory-email").fill("nueva@example.test");
      await page.locator("#clientDirectoryEditor button[type=submit]").click();
      await page.getByText("Ficha guardada.", { exact: true }).waitFor();
      await page.locator("#clientDirectoryNew").click();
      await page.locator("#directory-name").fill("Cliente autorizado");
      const dialogPromise = page.waitForEvent("dialog");
      const submit = page.locator("#clientDirectoryEditor button[type=submit]").click();
      const dialog = await dialogPromise;
      assert.match(dialog.message(), /fichas con ese nombre/);
      await dialog.dismiss();
      await submit;
      await page.getByText(/Selecciona la ficha existente o confirma/).waitFor();
      await page.locator("#clientMailReviews > summary").click();
      await page.getByText(/Identidades en conflicto.*Mensaje mail1/).waitFor();

      const dimensions = await page.locator("#clientDirectory").evaluate((element) => ({
        scroll: element.scrollWidth, client: element.clientWidth
      }));
      assert.ok(dimensions.scroll <= dimensions.client + 1, JSON.stringify({ width, dimensions }));
      await page.evaluate(() => window.signOutForTest());
      assert.equal(await page.locator("#clientMailReviewsList li").count(), 0);
      assert.equal(await page.locator("#clientDirectorySelect option").count(), 1);
      assert.equal(await page.locator("#clientDirectory").getAttribute("open"), null);
      assert.deepEqual(errors, []);
    } finally { await page.close(); }
  }
});
