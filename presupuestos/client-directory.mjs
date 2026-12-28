// Shared identity rules for the private client directory.
const ID = /^[a-f0-9]{64}$/;
export const validClientId = (value) => typeof value === "string" && ID.test(value);
export const MAX_QUOTE_CLIENTS = 5;
export function normalizeClientIds(primary, ids = []) {
  return [...new Set([primary, ...(Array.isArray(ids) ? ids : [])].filter(validClientId))].slice(0, MAX_QUOTE_CLIENTS);
}
export function replacePrimaryClientIds(previous, next, ids) {
  return normalizeClientIds(next, (Array.isArray(ids) ? ids : []).filter((id) => id !== previous));
}
export function addSecondaryClientId(primary, ids, candidate) {
  if (!validClientId(primary) || !validClientId(candidate)) throw new Error("Vincula primero el cliente principal.");
  const current = normalizeClientIds(primary, ids);
  if (current.includes(candidate)) throw new Error("Este contacto ya está vinculado.");
  if (current.length >= MAX_QUOTE_CLIENTS) throw new Error("Puedes vincular hasta cinco contactos.");
  return [...current, candidate];
}
export const normalizeEmail = (value) => String(value ?? "").trim().toLowerCase();
export const normalizeClientName = (value) => String(value ?? "").trim().replace(/\s+/g, " ").toLowerCase();
export function normalizePhone(value) {
  const raw = String(value ?? "").trim();
  if (raw.length > 40 || !/^\+?[0-9 ()\-./]+$/.test(raw)) return "";
  const digits = raw.replace(/[^0-9]/g, "");
  const phone = digits ? (raw.startsWith("+") ? "+" : "") + digits : "";
  return phone.length >= 6 && phone.length <= 40 ? phone : "";
}
export function normalizeClientInput(input = {}) {
  const name = String(input.name ?? "").trim();
  const email = normalizeEmail(input.email);
  const phone = normalizePhone(input.phone);
  if (name.length > 200 || email.length > 254 || phone.length > 40 ||
      (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) ||
      (String(input.phone ?? "").trim() && !phone)) {
    throw new Error("Revisa el nombre, el correo y el teléfono del cliente.");
  }
  return { name, email, phone };
}
export function clientIdentityKeys(input) {
  const { email, phone } = normalizeClientInput(input);
  return [email && "email:" + email, phone && "phone:" + phone].filter(Boolean);
}
export async function clientHash(value, cryptoProvider = globalThis.crypto) {
  const bytes = await cryptoProvider.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return Array.from(new Uint8Array(bytes), (byte) => byte.toString(16).padStart(2, "0")).join("");
}
export function clientStageForQuote(status) {
  return status === "accepted" ? "customer" : status === "sent" ? "quoted" : "inquiry";
}
export function advanceClientStage(current, proposed) {
  const rank = { inquiry: 0, quoted: 1, customer: 2, closed: 3 };
  return (rank[proposed] ?? 0) > (rank[current] ?? 0) ? proposed : (current || proposed);
}
export class ClientIdentityConflict extends Error {
  constructor(message = "El correo y el teléfono corresponden a fichas distintas. Busca y selecciona la ficha correcta.") {
    super(message);
    this.name = "ClientIdentityConflict";
  }
}
export function createClientStore({ db, doc, collection, getDoc, getDocs, query, where, runTransaction, serverTimestamp }) {
  const contactRef = (id) => doc(db, "clientContacts", id);
  const keyRef = (id) => doc(db, "clientIdentityKeys", id);
  async function keysFor(input) {
    return Promise.all(clientIdentityKeys(input).map((key) => clientHash(key)));
  }
  function newContact(input, source, stage = "inquiry", language = "unknown") {
    return {
      ...input, language: ["es", "ca", "en"].includes(language) ? language : "unknown",
      stage, tags: [], notes: "", source, createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(), lastInteractionAt: null, marketingStatus: "unknown",
      marketingEvidence: "", marketingUpdatedAt: null,
    };
  }
  async function lookup(transaction, hashes) {
    const snapshots = await Promise.all(hashes.map((id) => transaction.get(keyRef(id))));
    const ids = [...new Set(snapshots.filter((s) => s.exists()).map((s) => s.data().clientId))];
    if (ids.length > 1 || ids.some((id) => !validClientId(id))) throw new ClientIdentityConflict();
    const id = ids[0] || null;
    const contact = id ? await transaction.get(contactRef(id)) : null;
    if (id && !contact.exists()) throw new ClientIdentityConflict();
    return { id, contact: contact?.data(), snapshots };
  }
  // All reads occur before the caller writes the quote and its version.
  async function prepareQuoteLink(transaction, input, { status, previousStatus, quoteId, preferredId, language, namedClientId } = {}) {
    const clean = normalizeClientInput(input);
    const hashes = await keysFor(clean);
    if (!hashes.length && !clean.name && !validClientId(preferredId)) return { id: "", outcome: "missing", write() {} };
    let found;
    let namedId = "";
    if (hashes.length) found = await lookup(transaction, hashes);
    else if (validClientId(preferredId)) {
      const snapshot = await transaction.get(contactRef(preferredId));
      if (!snapshot.exists()) throw new ClientIdentityConflict("La ficha seleccionada ya no existe.");
      found = { id: preferredId, contact: snapshot.data(), snapshots: [] };
    } else {
      if (!quoteId) throw new Error("Falta el identificador del presupuesto.");
      namedId = validClientId(namedClientId) ? namedClientId : await clientHash("quote:" + quoteId);
      const snapshot = await transaction.get(contactRef(namedId));
      if (snapshot.exists() && (snapshot.data().source !== "quote" ||
          normalizeClientName(snapshot.data().name) !== normalizeClientName(clean.name))) {
        throw new ClientIdentityConflict("La ficha de este presupuesto ya existe. Selecciona una ficha o crea una nueva desde el directorio.");
      }
      found = snapshot.exists() ? { id: namedId, contact: snapshot.data(), snapshots: [] } : { id: "", snapshots: [] };
    }
    if (hashes.length && validClientId(preferredId) && !found.id) {
      const snapshot = await transaction.get(contactRef(preferredId));
      const contact = snapshot.exists() ? snapshot.data() : null;
      if (!contact || contact.email || contact.phone || normalizeClientName(contact.name) !== normalizeClientName(clean.name)) {
        throw new ClientIdentityConflict("La ficha seleccionada no coincide con estos datos. Revísala en el directorio.");
      }
      found = { ...found, id: preferredId, contact };
    }
    if (preferredId && validClientId(preferredId) && found.id && found.id !== preferredId) throw new ClientIdentityConflict();
    // A selected record must still be identifiable through its current keys.
    if (preferredId && validClientId(preferredId) && !found.id) throw new ClientIdentityConflict();
    if (found.id && ((clean.email && found.contact.email && clean.email !== normalizeEmail(found.contact.email)) ||
        (clean.phone && found.contact.phone && clean.phone !== normalizePhone(found.contact.phone)))) {
      throw new ClientIdentityConflict();
    }
    if (found.id && clean.email && !found.contact.email && found.contact.marketingStatus === "opt_in") {
      throw new ClientIdentityConflict("Revisa la autorización comercial antes de añadir este correo a la ficha.");
    }
    const id = found.id || hashes[0] || namedId;
    // An edited contact can retain an ID derived from an old identity.
    // Never overwrite it if that old identity is later reused.
    if (hashes.length && !found.id && (await transaction.get(contactRef(id))).exists()) throw new ClientIdentityConflict();
    const stage = clientStageForQuote(status);
    const interacted = ["sent", "accepted"].includes(status) && status !== previousStatus;
    let interactionRef = null;
    let interactionExists = false;
    if (interacted && quoteId) {
      const interactionId = await clientHash("quote:" + quoteId + ":" + status);
      interactionRef = doc(db, "clientContacts", id, "interactions", interactionId);
      interactionExists = (await transaction.get(interactionRef)).exists();
    }
    const writes = () => {
      if (!found.id) transaction.set(contactRef(id), {
        ...newContact(clean, "quote", stage, language),
        ...(interacted ? { lastInteractionAt: serverTimestamp() } : {}),
      });
      else {
        const nextStage = advanceClientStage(found.contact.stage, stage);
        const additions = {
          ...(!found.contact.email && clean.email ? { email: clean.email } : {}),
          ...(!found.contact.phone && clean.phone ? { phone: clean.phone } : {}),
        };
        if (nextStage !== found.contact.stage || interacted || Object.keys(additions).length) {
          transaction.update(contactRef(id), {
            ...additions, stage: nextStage, updatedAt: serverTimestamp(),
            ...(interacted ? { lastInteractionAt: serverTimestamp() } : {}),
          });
        }
      }
      hashes.forEach((hash, index) => {
        if (!found.snapshots[index].exists()) transaction.set(keyRef(hash), { clientId: id });
      });
      if (interactionRef && !interactionExists) transaction.set(interactionRef, {
        kind: "quote", reference: quoteId, occurredAt: serverTimestamp(),
      });
    };
    return { id, outcome: found.id ? "linked" : "created", write: writes };
  }
  async function listClients() {
    const result = await getDocs(collection(db, "clientContacts"));
    return result.docs.map((snapshot) => ({ ...snapshot.data(), id: snapshot.id }))
      .sort((a, b) => (a.name || a.email || a.phone).localeCompare(b.name || b.email || b.phone));
  }
  async function findClientsByName(name, excludeId = "") {
    const normalized = normalizeClientName(name);
    if (!normalized) return [];
    return (await listClients()).filter((client) => client.id !== excludeId && normalizeClientName(client.name) === normalized);
  }
  async function listQuotes(id) {
    if (!validClientId(id)) return [];
    const quotes = collection(db, "quotes");
    const results = await Promise.all([
      getDocs(query(quotes, where("clientIds", "array-contains", id))),
      getDocs(query(quotes, where("clientId", "==", id))),
    ]);
    const unique = new Map();
    for (const result of results) for (const snapshot of result.docs) {
      unique.set(snapshot.id, { ...snapshot.data(), id: snapshot.id });
    }
    return [...unique.values()];
  }
  async function getClient(id) {
    if (!validClientId(id)) return null;
    const snapshot = await getDoc(contactRef(id));
    return snapshot.exists() ? { ...snapshot.data(), id: snapshot.id } : null;
  }
  async function listReviews() {
    const result = await getDocs(query(collection(db, "clientMailIntake"), where("status", "==", "review")));
    const millis = (value) => typeof value?.toMillis === "function" ? value.toMillis() : value instanceof Date ? value.getTime() : 0;
    return result.docs.map((snapshot) => ({ ...snapshot.data(), id: snapshot.id }))
      .sort((a, b) => millis(b.receivedAt) - millis(a.receivedAt));
  }
  async function saveContact(input, id = "") {
    const clean = normalizeClientInput(input);
    const hashes = await keysFor(clean);
    if (!hashes.length && !clean.name) throw new Error("Añade un nombre, correo o teléfono.");
    const manualId = !id && !hashes.length ? await clientHash("manual:" + globalThis.crypto.randomUUID()) : "";
    const tags = Array.isArray(input.tags) ? input.tags.map((tag) => String(tag).trim()).filter(Boolean) : [];
    const notes = String(input.notes ?? "").trim();
    const evidence = String(input.marketingEvidence ?? "").trim();
    const language = ["es", "ca", "en", "unknown"].includes(input.language) ? input.language : "unknown";
    const stage = ["inquiry", "quoted", "customer", "closed"].includes(input.stage) ? input.stage : "inquiry";
    const marketingStatus = ["unknown", "opt_in", "opt_out"].includes(input.marketingStatus) ? input.marketingStatus : "unknown";
    if (marketingStatus === "opt_in" && !clean.email) throw new Error("Para autorizar comunicaciones, añade un correo y su referencia de autorización.");
    if (tags.length > 12 || tags.some((tag) => tag.length > 60) || notes.length > 4000 ||
        evidence.length > 1000 || (marketingStatus !== "unknown" && !evidence)) {
      throw new Error("Revisa las etiquetas, las notas y la evidencia de autorización o baja.");
    }
    if (id && !validClientId(id)) throw new Error("Ficha no válida.");
    return runTransaction(db, async (transaction) => {
      const current = id ? await transaction.get(contactRef(id)) : null;
      if (id && !current.exists()) throw new Error("La ficha ya no existe.");
      const oldHashes = id ? await keysFor(current.data()) : [];
      const allHashes = [...new Set([...hashes, ...oldHashes])];
      const snapshots = await Promise.all(allHashes.map((hash) => transaction.get(keyRef(hash))));
      const resolvedId = id || hashes[0] || manualId;
      if (!id && (await transaction.get(contactRef(resolvedId))).exists()) throw new ClientIdentityConflict();
      if (snapshots.some((s, index) => hashes.includes(allHashes[index]) && s.exists() && (!id || s.data().clientId !== resolvedId))) {
        throw new ClientIdentityConflict();
      }
      const fields = { ...clean, language, stage, tags, notes, marketingStatus, marketingEvidence: evidence };
      if (id) {
        const before = current.data();
        if (marketingStatus === "opt_in" && (before.marketingStatus !== "opt_in" || normalizeEmail(before.email) !== clean.email) &&
            evidence === String(before.marketingEvidence || "").trim()) {
          throw new Error("Para autorizar este correo, registra una nueva referencia de autorización.");
        }
        const marketingChanged = before.marketingStatus !== marketingStatus || before.marketingEvidence !== evidence;
        transaction.update(contactRef(id), {
          ...fields, updatedAt: serverTimestamp(),
          ...(marketingChanged ? { marketingUpdatedAt: marketingStatus === "unknown" ? null : serverTimestamp() } : {}),
        });
      } else {
        transaction.set(contactRef(resolvedId), {
          ...newContact(clean, "manual", stage, language), ...fields,
          marketingUpdatedAt: marketingStatus === "unknown" ? null : serverTimestamp(),
        });
      }
      allHashes.forEach((hash, index) => {
        const snapshot = snapshots[index];
        if (hashes.includes(hash) && !snapshot.exists()) transaction.set(keyRef(hash), { clientId: resolvedId });
        if (!hashes.includes(hash) && snapshot.exists() && snapshot.data().clientId === resolvedId) transaction.delete(keyRef(hash));
      });
      return resolvedId;
    });
  }
  return { prepareQuoteLink, listClients, findClientsByName, listQuotes, listReviews, getClient, saveContact };
}

