import test from "node:test";
import assert from "node:assert/strict";
import { createHash, webcrypto } from "node:crypto";
import { readFileSync } from "node:fs";
import {
  advanceClientStage, clientHash, clientIdentityKeys, clientStageForQuote, createClientStore,
  csvCell, isMarketingEligible, marketingCsv, normalizeClientInput, normalizePhone, reviewReason,
  normalizeClientIds, replacePrimaryClientIds, addSecondaryClientId,
} from "./client-directory.mjs";

if (!globalThis.crypto) globalThis.crypto = webcrypto;
const hash = (s) => createHash("sha256").update(s).digest("hex");

function fixture() {
  const data = new Map();
  const doc = (_db, ...parts) => parts.join("/");
  const stamp = () => ({ marker: "server-time" });
  async function runTransaction(_db, callback) {
    const changes = [];
    let writing = false;
    const tx = {
      async get(path) {
        assert.equal(writing, false, "Firestore requires all reads before writes");
        return { exists: () => data.has(path), data: () => structuredClone(data.get(path)) };
      },
      set(path, value) { writing = true; changes.push(() => data.set(path, structuredClone(value))); },
      update(path, value) { writing = true; changes.push(() => data.set(path, { ...data.get(path), ...structuredClone(value) })); },
      delete(path) { writing = true; changes.push(() => data.delete(path)); },
    };
    const result = await callback(tx);
    changes.forEach((commit) => commit());
    return result;
  }
  const store = createClientStore({ db: {}, doc, runTransaction, serverTimestamp: stamp });
  async function link(input, options = {}) {
    return runTransaction({}, async (tx) => {
      const result = await store.prepareQuoteLink(tx, input, options);
      result.write();
      return { id: result.id, outcome: result.outcome };
    });
  }
  return { data, store, link };
}

test("identity normalization is stable and never assumes a phone country", async () => {
  assert.equal(normalizePhone(" +34 600-123-456 "), "+34600123456");
  assert.deepEqual(clientIdentityKeys({ email: "  HELLO@Example.com ", phone: "600 123 456" }),
    ["email:hello@example.com", "phone:600123456"]);
  assert.equal(await clientHash("email:hello@example.com"), hash("email:hello@example.com"));
  assert.throws(() => normalizeClientInput({ email: "invalid" }));
  assert.throws(() => normalizeClientInput({ phone: "abc" }));
});

test("quote creates and links once, advances on sent or accepted and retains consent", async () => {
  const { data, link } = fixture();
  const input = { name: "Test", email: " TEST@example.com ", phone: "+34 600 123 456" };
  const id = hash("email:test@example.com");
  assert.deepEqual(await link(input, { status: "draft", quoteId: "q1", language: "ca" }), { id, outcome: "created" });
  assert.equal(data.get("clientContacts/" + id).language, "ca");
  assert.equal(data.get("clientContacts/" + id).marketingStatus, "unknown");
  assert.equal(data.get("clientIdentityKeys/" + hash("phone:+34600123456")).clientId, id);
  data.get("clientContacts/" + id).marketingStatus = "opt_out";
  assert.deepEqual(await link(input, { status: "sent", previousStatus: "draft", quoteId: "q1" }), { id, outcome: "linked" });
  assert.equal(data.get("clientContacts/" + id).stage, "quoted");
  assert.equal(data.get("clientContacts/" + id).marketingStatus, "opt_out");
  assert.ok(data.has("clientContacts/" + id + "/interactions/" + hash("quote:q1:sent")));
  await link(input, { status: "accepted", previousStatus: "sent", quoteId: "q1" });
  assert.equal(data.get("clientContacts/" + id).stage, "customer");
  await link(input, { status: "draft", previousStatus: "accepted", quoteId: "q1" });
  assert.equal(data.get("clientContacts/" + id).stage, "customer");
});

test("missing identities do not create a contact and conflicting identities do not write", async () => {
  const { data, link } = fixture();
  assert.equal((await link({})).outcome, "missing");
  assert.equal(data.size, 0);
  await link({ name: "A", email: "a@example.com" });
  await link({ name: "B", phone: "+34600123456" });
  const before = structuredClone(data);
  await assert.rejects(link({ name: "A", email: "a@example.com", phone: "+34600123456" }), /distintas/);
  assert.deepEqual(data, before);
  await assert.rejects(link({ email: "other@example.com", phone: "+34600123456" }, { preferredId: hash("email:a@example.com") }), /distintas/);
});

