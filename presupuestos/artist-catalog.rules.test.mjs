import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { test } from "node:test";

const host = process.env.FIRESTORE_EMULATOR_HOST;
const enabled = !!host && /^127\.0\.0\.1:[0-9]+$/.test(host);

test("private artist rules restrict access and validate writes", { skip: !enabled }, async () => {
  const project = "demo-cbme";
  const base = "http://" + host + "/v1/projects/" + project + "/databases/(default)/documents";
  const id = randomBytes(32).toString("hex");
  const token = (email, verified = true) => {
    const encode = (value) => Buffer.from(JSON.stringify(value)).toString("base64url");
    const now = Math.floor(Date.now() / 1000);
    return encode({ alg: "none", typ: "JWT" }) + "." + encode({
      iss: "https://securetoken.google.com/" + project, aud: project, sub: "admin-test",
      user_id: "admin-test", email, email_verified: verified, iat: now, exp: now + 3600,
      firebase: { sign_in_provider: "google.com" },
    }) + ".";
  };
  const admin = token("albertarredondoalfaro@gmail.com");
  const headers = (auth) => ({ "Content-Type": "application/json", ...(auth ? { Authorization: "Bearer " + auth } : {}) });
  const read = (auth) => fetch(base + "/artistCatalog", { headers: headers(auth) });
  const values = {
    email: "artist@example.test", name: "Example", formats: "Guitar", area: "Girona", links: "",
    pricingNotes: "Confirm", missing: "", notes: "Private", clientDescription: "Live guitar",
    clientPrice: "", status: "pending_review", revision: 1, updatedBy: "admin-test",
  };
  const write = (auth, overrides = {}) => {
    const fields = Object.fromEntries(Object.entries({ ...values, ...overrides }).map(([key, value]) =>
      [key, typeof value === "number" ? { integerValue: String(value) } : { stringValue: value }]));
    const name = "projects/" + project + "/databases/(default)/documents/artistCatalog/" + id;
    return fetch(base + ":commit", {
      method: "POST", headers: headers(auth),
      body: JSON.stringify({ writes: [{ update: { name, fields },
        updateTransforms: [{ fieldPath: "updatedAt", setToServerValue: "REQUEST_TIME" }] }] }),
    });
  };
  assert.equal((await read()).status, 403);
  assert.equal((await read(token("outsider@example.test"))).status, 403);
  assert.equal((await read(token("albertarredondoalfaro@gmail.com", false))).status, 403);
  assert.equal((await read(admin)).status, 200);
  assert.equal((await write()).status, 403);
  assert.equal((await write(admin, { unexpected: "no" })).status, 403);
  assert.equal((await write(admin, { status: "approved", area: "" })).status, 403);
  assert.equal((await write(admin)).status, 200);
  assert.equal((await write(admin)).status, 403);
  assert.equal((await write(admin, { revision: 2, status: "approved" })).status, 200);
  assert.equal((await write(admin, { revision: 3, email: "other@example.test" })).status, 403);
  assert.equal((await write(admin, { revision: 3, email: "" })).status, 403);
  assert.equal((await fetch(base + "/artistCatalog/" + id, { method: "DELETE", headers: headers(admin) })).status, 403);
  const namedId = randomBytes(32).toString("hex");
  const namedWrite = (revision, email, auth, contactEmail = "") => fetch(base + ":commit", {
    method: "POST", headers: headers(auth),
    body: JSON.stringify({ writes: [{ update: {
      name: "projects/" + project + "/databases/(default)/documents/artistCatalog/" + namedId,
      fields: Object.fromEntries(Object.entries({ ...values, email, revision, contactEmail }).map(([key, value]) =>
        [key, typeof value === "number" ? { integerValue: String(value) } : { stringValue: value }])),
    }, updateTransforms: [{ fieldPath: "updatedAt", setToServerValue: "REQUEST_TIME" }] }] }),
  });
  assert.equal((await namedWrite(1, "", undefined)).status, 403);
  assert.equal((await namedWrite(1, "invalid", admin)).status, 403);
  assert.equal((await namedWrite(1, "x\n@example.test", admin)).status, 403);
  assert.equal((await namedWrite(1, "", admin, "x\n@example.test")).status, 403);
  assert.equal((await namedWrite(1, "", admin)).status, 200);
  assert.equal((await namedWrite(2, "", admin)).status, 200);
  assert.equal((await namedWrite(3, "", admin, "contact@example.test")).status, 200);
  assert.equal((await namedWrite(4, "", admin, "invalid")).status, 403);
  assert.equal((await namedWrite(4, "new@example.test", admin)).status, 403);
});