export function reviewReason(reason) {
  return ({ missing_identity: "Falta correo o teléfono", identity_conflict: "Identidades en conflicto",
    missing_contact: "Falta la ficha asociada", missing_index: "Índice de identidad incompleto",
    marketing_identity_review: "Revisar autorización del correo" })[reason] || String(reason || "Motivo sin indicar");
}

export function isMarketingEligible(client) {
  const date = client?.marketingUpdatedAt;
  const parsedDate = typeof date?.toDate === "function" ? date.toDate() : date;
  return !!(client?.email && client.marketingStatus === "opt_in" &&
    String(client.marketingEvidence || "").trim() && parsedDate instanceof Date &&
    !Number.isNaN(parsedDate.getTime()));
}
export function csvCell(value) {
  let text = String(value ?? "");
  if (/^[\s]*[=+@\-]/.test(text) || /^[\t\r\n]/.test(text)) text = "'" + text;
  return '"' + text.replaceAll('"', '""') + '"';
}
export function marketingCsv(clients) {
  const rows = [["Nombre", "Email", "Idioma", "Etiquetas"]];
  for (const client of clients.filter(isMarketingEligible)) {
    rows.push([client.name, client.email, client.language, (client.tags || []).join(", ")]);
  }
  return "\uFEFF" + rows.map((row) => row.map(csvCell).join(",")).join("\r\n");
}