test("manual edits maintain identity indexes and prevent duplicate creation", async () => {
  const { data, store } = fixture();
  const id = await store.saveContact({ name: "A", email: "a@example.com", marketingStatus: "unknown" });
  await assert.rejects(store.saveContact({ name: "Duplicate", email: "a@example.com" }), /distintas/);
  await store.saveContact({ name: "A", email: "b@example.com", phone: "+34600123456", marketingStatus: "opt_in", marketingEvidence: "test authorization" }, id);
  assert.equal(data.has("clientIdentityKeys/" + hash("email:a@example.com")), false);
  assert.equal(data.get("clientIdentityKeys/" + hash("email:b@example.com")).clientId, id);
  assert.equal(data.get("clientContacts/" + id).marketingStatus, "opt_in");
  await assert.rejects(store.saveContact({ email: "c@example.com", marketingStatus: "opt_in" }), /evidencia/);
});

test("marketing export requires documented opt-in and neutralizes spreadsheet formulas", () => {
  const authorized = { name: '=HYPERLINK("x")', email: "a@example.com", language: "ca", tags: ["test"],
    marketingStatus: "opt_in", marketingEvidence: "permission", marketingUpdatedAt: new Date() };
  assert.equal(isMarketingEligible(authorized), true);
  assert.equal(isMarketingEligible({ ...authorized, marketingStatus: "opt_out" }), false);
  assert.equal(isMarketingEligible({ ...authorized, marketingEvidence: "" }), false);
  assert.equal(isMarketingEligible({ ...authorized, marketingUpdatedAt: null }), false);
  const csv = marketingCsv([authorized, { ...authorized, email: "excluded@example.com", marketingStatus: "unknown" }]);
  assert.match(csv, /"'=HYPERLINK/);
  assert.doesNotMatch(csv, /excluded@example.com/);
  assert.equal(csvCell('a"b'), '"a""b"');
  assert.equal(csvCell("  +formula"), '"\'  +formula"');
});

test("quote statuses do not downgrade the client", () => {
  assert.equal(clientStageForQuote("accepted"), "customer");
  assert.equal(clientStageForQuote("discarded"), "inquiry");
  assert.equal(advanceClientStage("customer", "quoted"), "customer");
});

test("shared phone normalization cases", () => {
  const cases = JSON.parse(readFileSync(new URL("./client-identity-cases.json", import.meta.url), "utf8"));
  for (const { input, expected } of cases) assert.equal(normalizePhone(input) || null, expected, input);
});

test("orphaned candidate IDs cannot overwrite an existing contact", async () => {
  const { data, link, store } = fixture();
  const id = hash("email:a@example.com");
  data.set("clientContacts/" + id, { name: "Existing", email: "b@example.com", phone: "" });
  const before = structuredClone(data);
  await assert.rejects(link({ name: "New", email: "a@example.com" }), /distintas/);
  await assert.rejects(store.saveContact({ name: "New", email: "a@example.com" }), /distintas/);
  assert.deepEqual(data, before);
});

test("an existing opt-in cannot be transferred to a different email automatically", async () => {
  const { data, store, link } = fixture();
  const id = await store.saveContact({ email: "old@example.com", marketingStatus: "opt_in", marketingEvidence: "permission for old email" });
  const before = structuredClone(data);
  await assert.rejects(store.saveContact({ email: "new@example.com", marketingStatus: "opt_in", marketingEvidence: "permission for old email" }, id), /nueva referencia/);
  assert.deepEqual(data, before);
  await store.saveContact({ email: "new@example.com", marketingStatus: "opt_in", marketingEvidence: "permission for new email" }, id);
  assert.equal(data.get("clientContacts/" + id).email, "new@example.com");
  await assert.rejects(store.saveContact({ phone: "+34600123456", marketingStatus: "opt_in", marketingEvidence: "phone record" }), /añade un correo/);
  const phoneId = await store.saveContact({ phone: "+34600123456" });
  Object.assign(data.get("clientContacts/" + phoneId), { marketingStatus: "opt_in", marketingEvidence: "legacy phone record" });
  await assert.rejects(link({ email: "other@example.com", phone: "+34600123456" }), /autorización comercial/);
});

test("review lookup only queries pending mail and presents known reasons", async () => {
  let constraints;
  const store = createClientStore({
    db: {}, collection: (_db, name) => name,
    where: (...args) => args,
    query: (...args) => { constraints = args; return args; },
    getDocs: async () => ({ docs: [
      { id: "old", data: () => ({ receivedAt: new Date("2026-01-01"), reason: "missing_identity" }) },
      { id: "new", data: () => ({ receivedAt: new Date("2026-12-01"), reason: "marketing_identity_review" }) },
    ] }),
  });
  assert.deepEqual((await store.listReviews()).map((entry) => entry.id), ["new", "old"]);
  assert.deepEqual(constraints, ["clientMailIntake", ["status", "==", "review"]]);
  assert.equal(reviewReason("marketing_identity_review"), "Revisar autorización del correo");
  assert.equal(reviewReason("identity_conflict"), "Identidades en conflicto");
});

test("quote contacts preserve the primary, deduplicate and enforce the five-contact limit", () => {
  const [a, b, c, d, e, f] = "abcdef".split("").map((letter) => letter.repeat(64));
  assert.deepEqual(normalizeClientIds(a, [b, a, "bad", b]), [a, b]);
  assert.deepEqual(replacePrimaryClientIds(a, b, [a, b, c]), [b, c]);
  assert.deepEqual(replacePrimaryClientIds(a, "", [a, b, c]), [b, c]);
  assert.deepEqual(addSecondaryClientId(a, [a, b, c, d], e), [a, b, c, d, e]);
  assert.throws(() => addSecondaryClientId(a, [a, b, c, d, e], f), /cinco/);
  assert.throws(() => addSecondaryClientId(a, [a, b], b), /ya está/);
  assert.throws(() => addSecondaryClientId("", [], b), /principal/);
});

test("quote history includes secondary and legacy primary links without duplicates", async () => {
  const id = "a".repeat(64), constraints = [];
  const snapshot = (key) => ({ id: key, data: () => ({ clientId: id }) });
  const store = createClientStore({
    db: {}, collection: (_db, name) => name,
    where: (...args) => args,
    query: (collection, constraint) => { constraints.push(constraint); return constraint; },
    getDocs: async (constraint) => ({ docs: constraint[1] === "array-contains" ?
      [snapshot("both"), snapshot("secondary")] : [snapshot("both"), snapshot("legacy")] }),
  });
  assert.deepEqual((await store.listQuotes(id)).map((quote) => quote.id), ["both", "secondary", "legacy"]);
  assert.deepEqual(constraints, [["clientIds", "array-contains", id], ["clientId", "==", id]]);
});

test("name-only quotes use stable per-quote identities and never merge homonyms", async () => {
  const { data, link, store } = fixture();
  const first = await link({ name: "Alex Example" }, { quoteId: "q1", status: "draft" });
  assert.equal(first.id, hash("quote:q1"));
  assert.deepEqual(await link({ name: "Alex Example" }, { quoteId: "q1", preferredId: first.id, status: "sent" }),
    { id: first.id, outcome: "linked" });
  const second = await link({ name: "Alex Example" }, { quoteId: "q2" });
  assert.notEqual(first.id, second.id);
  assert.equal([...data.keys()].filter((key) => key.startsWith("clientIdentityKeys/")).length, 0);
  await assert.rejects(link({ name: "Different Person" }, { quoteId: "q1" }), /Selecciona una ficha/);
  const replacementId = hash("quote:q1:name:different person");
  const replacement = await link({ name: "Different Person" }, { quoteId: "q1", namedClientId: replacementId });
  assert.equal(replacement.id, replacementId);
  assert.equal(data.get("clientContacts/" + first.id).name, "Alex Example");
  assert.equal((await link({ name: "Different Person" }, { quoteId: "q1", namedClientId: replacementId })).id, replacementId);
  const manual = await store.saveContact({ name: "Alex Example" });
  const other = await store.saveContact({ name: "Alex Example" });
  assert.notEqual(manual, other);
  assert.equal((await link({ name: "Alex Example" }, { quoteId: "q3", preferredId: manual })).id, manual);
  await link({ name: "Alex Example", email: "alex@example.com" }, { quoteId: "q3", preferredId: manual });
  assert.equal(data.get("clientIdentityKeys/" + hash("email:alex@example.com")).clientId, manual);
  assert.equal(data.get("clientContacts/" + manual).email, "alex@example.com");
  await assert.rejects(link({ name: "Different Person", email: "other@example.com" }, { quoteId: "q3", preferredId: other }), /no coincide/);
});

test("re-authorizing after opt-out requires new evidence and a fresh server timestamp", async () => {
  const { data, store } = fixture();
  const id = await store.saveContact({ email: "a@example.com", marketingStatus: "opt_out", marketingEvidence: "unsubscribe" });
  data.get("clientContacts/" + id).marketingUpdatedAt = new Date("2026-01-01");
  const before = structuredClone(data);
  await assert.rejects(store.saveContact({ email: "a@example.com", marketingStatus: "opt_in", marketingEvidence: "unsubscribe" }, id), /nueva referencia/);
  assert.deepEqual(data, before);
  await store.saveContact({ email: "a@example.com", marketingStatus: "opt_in", marketingEvidence: "new authorization" }, id);
  assert.deepEqual(data.get("clientContacts/" + id).marketingUpdatedAt, { marker: "server-time" });
});

test("name lookup normalizes whitespace and case without choosing a homonym", async () => {
  const store = createClientStore({ db: {}, collection: () => ({}), getDocs: async () => ({ docs: [
    { id: "a", data: () => ({ name: "Alex Example" }) },
    { id: "b", data: () => ({ name: "ALEX  EXAMPLE" }) },
    { id: "c", data: () => ({ name: "Someone Else" }) },
  ] }) });
  assert.deepEqual((await store.findClientsByName(" alex   example ")).map((client) => client.id).sort(), ["a", "b"]);
});
