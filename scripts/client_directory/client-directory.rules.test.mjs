import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";
import { test } from "node:test";

const host = process.env.FIRESTORE_EMULATOR_HOST;
const enabled = !!host && /^127\.0\.0\.1:[0-9]+$/.test(host);

test("private client directory rules restrict and validate writes", { skip: !enabled }, async () => {
  const project = "demo-cbme";
  const base = `http://${host}/v1/projects/${project}/databases/(default)/documents`;
  const root = `projects/${project}/databases/(default)/documents`;
  const id = randomBytes(32).toString("hex");
  const key = randomBytes(32).toString("hex");
  const token = (email, verified = true) => {
    const encode = (value) => Buffer.from(JSON.stringify(value)).toString("base64url");
    const now = Math.floor(Date.now() / 1000);
    return encode({ alg: "none", typ: "JWT" }) + "." + encode({
      iss: `https://securetoken.google.com/${project}`, aud: project, sub: "admin-test",
      user_id: "admin-test", email, email_verified: verified, iat: now, exp: now + 3600,
      firebase: { sign_in_provider: "google.com" },
    }) + ".";
  };
  const rules = readFileSync(new URL("../../firestore.rules", import.meta.url), "utf8");
  const adminEmail = rules.match(/request\.auth\.token\.email in \[\s*'([^']+)'/)[1];
  const admin = token(adminEmail);
  const headers = (auth) => ({ "Content-Type": "application/json", ...(auth ? { Authorization: "Bearer " + auth } : {}) });
  const val = (v) => {
    if (v === null) return { nullValue: null };
    if (Array.isArray(v)) return { arrayValue: { values: v.map(val) } };
    if (typeof v === "number") return { integerValue: String(v) };
    return { stringValue: v };
  };
  const write = (path, data, times = []) => ({
    update: { name: root + "/" + path, fields: Object.fromEntries(Object.entries(data).map(([k, v]) => [k, val(v)])) },
    ...(times.length ? { updateTransforms: times.map((fieldPath) => ({ fieldPath, setToServerValue: "REQUEST_TIME" })) } : {}),
  });
  const commit = (auth, writes) => fetch(base + ":commit", {
    method: "POST", headers: headers(auth), body: JSON.stringify({ writes }),
  });
  const read = (auth) => fetch(base + "/clientContacts", { headers: headers(auth) });
  const contact = {
    name: "Example", email: "example@example.test", phone: "+34600123456", language: "ca",
    stage: "inquiry", tags: [], notes: "", source: "manual", lastInteractionAt: null,
    marketingStatus: "unknown", marketingEvidence: "", marketingUpdatedAt: null,
  };
  const contactWrite = (overrides = {}) => write("clientContacts/" + id,
    { ...contact, ...overrides }, ["createdAt", "updatedAt"]);
  assert.equal((await read()).status, 403);
  assert.equal((await read(token("outsider@example.test"))).status, 403);
  assert.equal((await read(token(adminEmail, false))).status, 403);
  assert.equal((await read(admin)).status, 200);
  assert.equal((await commit(undefined, [contactWrite()])).status, 403);
  assert.equal((await commit(admin, [contactWrite({ marketingStatus: "opt_in" })])).status, 403);
  assert.equal((await commit(admin, [contactWrite({ tags: ["x".repeat(61)] })])).status, 403);
  assert.equal((await commit(admin, [contactWrite({ phone: "+34abc" })])).status, 403);
  assert.equal((await commit(admin, [contactWrite({ unexpected: "no" })])).status, 403);
  assert.equal((await commit(admin, [contactWrite()])).status, 200);
  const nameOnly = "clientContacts/" + randomBytes(32).toString("hex");
  assert.equal((await commit(admin, [write(nameOnly, { ...contact, email: "", phone: "" }, ["createdAt", "updatedAt"])])).status, 200);
  assert.equal((await commit(admin, [write("clientContacts/" + randomBytes(32).toString("hex"),
    { ...contact, name: "", email: "", phone: "" }, ["createdAt", "updatedAt"])])).status, 403);
  const optedId = randomBytes(32).toString("hex");
  const optedPath = "clientContacts/" + optedId;
  assert.equal((await commit(admin, [write(optedPath, {
    ...contact, marketingStatus: "opt_in", marketingEvidence: "proof-1",
  }, ["createdAt", "updatedAt", "marketingUpdatedAt"])] )).status, 200);
  const changeEmail = (evidence) => {
    const data = { email: "other@example.test", ...(evidence ? { marketingEvidence: evidence } : {}) };
    return { ...write(optedPath, data, ["updatedAt", "marketingUpdatedAt"]), updateMask: { fieldPaths: Object.keys(data) } };
  };
  assert.equal((await commit(admin, [changeEmail("")])).status, 403);
  assert.equal((await commit(admin, [changeEmail("proof-2")])).status, 200);
  const marketingUpdate = (status, evidence, stamp = true) => {
    const data = { marketingStatus: status, marketingEvidence: evidence };
    return { ...write(optedPath, data, stamp ? ["updatedAt", "marketingUpdatedAt"] : ["updatedAt"]),
      updateMask: { fieldPaths: Object.keys(data) } };
  };
  assert.equal((await commit(admin, [marketingUpdate("opt_out", "proof-3")])).status, 200);
  assert.equal((await commit(admin, [marketingUpdate("opt_in", "proof-3")])).status, 403);
  assert.equal((await commit(admin, [marketingUpdate("opt_in", "proof-4", false)])).status, 403);
  assert.equal((await commit(admin, [marketingUpdate("opt_in", "proof-4")])).status, 200);
  assert.equal((await commit(admin, [write("clientIdentityKeys/" + key, { clientId: id })])).status, 200);
  assert.equal((await commit(admin, [write("clientIdentityKeys/" + key, { clientId: id })])).status, 403);
  const interaction = write("clientContacts/" + id + "/interactions/" + key,
    { kind: "quote", reference: "quote-test" }, ["occurredAt"]);
  assert.equal((await commit(admin, [interaction])).status, 200);
  assert.equal((await commit(admin, [interaction])).status, 403);
  assert.equal((await commit(admin, [write("clientMailIntake/" + key, { status: "created" })])).status, 403);
  const quote = {
    quoteNumber: "Q1", clientName: "Example", clientEmail: "example@example.test",
    eventName: "Example", eventDate: "2027-01-01", status: "draft", total: 0,
    version: 1, payload: "{}", createdBy: "admin-test", clientId: id,
  };
  assert.equal((await commit(admin, [write("quotes/valid", quote, ["createdAt", "updatedAt"])])).status, 200);
  assert.equal((await commit(admin, [write("quotes/dangling", { ...quote, clientId: "f".repeat(64) }, ["createdAt", "updatedAt"])])).status, 403);
  const moreIds = Array.from({ length: 4 }, () => randomBytes(32).toString("hex"));
  for (const otherId of moreIds) {
    assert.equal((await commit(admin, [write("clientContacts/" + otherId, contact, ["createdAt", "updatedAt"])])).status, 200);
  }
  const ids = [id, ...moreIds];
  const quoteWithIds = (name, data) => commit(admin, [write("quotes/" + name, { ...quote, ...data }, ["createdAt", "updatedAt"])]);
  assert.equal((await quoteWithIds("multiple", { clientIds: ids })).status, 200);
  assert.equal((await quoteWithIds("duplicates", { clientIds: [id, id] })).status, 403);
  assert.equal((await quoteWithIds("missing-primary", { clientIds: moreIds })).status, 403);
  assert.equal((await quoteWithIds("empty-list", { clientIds: [] })).status, 403);
  assert.equal((await quoteWithIds("invalid-type", { clientIds: "bad" })).status, 403);
  assert.equal((await quoteWithIds("unknown-id", { clientIds: [id, "f".repeat(64)] })).status, 403);
  assert.equal((await quoteWithIds("too-many", { clientIds: [...ids, optedId] })).status, 403);
  assert.equal((await quoteWithIds("no-primary", { clientId: "", clientIds: ids })).status, 403);
  assert.equal((await quoteWithIds("empty", { clientId: "", clientIds: [] })).status, 200);
  const { clientId: _clientId, ...legacy } = quote;
  assert.equal((await commit(admin, [write("quotes/legacy", legacy, ["createdAt", "updatedAt"])])).status, 200);
});
