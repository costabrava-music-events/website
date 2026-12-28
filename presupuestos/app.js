import { initializeApp } from "https://www.gstatic.com/firebasejs/11.10.0/firebase-app.js";
import {
  GoogleAuthProvider,
  getAuth,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
} from "https://www.gstatic.com/firebasejs/11.10.0/firebase-auth.js";
import {
  collection,
  doc,
  getDoc,
  getDocs,
  getFirestore,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  where,
  writeBatch,
} from "https://www.gstatic.com/firebasejs/11.10.0/firebase-firestore.js";
import { bindSavedQuotesToggle } from "./saved-quotes-toggle.mjs";
import { bindArtistCatalog } from "./artist-catalog-ui.mjs";
import { createClientStore, ClientIdentityConflict, clientHash, normalizeClientName, normalizeClientIds, replacePrimaryClientIds, addSecondaryClientId } from "./client-directory.mjs";
import { bindClientDirectory } from "./client-directory-ui.mjs";
import { artistDocumentId, normalizedArtistName, mergeArtistImport, normalizeArtist } from "./artist-catalog.mjs";
import { areQuoteLineInputsValid, createQuoteDomain, readQuoteLineInput, resolveQuoteLanguageSelection } from "./quote-domain.mjs";

const firebaseConfig = {
  projectId: "costa-brava-music-events-web",
  appId: "1:1026151316968:web:3e7701c421d1a0f888f85d",
  storageBucket: "costa-brava-music-events-web.firebasestorage.app",
  apiKey: "AIzaSyAuyktqCP6pA4TJKjjOM0utUDadUhfkxrs",
  authDomain: "costa-brava-music-events-web.firebaseapp.com",
  messagingSenderId: "1026151316968",
};
const adminEmails = ["albertarredondoalfaro@gmail.com", "danifocus.40@gmail.com"];
const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app, "cbme-quotes");
const clientStore = createClientStore({ db, doc, collection, getDoc, getDocs, query, where, runTransaction, serverTimestamp });

