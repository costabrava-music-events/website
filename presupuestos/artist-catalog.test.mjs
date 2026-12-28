import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { artistId, artistDocumentId, artistQuoteItem, mergeArtistImport, normalizeArtist, parseArtistExport } from "./artist-catalog.mjs";

const exported = {
  email: "Artist@Example.test", name: "Example", formats: ["Guitar"], area: "Girona",
  links: ["https://example.test"], pricing_notes: "Confirm per event", missing: [],
  notes: "Private", status: "approved", client_description: "Live guitar", client_price: "",
};
const approved = normalizeArtist({
  email: exported.email, name: exported.name, formats: "Guitar", area: "Girona",
  pricingNotes: "Confirm per event", notes: "Private", clientDescription: "Live guitar",
  status: "approved",
});

test("imports are pending, deduplicated and validated", () => {
  const [artist] = parseArtistExport({ version: 1, artists: [exported] });
  assert.equal(artist.email, "artist@example.test");
  assert.equal(artist.status, "pending_review");
  assert.throws(() => parseArtistExport({ version: 1, artists: [exported, exported] }));
  assert.throws(() => parseArtistExport({ version: 1, artists: [{ ...exported, formats: "Guitar" }] }));
  assert.throws(() => normalizeArtist({ ...approved, area: " " }));
});

test("quote items require approval and an explicit price and exclude private data", () => {
  assert.throws(() => artistQuoteItem({ ...approved, status: "pending_review" }, 100));
  assert.throws(() => artistQuoteItem(approved, NaN));
  assert.throws(() => artistQuoteItem(approved, -1));
  const item = artistQuoteItem({ ...approved, id: "abc" }, 250);
  assert.deepEqual(item, { id: "artist-abc", name: "Example", description: "Live guitar", qty: 1, price: 250, custom: true });
  assert.equal(JSON.stringify(item).includes("Private"), false);
  assert.equal(JSON.stringify(item).includes("@"), false);
});

test("imports preserve client copy and invalidate approval only on source changes", () => {
  assert.equal(mergeArtistImport(approved, approved), null);
  const merged = mergeArtistImport(approved, { ...approved, pricingNotes: "Changed", clientDescription: "Other" });
  assert.equal(merged.status, "pending_review");
  assert.equal(merged.clientDescription, "Live guitar");
  assert.equal(merged.pricingNotes, "Changed");
});

test("identity uses normalized email and the editor exposes the private menu", async () => {
  assert.equal(await artistId(" Artist@Example.test "), await artistId("artist@example.test"));
  const html = readFileSync(new URL("./index.html", import.meta.url), "utf8");
  assert.match(html, /<details id="artistCatalog">[\s\S]*Consultar artistas colaboradores/);
  assert.match(html, /id="addArtistItem"[^>]*disabled/);
});

test("version 2 supports missing email with stable, distinct identities", async () => {
  const noEmail = { ...exported, email: "", name: "  Example   Band " };
  const [artist] = parseArtistExport({ version: 2, artists: [noEmail] });
  assert.equal(artist.email, "");
  assert.equal(artist.status, "pending_review");
  assert.equal(await artistDocumentId(artist), await artistDocumentId({ email: "", name: "example band" }));
  assert.notEqual(await artistDocumentId(artist), await artistId("example band"));
  assert.equal(await artistDocumentId({ email: exported.email, name: "Anything" }), await artistId(exported.email));
  assert.throws(() => parseArtistExport({ version: 1, artists: [noEmail] }));
  assert.throws(() => parseArtistExport({ version: 2, artists: [noEmail, { ...noEmail, name: "example band" }] }));
  assert.throws(() => parseArtistExport({ version: 2, artists: [noEmail, { ...noEmail, email: "band@example.test" }] }));
  assert.throws(() => parseArtistExport({ version: 2, artists: [{ ...noEmail, email: "invalid" }] }));
  assert.equal(normalizeArtist({ ...artist, contactEmail: "CONTACT@EXAMPLE.TEST" }).contactEmail, "contact@example.test");
  assert.throws(() => normalizeArtist({ ...artist, contactEmail: "invalid" }));
  assert.throws(() => normalizeArtist({ ...approved, contactEmail: "other@example.test" }));
  assert.throws(() => normalizeArtist({ ...artist, name: "" }));
  assert.throws(() => artistQuoteItem(artist, 100));
});