(() => {
  const data = window.CBME_QUOTE_DATA;
  const euro = new Intl.NumberFormat("es-ES", { style: "currency", currency: "EUR" });
  const $ = (selector) => document.querySelector(selector);
  const defaultLanguage = "ca";
  const quoteDomain = createQuoteDomain(data);
  const {
    allItems,
    calculateTotals,
    createInitialState,
    defaultTerms,
    hasValidLineItems,
    isValidDateValue,
    itemText,
    localizedItem,
    normalizeState,
    templateItems,
    templateText,
  } = quoteDomain;
  const previewRenderDelay = 300;
  const legacyDraftKey = "cbme-quote";
  const draftStoragePrefix = "cbme-quote:v2:";
  const draftExpiryMs = 30 * 24 * 60 * 60 * 1000;

  let state = createInitialState();
  let savedQuotes = [];
  let previewRenderTimeout = null;
  let currentUser;
  const linkedClientCache = new Map();
  let addingNamedClientIdentity = false;
  let isPrinting = false;
  let isSaving = false;
  let isLoadingQuote = false;
  let isLoadingQuotes = false;
  let isDeleting = false;

  function currentLanguage() {
    return data.copy[state.language] ? state.language : defaultLanguage;
  }

  function t(key) {
    return data.copy[currentLanguage()][key] || data.copy[defaultLanguage][key] || key;
  }

  function dateLabel(kind) {
    const labels = {
      ca: { quote: "Data del pressupost", event: "Data de l'esdeveniment" },
      es: { quote: "Fecha del presupuesto", event: "Fecha del evento" },
      en: { quote: "Quote date", event: "Event date" },
    };
    return (labels[currentLanguage()] || labels[defaultLanguage])[kind];
  }

  function userDraftKey(userId) {
    return `${draftStoragePrefix}${userId}:active`;
  }

  function userDraftArchiveKey(userId) {
    return `${draftStoragePrefix}${userId}:archive`;
  }

  function loadState(userId) {
    try {
      const saved = localStorage.getItem(userDraftKey(userId));
      if (!saved) return null;
      const envelope = JSON.parse(saved);
      const savedAt = Number(envelope?.savedAt);
      if (
        envelope?.version !== 2 ||
        envelope?.userId !== userId ||
        !envelope.state ||
        !Number.isFinite(savedAt) ||
        Date.now() - savedAt > draftExpiryMs
      ) {
        localStorage.removeItem(userDraftKey(userId));
        return null;
      }
      return normalizeState(envelope.state);
    } catch {
      return null;
    }
  }

  function readLegacyDraft() {
    try {
      const saved = localStorage.getItem(legacyDraftKey);
      if (!saved) return null;
      const draft = JSON.parse(saved);
      return draft && typeof draft === "object" && !Array.isArray(draft)
        ? normalizeState(draft)
        : null;
    } catch {
      return null;
    }
  }

  function readDraftArchive(userId) {
    try {
      const saved = localStorage.getItem(userDraftArchiveKey(userId));
      if (!saved) return [];
      const envelope = JSON.parse(saved);
      if (envelope?.version !== 2 || envelope?.userId !== userId || !Array.isArray(envelope.drafts)) return [];
      return envelope.drafts.filter((draft) => {
        const savedAt = Number(draft?.savedAt);
        return draft?.state && Number.isFinite(savedAt) && Date.now() - savedAt <= draftExpiryMs;
      });
    } catch {
      return [];
    }
  }

  function saveDraftArchive(userId, drafts) {
    try {
      localStorage.setItem(userDraftArchiveKey(userId), JSON.stringify({
        version: 2,
        userId,
        drafts,
      }));
      return true;
    } catch {
      return false;
    }
  }

  function archiveDraft(userId, draft) {
    const drafts = readDraftArchive(userId);
    drafts.push({ savedAt: Date.now(), state: draft });
    return saveDraftArchive(userId, drafts);
  }

  function storeUserDraft(userId, draft) {
    try {
      localStorage.setItem(userDraftKey(userId), JSON.stringify({
        version: 2,
        userId,
        savedAt: Date.now(),
        state: draft,
      }));
      return true;
    } catch {
      return false;
    }
  }

  function hasLegacyDraft() {
    try {
      return localStorage.getItem(legacyDraftKey) !== null;
    } catch {
      return false;
    }
  }

  function saveState() {
    if (!currentUser) return;
    if (!storeUserDraft(currentUser.uid, state)) {
      setSaveStatus("No se ha podido guardar el borrador local en este dispositivo");
    }
  }

  function refreshDraftArchiveControl() {
    if (!currentUser) return;
    const drafts = readDraftArchive(currentUser.uid);
    const button = $("#swapDraftBackup");
    button.classList.toggle("is-hidden", drafts.length === 0);
    button.textContent = `Intercambiar con otro borrador (${drafts.length})`;
  }

  async function openQuoteWorkspace(user, nextState) {
    currentUser = user;
    state = nextState;
    savedQuotes = [];
    $("#legacyDraftNotice").classList.add("is-hidden");
    $("#lockForm button[type='submit']").classList.remove("is-hidden");
    $("#lockScreen").classList.add("is-hidden");
    $("#quoteApp").classList.remove("is-hidden");
    render();
    refreshDraftArchiveControl();
    try {
      await loadSavedQuotes();
    } catch (error) {
      setSaveStatus(error.code === "permission-denied" ? "No tienes permisos para cargar el histórico" : "No se ha podido cargar el histórico");
      console.error(error);
    }
  }

  function totals() {
    return calculateTotals(state.items, state.includeTax);
  }

  function render() {
    clearTimeout(previewRenderTimeout);
    previewRenderTimeout = null;
    renderForms();
    renderCatalog();
    renderClientLink();
    renderItems();
    renderTerms();
    renderPreview();
    renderSavedQuotes();
    saveState();
  }

  function schedulePreviewRender() {
    saveState();
    clearTimeout(previewRenderTimeout);
    previewRenderTimeout = setTimeout(() => {
      previewRenderTimeout = null;
      renderPreview();
    }, previewRenderDelay);
  }

  function flushPreviewRender(force = false) {
    const hasPendingRender = previewRenderTimeout !== null;
    clearTimeout(previewRenderTimeout);
    previewRenderTimeout = null;
    if (force || hasPendingRender) renderPreview();
    saveState();
  }

  function renderForms() {
    ["language", "quoteNumber", "quoteDate", "validUntil", "clientName", "clientEmail", "clientPhone", "status", "eventName", "eventDate", "eventPlace", "guests", "intro"].forEach((field) => ($(`#${field}`).value = state[field]));
    $("#includeTax").checked = state.includeTax;
    $("#hideBranding").checked = state.hideBranding;
    $("#copySummary").textContent = t("copySummary");
  }

  function renderCatalog() {
    const language = currentLanguage();
    $("#catalogItem").innerHTML = data.catalog.map((group) => {
      const options = group.items.map((item) => {
        const copy = itemText(item, language);
        return `<option value="${item.id}">${copy.name} - ${euro.format(item.price)}</option>`;
      }).join("");
      return `<optgroup label="${(data.groups[language] && data.groups[language][group.group]) || group.group}">${options}</optgroup>`;
    }).join("");
    $("#templateSelect").innerHTML = data.templates.map((template) => `<option value="${template.id}">${templateText(template, language).name}</option>`).join("");
    $("#templateSelect").value = state.templateId || data.templates[0].id;
  }

  function renderItems() {
    $("#itemsBody").innerHTML = state.items.map((item, index) => `
      <tr><td><input data-item="${index}" data-field="name" value="${escapeAttr(item.name)}" /><textarea data-item="${index}" data-field="description" rows="2">${escapeHtml(item.description)}</textarea></td>
      <td><input class="qty" type="number" min="0" step="1" data-item="${index}" data-field="qty" value="${item.qty}" /></td>
      <td><input class="price" type="number" min="0" step="5" data-item="${index}" data-field="price" value="${item.price}" /></td>
      <td class="line-total">${Number.isFinite(Number(item.qty) * Number(item.price)) ? euro.format(Number(item.qty) * Number(item.price)) : ""}</td>
      <td><button class="icon-button danger" type="button" data-remove="${index}" aria-label="Eliminar partida">x</button></td></tr>`).join("") || `<tr><td colspan="5" class="empty">Afegeix una partida del catàleg.</td></tr>`;
  }

  function renderTerms() {
    $("#terms").value = state.terms.join("\n");
  }

  function renderPreview() {
    if (!quoteLineInputsAreValid() || !hasValidLineItems(state.items, state.includeTax)) {
      $("#preview").innerHTML = "";
      setSaveStatus(t("invalidLineItems"));
      return;
    }
    if ($("#saveStatus").textContent === t("invalidLineItems")) setSaveStatus("");
    const total = totals();
    const quoteNumber = state.hideBranding ? unbrandedQuoteNumber(state.quoteNumber) : state.quoteNumber;
    const rows = state.items.map((item) => `<tr><td><strong>${escapeHtml(item.name)}</strong><span>${escapeHtml(item.description || "")}</span></td><td>${Number(item.qty || 0)}</td><td>${euro.format(Number(item.price || 0))}</td><td>${euro.format(Number(item.price || 0) * Number(item.qty || 0))}</td></tr>`).join("");
    $("#preview").innerHTML = `<article class="quote-sheet"><header class="quote-head${state.hideBranding ? " quote-head--unbranded" : ""}">${state.hideBranding ? "" : `<div class="quote-brand"><span>${t("technicalProposal")}</span><img class="quote-brand-logo--screen" src="${data.company.logo}" alt="${data.company.name}" /><img class="quote-brand-logo--print" src="../assets/img/logo-transparente.png" alt="" /><p>${t("tagline")}</p></div>`}<div class="quote-meta-card"><strong>${t("quote")}</strong><dl><div><dt>${t("number")}</dt><dd>${escapeHtml(quoteNumber)}</dd></div><div><dt>${dateLabel("quote")}</dt><dd>${formatDate(state.quoteDate)}</dd></div>${state.validUntil ? `<div><dt>${t("validUntil")}</dt><dd>${formatDate(state.validUntil)}</dd></div>` : ""}</dl></div></header><section class="quote-hero"><div><p class="eyebrow">${t("personalizedProposal")}</p><h1>${escapeHtml(state.eventName || "Esdeveniment")}</h1><p>${escapeHtml(state.intro)}</p></div><dl><div><dt>${t("client")}</dt><dd>${escapeHtml(state.clientName || t("pendingClient"))}</dd></div><div><dt>${dateLabel("event")}</dt><dd>${formatDate(state.eventDate) || t("undefined")}</dd></div><div><dt>${t("eventPlace")}</dt><dd>${escapeHtml(state.eventPlace || t("undefined"))}</dd></div><div><dt>${t("guests")}</dt><dd>${escapeHtml(String(state.guests || t("undefined")))}</dd></div></dl></section><section class="quote-summary"><div><span>${t("totalProposal")}</span><strong>${euro.format(total.total)}</strong></div><div><span>${t("deposit")}</span><strong>${euro.format(total.deposit)}</strong></div><div><span>${t("pending")}</span><strong>${euro.format(total.pending)}</strong></div></section><table class="quote-table"><thead><tr><th>${t("service")}</th><th>${t("qty")}</th><th>${t("price")}</th><th>${t("total")}</th></tr></thead><tbody>${rows}</tbody></table><section class="quote-totals"><div><h2>${t("terms")}</h2><ul>${state.terms.filter(Boolean).map((term) => `<li>${escapeHtml(term)}</li>`).join("")}</ul></div><dl><div><dt>${t("subtotal")}</dt><dd>${euro.format(total.base)}</dd></div>${state.includeTax ? `<div><dt>${t("tax")}</dt><dd>${euro.format(total.tax)}</dd></div>` : ""}<div class="grand"><dt>${t("total")}</dt><dd>${euro.format(total.total)}</dd></div><div><dt>${t("deposit")}</dt><dd>${euro.format(total.deposit)}</dd></div><div><dt>${t("pending")}</dt><dd>${euro.format(total.pending)}</dd></div></dl></section>${state.hideBranding ? "" : `<footer class="quote-footer"><span>${data.company.email}</span><span>${data.company.phones.join(" / ")}</span><span>${data.company.instagram}</span></footer>`}</article>`;
  }

  function renderSavedQuotes() {
    const term = $("#quoteSearch").value.trim().toLowerCase();
    const visible = savedQuotes.filter((quote) => [quote.quoteNumber, quote.clientName, quote.eventName].join(" ").toLowerCase().includes(term));
    const total = savedQuotes.reduce((sum, quote) => sum + Number(quote.total || 0), 0);
    $("#quotesSummary").innerHTML = `<div><span>Guardados</span><strong>${savedQuotes.length}</strong></div><div><span>Valor acumulado</span><strong>${euro.format(total)}</strong></div>`;
    $("#quotesList").innerHTML = visible.length ? visible.map((quote) => `
      <article class="quote-card${quote.id === state.quoteId ? " is-active" : ""}">
        <button class="quote-card-main" type="button" data-open-quote="${escapeAttr(quote.id)}" aria-label="Abrir ${escapeAttr(quote.quoteNumber || "presupuesto")}">
          <div class="quote-card-top"><strong class="quote-card-client">${escapeHtml(quote.clientName || "Sin cliente")}</strong><span class="quote-status quote-status--${escapeAttr(quote.status || "draft")}">${statusLabel(quote.status)}</span></div>
          <span class="quote-card-event">${escapeHtml(quote.eventName || "Evento sin definir")}</span>
          <span class="quote-card-metrics"><span class="quote-card-meta">${escapeHtml(quote.quoteNumber || "Sin número")} · v${Number(quote.version || 1)}</span><strong class="quote-card-total">${euro.format(Number(quote.total || 0))}</strong></span>
        </button>
        <div class="quote-card-footer"><span class="quote-card-date">Editado ${formatSavedDate(quote.updatedAt)}</span><button class="quote-delete" type="button" data-delete-quote="${escapeAttr(quote.id)}">Eliminar</button></div>
      </article>`).join("") : `<p class="quotes-empty">No hay presupuestos que coincidan.</p>`;
  }

  async function loadSavedQuotes() {
    if (!currentUser || isLoadingQuotes) return;
    isLoadingQuotes = true;
    const button = $("#refreshQuotes");
    button.disabled = true;
    button.textContent = "Cargando…";
    try {
      const result = await getDocs(query(collection(db, "quotes"), orderBy("updatedAt", "desc")));
      savedQuotes = result.docs.map((snapshot) => ({ id: snapshot.id, ...snapshot.data() }));
      renderSavedQuotes();
    } finally {
      isLoadingQuotes = false;
      button.disabled = false;
      button.textContent = "Actualizar";
    }
  }

  function requireCatalogAdmin() {
    if (!currentUser || auth.currentUser?.uid !== currentUser.uid ||
        !currentUser.emailVerified || !adminEmails.includes(currentUser.email)) {
      throw new Error("Se requiere una cuenta administradora verificada.");
    }
    return currentUser;
  }

  async function loadArtists() {
    const user = requireCatalogAdmin();
    const result = await getDocs(collection(db, "artistCatalog"));
    if (requireCatalogAdmin().uid !== user.uid) throw new Error("Sesión modificada.");
    return result.docs.map((snapshot) => ({
      ...normalizeArtist(snapshot.data()), id: snapshot.id, revision: snapshot.data().revision,
    })).sort((a, b) => a.name.localeCompare(b.name));
  }

  async function importArtists(artists, updateExisting = false) {
    const user = requireCatalogAdmin();
    let added = 0;
    let updated = 0;
    const existingArtists = await loadArtists();
    for (const artist of artists) {
      if (requireCatalogAdmin().uid !== user.uid) throw new Error("Sesión modificada.");
      const clean = normalizeArtist(artist, "pending_review");
      const id = await artistDocumentId(clean);
      // A name alone cannot establish that two records refer to the same artist.
      const ambiguous = existingArtists.some((entry) => entry.id !== id &&
        normalizedArtistName(entry.name) === normalizedArtistName(clean.name) && (!entry.email || !clean.email));
      if (ambiguous) continue;
      const ref = doc(db, "artistCatalog", id);
      const outcome = await runTransaction(db, async (transaction) => {
        const existing = await transaction.get(ref);
        if (existing.exists()) {
          if (!updateExisting) return "skipped";
          const merged = mergeArtistImport(existing.data(), clean);
          if (!merged) return "skipped";
          transaction.set(ref, {
            ...merged, revision: existing.data().revision + 1,
            updatedBy: user.uid, updatedAt: serverTimestamp(),
          });
          return "updated";
        }
        transaction.set(ref, { ...clean, revision: 1, updatedBy: user.uid, updatedAt: serverTimestamp() });
        return "added";
      });
      if (outcome === "added") {
        added++;
        existingArtists.push({ ...clean, id });
      }
      if (outcome === "updated") updated++;
    }
    return { added, updated, skipped: artists.length - added - updated };
  }

  async function saveArtist(id, artist, revision) {
    const user = requireCatalogAdmin();
    const clean = normalizeArtist(artist);
    if (clean.email && await artistDocumentId(clean) !== id) throw new Error("El correo de la ficha no coincide.");
    const ref = doc(db, "artistCatalog", id);
    await runTransaction(db, async (transaction) => {
      const current = await transaction.get(ref);
      if (!current.exists() || current.data().revision !== revision || current.data().email !== clean.email) {
        throw new Error("La ficha cambió. Actualiza el catálogo antes de guardar.");
      }
      transaction.set(ref, { ...clean, revision: revision + 1, updatedBy: user.uid, updatedAt: serverTimestamp() });
    });
    return revision + 1;
  }

  function renderClientLink() {
    $("#clientLinkStatus").textContent = state.clientId ? "Ficha vinculada al presupuesto" : "";
    clientDirectory.updateSelection();
    const list = $("#quoteClientContacts");
    const focusedId = list.contains(document.activeElement) ? document.activeElement.dataset.clientId : "";
    const ids = normalizeClientIds(state.clientId, state.clientIds).filter((id) => id !== state.clientId);
    list.replaceChildren();
    for (const id of ids) {
      const client = linkedClientCache.get(id);
      const item = document.createElement("li");
      const label = document.createElement("span");
      const name = client ? [client.name, client.email, client.phone].filter(Boolean).join(" · ") :
        client === null ? "Contacto no disponible" : "Cargando contacto…";
      label.textContent = name;
      const remove = document.createElement("button");
      remove.type = "button";
      remove.className = "text-button";
      remove.dataset.clientId = id;
      remove.textContent = "Quitar";
      remove.setAttribute("aria-label", "Quitar " + name);
      remove.addEventListener("click", () => {
        state.clientIds = state.clientIds.filter((entry) => entry !== id);
        renderClientLink();
        saveState();
        $("#quoteClientContactsStatus").textContent = "Contacto adicional eliminado.";
        (list.querySelector("button") || $("#findClient")).focus();
      });
      item.append(label, remove);
      list.append(item);
      if (!linkedClientCache.has(id) && currentUser) {
        const uid = currentUser.uid;
        linkedClientCache.set(id, undefined);
        clientStore.getClient(id).catch(() => null).then((entry) => {
          if (currentUser?.uid !== uid) return;
          linkedClientCache.set(id, entry);
          if (state.clientIds.includes(id)) renderClientLink();
        });
      }
    }
    if (focusedId) list.querySelector(`[data-client-id="${focusedId}"]`)?.focus();
  }

  async function saveQuote() {
    if (!currentUser || isSaving || isLoadingQuote || isLoadingQuotes || isDeleting) return;
    if (!syncAndValidateQuote()) return;
    isSaving = true;
    const button = $("#saveQuote");
    button.disabled = true;
    button.classList.add("is-loading");
    button.textContent = "Guardando…";
    setSaveStatus("Guardando…");
    setEditorBusy(true);
    flushPreviewRender(true);
    const quoteRef = state.quoteId ? doc(db, "quotes", state.quoteId) : doc(collection(db, "quotes"));
    state.quoteId = quoteRef.id;
    saveState();
    const total = totals();
    try {
      let namedClientId = "";
      if (state.clientId && (state.clientEmail.trim() || state.clientPhone.trim())) {
        const selected = await clientStore.getClient(state.clientId);
        if (selected && !selected.email && !selected.phone &&
            !window.confirm("Se añadirá el correo o teléfono a la ficha seleccionada. ¿Continuar?")) {
          setSaveStatus("Guardado cancelado. Revisa la ficha seleccionada.");
          return;
        }
      }
      if (!state.clientId && !state.clientEmail.trim() && !state.clientPhone.trim() && state.clientName.trim()) {
        const ownId = await clientHash("quote:" + quoteRef.id);
        const ownContact = await clientStore.getClient(ownId);
        const replacing = ownContact && normalizeClientName(ownContact.name) !== normalizeClientName(state.clientName);
        const replacementId = replacing ? await clientHash("quote:" + quoteRef.id + ":name:" + normalizeClientName(state.clientName)) : "";
        const matches = (await clientStore.findClientsByName(state.clientName, ownId)).filter((client) => client.id !== replacementId);
        if ((replacing || matches.length) && !window.confirm("Hay una ficha previa o fichas con ese nombre. ¿Crear una ficha distinta? Cancela para seleccionar una existente.")) {
          clientDirectory.open(state.clientName);
          setSaveStatus("Selecciona la ficha existente o confirma una ficha distinta.");
          return;
        }
        namedClientId = replacementId;
      }
      const link = await runTransaction(db, async (transaction) => {
        const current = await transaction.get(quoteRef);
        const version = current.exists() ? Number(current.data().version || 0) + 1 : 1;
        const client = await clientStore.prepareQuoteLink(transaction, {
          name: state.clientName, email: state.clientEmail, phone: state.clientPhone,
        }, {
          status: state.status, previousStatus: current.exists() ? current.data().status : "",
          quoteId: quoteRef.id, preferredId: state.clientId, language: state.language, namedClientId,
        });
        if (!client.id && state.clientIds.length) throw new Error("Vincula el cliente principal o quita los contactos adicionales antes de guardar.");
        const clientIds = normalizeClientIds(client.id, state.clientIds);
        const payload = JSON.stringify({ ...state, quoteId: quoteRef.id, clientId: client.id, clientIds });
        const summary = {
          quoteNumber: String(state.quoteNumber || ""),
          clientName: String(state.clientName || ""),
          clientEmail: String(state.clientEmail || ""),
          clientId: client.id,
          clientIds,
          eventName: String(state.eventName || ""),
          eventDate: String(state.eventDate || ""),
          status: state.status,
          total: total.total,
          version,
          payload,
          createdBy: current.exists() ? current.data().createdBy : currentUser.uid,
          updatedAt: serverTimestamp(),
        };
        if (!current.exists()) summary.createdAt = serverTimestamp();
        client.write();
        transaction.set(quoteRef, summary, { merge: current.exists() });
        transaction.set(doc(collection(quoteRef, "versions"), String(version)), { version, payload, savedBy: currentUser.uid, savedAt: serverTimestamp() });
        return { id: client.id, ids: clientIds, outcome: client.outcome };
      });
      state.quoteId = quoteRef.id;
      state.clientId = link.id;
      state.clientIds = link.ids;
      addingNamedClientIdentity = false;
      renderClientLink();
      clientDirectory.refresh();
      saveState();
      try {
        await loadSavedQuotes();
      } catch (error) {
        console.error(error);
        setSaveStatus("Guardado, pero no se ha podido actualizar el histórico");
        return;
      }
      setSaveStatus(link.outcome === "created" ? "Guardado · Ficha de cliente creada" :
        link.outcome === "linked" ? "Guardado · Cliente vinculado" : "Guardado · Añade nombre, correo o teléfono para vincular un cliente");
    } catch (error) {
      console.error(error);
      if (error instanceof ClientIdentityConflict) {
        $("#clientDirectory").open = true;
        clientDirectory.open(state.clientName);
        setSaveStatus(error.message);
      } else {
        setSaveStatus(error.code === "permission-denied" ? "No tienes permisos para guardar este presupuesto" :
          ["Revisa el nombre, el correo y el teléfono del cliente.", "Vincula el cliente principal o quita los contactos adicionales antes de guardar."].includes(error.message) ? error.message : "No se ha podido guardar");
      }
    } finally {
      isSaving = false;
      button.disabled = false;
      button.classList.remove("is-loading");
      button.textContent = "Guardar";
      setEditorBusy(false);
    }
  }

  async function openQuote(id, trigger) {
    if (isLoadingQuote || isSaving || isLoadingQuotes || isDeleting) return;
    const quote = savedQuotes.find((entry) => entry.id === id);
    if (!quote) return;
    isLoadingQuote = true;
    if (trigger) {
      trigger.disabled = true;
      trigger.classList.add("is-loading");
      trigger.setAttribute("aria-busy", "true");
    }
    setSaveStatus("Cargando presupuesto…");
    setEditorBusy(true);
    try {
      await new Promise((resolve) => requestAnimationFrame(resolve));
      state = normalizeState(JSON.parse(quote.payload));
      addingNamedClientIdentity = false;
      state.quoteId = id;
      render();
      setSaveStatus(`Presupuesto cargado · versión ${quote.version || 1}`);
    } catch {
      setSaveStatus("El presupuesto guardado no es válido");
    } finally {
      isLoadingQuote = false;
      setEditorBusy(false);
      renderSavedQuotes();
    }
  }

  async function deleteQuote(id) {
    if (isSaving || isLoadingQuote || isLoadingQuotes || isDeleting) return;
    const quote = savedQuotes.find((entry) => entry.id === id);
    if (!quote || !window.confirm(`¿Eliminar ${quote.quoteNumber || "este presupuesto"} y todo su historial? Esta acción no se puede deshacer.`)) return;
    isDeleting = true;
    setEditorBusy(true);
    setSaveStatus("Eliminando…");
    try {
      const quoteRef = doc(db, "quotes", id);
      const versions = await getDocs(collection(quoteRef, "versions"));
      for (let start = 0; start < versions.docs.length; start += 499) {
        const batch = writeBatch(db);
        versions.docs.slice(start, start + 499).forEach((snapshot) => batch.delete(snapshot.ref));
        await batch.commit();
      }
      const batch = writeBatch(db);
      batch.delete(quoteRef);
      await batch.commit();
      if (state.quoteId === id) state = createInitialState();
      try {
        await loadSavedQuotes();
      } catch (error) {
        console.error(error);
        render();
        setSaveStatus("Presupuesto eliminado, pero no se ha podido actualizar el histórico");
        return;
      }
      render();
      setSaveStatus("Presupuesto eliminado");
    } catch (error) {
      console.error(error);
      setSaveStatus(error.code === "permission-denied" ? "No tienes permisos para eliminar este presupuesto" : "No se ha podido eliminar");
    } finally {
      isDeleting = false;
      setEditorBusy(false);
    }
  }

  function updateFromTarget(target) {
    const field = target.id;
    if (field === "language") {
      const currentLanguageValue = currentLanguage();
      const selection = resolveQuoteLanguageSelection(
        currentLanguageValue,
        target.value,
        quoteLineInputsContainBadInput(),
      );
      if (!selection.accepted) {
        target.value = selection.language;
        setSaveStatus(t("invalidLineItems"));
        return false;
      }
      changeLanguage(selection.language);
      render();
      return true;
    }
    if (field === "terms") {
      state.terms = target.value.split("\n");
      schedulePreviewRender();
      return true;
    }
    if (field in state) {
      if (field === "clientName" && state.clientId && state.clientName !== target.value &&
          ((!state.clientEmail.trim() && !state.clientPhone.trim()) || addingNamedClientIdentity)) {
        state.clientIds = replacePrimaryClientIds(state.clientId, "", state.clientIds);
        state.clientId = "";
        addingNamedClientIdentity = false;
        renderClientLink();
      }
      if (["clientEmail", "clientPhone"].includes(field) && state[field] !== target.value) {
        if (state.clientId && (addingNamedClientIdentity || (!state.clientEmail.trim() && !state.clientPhone.trim()))) {
          addingNamedClientIdentity = true;
        } else {
          state.clientIds = replacePrimaryClientIds(state.clientId, "", state.clientIds);
          state.clientId = "";
        }
        renderClientLink();
      }
      state[field] = target.type === "checkbox" ? target.checked : target.value;
      schedulePreviewRender();
      return true;
    }
    if (target.dataset.item !== undefined) {
      const item = state.items[Number(target.dataset.item)];
      if (!item) return false;
      const value = target.type === "number" ? readQuoteLineInput(target) : target.value;
      if (value === null) {
        setSaveStatus(t("invalidLineItems"));
        return false;
      }
      item[target.dataset.field] = value;
      if (target.dataset.field === "name") item.nameEdited = true;
      if (target.dataset.field === "description") item.descriptionEdited = true;
      updateItemLineTotal(target, item);
      schedulePreviewRender();
      return true;
    }
    return false;
  }

  function syncStateFromForm() {
    ["language", "quoteNumber", "quoteDate", "validUntil", "clientName", "clientEmail", "clientPhone", "status", "eventName", "eventDate", "eventPlace", "guests", "intro"].forEach((field) => {
      const target = $(`#${field}`);
      if (!target) return;
      state[field] = field === "guests" ? Number(target.value || 0) : target.value;
    });
    state.includeTax = $("#includeTax").checked;
    state.hideBranding = $("#hideBranding").checked;
    state.terms = $("#terms").value.split("\n");
    $("#itemsBody").querySelectorAll("[data-item]").forEach((target) => {
      const item = state.items[Number(target.dataset.item)];
      if (!item) return;
      const value = target.type === "number" ? Number(target.value || 0) : target.value;
      item[target.dataset.field] = value;
      const base = allItems.find((entry) => entry.id === item.id);
      if (base && target.dataset.field === "name") item.nameEdited = value !== itemText(base, currentLanguage()).name;
      if (base && target.dataset.field === "description") item.descriptionEdited = value !== String(itemText(base, currentLanguage()).description || "");
    });
  }

  function quoteLineInputsAreValid() {
    const inputs = $("#itemsBody").querySelectorAll(
      'input[type="number"][data-field="qty"], input[type="number"][data-field="price"]',
    );
    return areQuoteLineInputsValid(inputs);
  }

  function quoteLineInputsContainBadInput() {
    const inputs = $("#itemsBody").querySelectorAll(
      'input[type="number"][data-field="qty"], input[type="number"][data-field="price"]',
    );
    return Array.from(inputs).some((input) => input.validity?.badInput);
  }

  function syncAndValidateQuote() {
    if (!quoteLineInputsAreValid()) {
      setSaveStatus(t("invalidLineItems"));
      return false;
    }
    syncStateFromForm();
    if (!hasValidLineItems(state.items, state.includeTax)) {
      setSaveStatus(t("invalidLineItems"));
      return false;
    }
    return true;
  }

  function bindEvents() {
    document.addEventListener("input", (event) => {
      if (event.target.tagName !== "SELECT" && event.target.type !== "checkbox") updateFromTarget(event.target);
    });
    document.addEventListener("change", (event) => updateFromTarget(event.target));
    document.addEventListener("click", (event) => {
      const removeButton = event.target.closest("[data-remove]");
      if (removeButton) {
        state.items.splice(Number(removeButton.dataset.remove), 1);
        render();
        return;
      }
      const openButton = event.target.closest("[data-open-quote]");
      if (openButton) {
        openQuote(openButton.dataset.openQuote, openButton);
        return;
      }
      const deleteButton = event.target.closest("[data-delete-quote]");
      if (deleteButton) deleteQuote(deleteButton.dataset.deleteQuote);
    });
    $("#applyTemplate").addEventListener("click", () => {
      const template = data.templates.find((item) => item.id === $("#templateSelect").value);
      if (!template) return;
      const copy = templateText(template, currentLanguage());
      state.templateId = template.id;
      state.eventName = copy.eventType;
      state.intro = copy.intro;
      state.items = templateItems(template, currentLanguage());
      state.terms = defaultTerms(currentLanguage());
      render();
    });
    $("#addItem").addEventListener("click", () => {
      const item = allItems.find((entry) => entry.id === $("#catalogItem").value);
      if (!item) return;
      state.items.push({ ...item, ...itemText(item, currentLanguage()), qty: 1, custom: false, nameEdited: false, descriptionEdited: false });
      render();
    });
    $("#addCustom").addEventListener("click", () => {
      state.items.push({ id: `custom-${Date.now()}`, name: t("customName"), description: t("customDescription"), price: 0, qty: 1, custom: true });
      render();
    });
    $("#newQuote").addEventListener("click", () => {
      state = createInitialState();
      render();
      setSaveStatus("Nuevo presupuesto");
    });
    $("#saveQuote").addEventListener("click", saveQuote);
    $("#refreshQuotes").addEventListener("click", () => loadSavedQuotes().catch((error) => {
      console.error(error);
      setSaveStatus(error.code === "permission-denied" ? "No tienes permisos para cargar el histórico" : "No se ha podido cargar el histórico");
    }));
    bindSavedQuotesToggle(
      $("#toggleSavedQuotes"),
      $("#savedQuotesContent"),
      $("#savedQuotesToggleLabel"),
      $(".saved-quotes-toggle-icon"),
    );
    $("#quoteSearch").addEventListener("input", renderSavedQuotes);
    $("#printQuote").addEventListener("click", printQuote);
    window.addEventListener("afterprint", finishPrinting);
    $("#copySummary").addEventListener("click", async () => {
      if (!syncAndValidateQuote()) return;
      const total = totals();
      const quoteNumber = state.hideBranding ? unbrandedQuoteNumber(state.quoteNumber) : state.quoteNumber;
      await navigator.clipboard.writeText([`${quoteNumber} - ${state.clientName || "Client"}`, `${state.eventName} · ${state.eventPlace}`, `${t("total")}: ${euro.format(total.total)}${state.includeTax ? t("taxIncluded") : t("plusTax")}`, `${t("deposit")}: ${euro.format(total.deposit)}`].join("\n"));
      $("#copySummary").textContent = t("copied");
      setTimeout(() => ($("#copySummary").textContent = t("copySummary")), 1200);
    });
    $("#importLegacyDraft").addEventListener("click", async () => {
      if (!currentUser) return;
      const legacyState = readLegacyDraft();
      if (!legacyState) {
        $("#lockError").textContent = "No se puede leer el borrador anterior. Puedes descartarlo explícitamente.";
        return;
      }
      const accountState = loadState(currentUser.uid);
      if (accountState && !archiveDraft(currentUser.uid, accountState)) {
        $("#lockError").textContent = "No se pudo conservar una copia del borrador de esta cuenta; no se ha importado el anterior.";
        return;
      }
      if (!storeUserDraft(currentUser.uid, legacyState)) {
        $("#lockError").textContent = "No se pudo guardar el borrador anterior; sigue guardado en este dispositivo.";
        return;
      }
      try {
        localStorage.removeItem(legacyDraftKey);
      } catch {
        $("#lockError").textContent = "El borrador se ha importado, pero no se pudo retirar la copia anterior del dispositivo.";
      }
      await openQuoteWorkspace(currentUser, legacyState);
    });
    $("#discardLegacyDraft").addEventListener("click", async () => {
      if (!currentUser || !window.confirm("¿Descartar definitivamente el borrador anterior guardado en este dispositivo?")) return;
      try {
        localStorage.removeItem(legacyDraftKey);
      } catch {
        $("#lockError").textContent = "No se pudo descartar el borrador anterior.";
        return;
      }
      await openQuoteWorkspace(currentUser, loadState(currentUser.uid) || createInitialState());
    });
    $("#swapDraftBackup").addEventListener("click", () => {
      if (!currentUser) return;
      if (!syncAndValidateQuote()) return;
      flushPreviewRender(true);
      const drafts = readDraftArchive(currentUser.uid);
      const previous = drafts.pop();
      if (!previous) return;
      drafts.push({ savedAt: Date.now(), state });
      if (!saveDraftArchive(currentUser.uid, drafts)) {
        setSaveStatus("No se pudo intercambiar el borrador guardado");
        return;
      }
      state = normalizeState(previous.state);
      render();
      refreshDraftArchiveControl();
      setSaveStatus("Se ha recuperado el otro borrador local");
    });
    $("#discardLocalDraft").addEventListener("click", () => {
      if (!currentUser || !window.confirm("¿Descartar el borrador local de esta cuenta? El histórico guardado no se eliminará.")) return;
      try {
        localStorage.removeItem(userDraftKey(currentUser.uid));
      } catch {
        setSaveStatus("No se pudo descartar el borrador local");
        return;
      }
      state = createInitialState();
      render();
      setSaveStatus("Borrador local descartado; el histórico sigue intacto");
    });
    $("#lockForm").addEventListener("submit", async (event) => {
      event.preventDefault();
      try {
        await signInWithPopup(auth, new GoogleAuthProvider());
      } catch (error) {
        $("#lockError").textContent = "No se ha podido iniciar sesión.";
        console.error(error);
      }
    });
  }

  function changeLanguage(language) {
    const previousLanguage = currentLanguage();
    const previousTerms = state.terms.join("\n");
    const wasDefaultTerms = Object.values(data.localizedTerms).some((terms) => terms.join("\n") === previousTerms);
    const template = data.templates.find((item) => item.id === state.templateId) || data.templates[0];
    const previousTemplate = templateText(template, previousLanguage);
    state.language = data.copy[language] ? language : defaultLanguage;
    state.items = state.items.map((item) => localizedItem(item, state.language));
    if (state.eventName === previousTemplate.eventType) state.eventName = templateText(template, state.language).eventType;
    if (state.intro === previousTemplate.intro) state.intro = templateText(template, state.language).intro;
    if (wasDefaultTerms) state.terms = defaultTerms(state.language);
  }

  function updateItemLineTotal(target, item) {
    const lineTotal = target.closest("tr")?.querySelector(".line-total");
    const amount = Number(item.qty || 0) * Number(item.price || 0);
    if (lineTotal) lineTotal.textContent = Number.isFinite(amount) ? euro.format(amount) : "";
  }

  function setSaveStatus(message) {
    $("#saveStatus").textContent = message;
  }

  function setEditorBusy(busy) {
    const appShell = $("#quoteApp");
    appShell.classList.toggle("is-busy", busy);
    appShell.setAttribute("aria-busy", String(busy));
  }

  function printQuote() {
    if (isPrinting || isSaving || isLoadingQuote || isLoadingQuotes || isDeleting) return;
    if (!syncAndValidateQuote()) return;
    isPrinting = true;
    const button = $("#printQuote");
    button.disabled = true;
    button.classList.add("is-loading");
    button.textContent = "Preparando PDF…";
    button.setAttribute("aria-busy", "true");
    setSaveStatus("Preparando vista para imprimir…");
    flushPreviewRender(true);

    requestAnimationFrame(() => requestAnimationFrame(() => {
      if (!syncAndValidateQuote()) {
        finishPrinting();
        return;
      }
      flushPreviewRender(true);
      const quote = $("#preview .quote-sheet");
      if (!quote) {
        setSaveStatus("No se ha podido preparar el presupuesto");
        finishPrinting();
        return;
      }
      window.print();
    }));
  }

  function finishPrinting() {
    if (!isPrinting) return;
    isPrinting = false;
    const button = $("#printQuote");
    button.disabled = false;
    button.classList.remove("is-loading");
    button.textContent = "Imprimir / PDF";
    button.removeAttribute("aria-busy");
    if ($("#saveStatus").textContent === "Preparando vista para imprimir…") setSaveStatus("");
  }

  function formatDate(value) {
    if (!isValidDateValue(value)) return "";
    const date = new Date(`${value}T00:00:00`);
    const locales = { ca: "ca-ES", es: "es-ES", en: "en-GB" };
    return new Intl.DateTimeFormat(locales[currentLanguage()] || "ca-ES", { day: "2-digit", month: "long", year: "numeric" }).format(date);
  }

  function formatSavedDate(value) {
    return value?.toDate ? new Intl.DateTimeFormat("es-ES", { dateStyle: "short" }).format(value.toDate()) : "Sin fecha";
  }

  function statusLabel(status) {
    return { draft: "Borrador", sent: "Enviado", accepted: "Aceptado", discarded: "Descartado" }[status] || "Borrador";
  }

  function unbrandedQuoteNumber(value) {
    return String(value || "").replace(/^CBME[-\s]*/i, "");
  }

  function escapeHtml(value) {
    return String(value).replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;").replaceAll("'", "&#039;");
  }

  function escapeAttr(value) {
    return escapeHtml(value).replaceAll("\n", " ");
  }

  const clientDirectory = bindClientDirectory(document, {
    store: clientStore,
    isAuthorized: () => !!currentUser,
    getLinkedIds: () => state.clientIds,
    getPrimaryId: () => state.clientId,
    onUseClient: (client) => {
      const current = [state.clientName, state.clientEmail, state.clientPhone];
      const next = [client.name || "", client.email || "", client.phone || ""];
      if (current.some((value, index) => value && value !== next[index]) &&
          !window.confirm("¿Sustituir los datos del cliente en este presupuesto?")) return false;
      state.clientIds = replacePrimaryClientIds(state.clientId, client.id, state.clientIds);
      state.clientId = client.id;
      addingNamedClientIdentity = false;
      linkedClientCache.set(client.id, client);
      state.clientName = client.name || "";
      state.clientEmail = client.email || "";
      state.clientPhone = client.phone || "";
      render();
      setSaveStatus("Ficha seleccionada · Guarda el presupuesto para vincularla");
      return true;
    },
    onAddClient: (client) => {
      try { state.clientIds = addSecondaryClientId(state.clientId, state.clientIds, client.id); }
      catch (error) {
        $("#quoteClientContactsStatus").textContent = error.message;
        return false;
      }
      linkedClientCache.set(client.id, client);
      renderClientLink();
      saveState();
      $("#quoteClientContactsStatus").textContent = "Contacto adicional añadido.";
      return true;
    },
    onOpenQuote: async (id) => {
      const snapshot = await getDoc(doc(db, "quotes", id));
      if (!snapshot.exists()) throw new Error("Presupuesto no disponible.");
      savedQuotes = [...savedQuotes.filter((entry) => entry.id !== id), { id, ...snapshot.data() }];
      await openQuote(id);
    },
  });
  $("#findClient").addEventListener("click", () => clientDirectory.open());
  const artistCatalog = bindArtistCatalog(document, {
    loadArtists, importArtists, saveArtist,
    addItem: (item) => {
      state.items.push(item);
      render();
    },
  });
  bindEvents();
  render();
  onAuthStateChanged(auth, async (user) => {
    artistCatalog.reset();
    linkedClientCache.clear();
    $("#quoteClientContacts").replaceChildren();
    $("#quoteClientContactsStatus").textContent = "";
    clientDirectory.reset();
    if (!user) {
      currentUser = null;
      savedQuotes = [];
      $("#lockScreen").classList.remove("is-hidden");
      $("#quoteApp").classList.add("is-hidden");
      $("#legacyDraftNotice").classList.add("is-hidden");
      $("#lockForm button[type='submit']").classList.remove("is-hidden");
      return;
    }
    if (!adminEmails.includes(user.email) || !user.emailVerified) {
      currentUser = null;
      savedQuotes = [];
      $("#lockScreen").classList.remove("is-hidden");
      $("#quoteApp").classList.add("is-hidden");
      $("#legacyDraftNotice").classList.add("is-hidden");
      $("#lockForm button[type='submit']").classList.remove("is-hidden");
      $("#lockError").textContent = "Esta cuenta no tiene acceso.";
      await signOut(auth);
      return;
    }
    currentUser = user;
    if (hasLegacyDraft()) {
      const legacyState = readLegacyDraft();
      const accountState = loadState(user.uid);
      $("#migrationAccount").textContent = user.email || "cuenta autenticada";
      $("#migrationConflictMessage").textContent = accountState
        ? "Ya hay un borrador de esta cuenta. Si importas el anterior, el actual quedará guardado como copia intercambiable."
        : "Al importar, el borrador quedará asociado a esta cuenta y caducará tras 30 días sin cambios.";
      $("#importLegacyDraft").disabled = !legacyState;
      $("#lockError").textContent = legacyState ? "" : "No se puede leer el borrador anterior. Puedes descartarlo explícitamente.";
      $("#legacyDraftNotice").classList.remove("is-hidden");
      $("#lockForm button[type='submit']").classList.add("is-hidden");
      return;
    }
    await openQuoteWorkspace(user, loadState(user.uid) || createInitialState());
  });
})();
