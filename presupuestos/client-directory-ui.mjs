import { isMarketingEligible, marketingCsv, reviewReason, MAX_QUOTE_CLIENTS, normalizeClientName } from "./client-directory.mjs";

export function bindClientDirectory(root, { store, isAuthorized, onUseClient, onOpenQuote, onAddClient,
  getLinkedIds = () => [], getPrimaryId = () => "" }) {
  const $ = (id) => root.querySelector("#" + id);
  const fields = ["name", "email", "phone", "language", "stage", "tags", "notes", "marketingStatus", "marketingEvidence"];
  const stageLabels = { inquiry: "Consulta recibida", quoted: "Presupuesto enviado", customer: "Cliente", closed: "Cerrado" };
  let clients = [], selected = "", loaded = false, dirty = false, busy = false, generation = 0, historyGeneration = 0, reviewGeneration = 0;
  let originalMarketing = { status: "unknown", email: "" };
  const message = (text) => { $("clientDirectoryStatus").textContent = text; };
  const editor = $("clientDirectoryEditor");
  const field = (name) => $("directory-" + name);
  function filtered() {
    const term = normalizeClientName($("clientDirectorySearch").value);
    const language = $("clientDirectoryLanguage").value;
    const stage = $("clientDirectoryStage").value;
    const tag = $("clientDirectoryTag").value;
    return clients.filter((client) =>
      (!language || client.language === language) && (!stage || client.stage === stage) &&
      (!tag || (client.tags || []).includes(tag)) &&
      normalizeClientName([client.name, client.email, client.phone, ...(client.tags || [])].join(" ")).includes(term));
  }
  function tags() {
    const select = $("clientDirectoryTag");
    const previous = select.value;
    const values = [...new Set(clients.flatMap((client) => client.tags || []))].sort((a, b) => a.localeCompare(b));
    select.replaceChildren(new Option("Todas", ""), ...values.map((tag) => new Option(tag, tag)));
    select.value = values.includes(previous) ? previous : "";
  }
  function options() {
    const select = $("clientDirectorySelect");
    const visible = filtered();
    const linked = getLinkedIds();
    const primary = getPrimaryId();
    select.replaceChildren(new Option("Selecciona un cliente", ""));
    for (const client of visible) {
      const linkLabel = client.id === primary ? "Principal" : linked.includes(client.id) ? "Adicional" : "";
      select.add(new Option([client.name || client.email || client.phone, client.email, stageLabels[client.stage], linkLabel].filter(Boolean).join(" · "), client.id));
    }
    select.value = visible.some((client) => client.id === selected) ? selected : "";
    $("clientDirectoryUse").disabled = !select.value || busy;
    $("clientDirectoryAddSecondary").disabled = !select.value || !primary || linked.includes(select.value) || linked.length >= MAX_QUOTE_CLIENTS || busy;
    $("clientDirectoryExport").disabled = !visible.some(isMarketingEligible) || busy;
  }
  function canDiscard() {
    return !dirty || window.confirm("¿Descartar los cambios sin guardar de esta ficha?");
  }
  function clearEditor() {
    editor.reset();
    editor.hidden = true;
    selected = "";
    dirty = false;
    historyGeneration++;
    $("clientDirectoryHistory").replaceChildren();
    $("clientDirectoryLastInteraction").textContent = "";
    $("directoryMarketingHelp").textContent = "";
    originalMarketing = { status: "unknown", email: "" };
  }
  function marketingHelp() {
    const status = field("marketingStatus").value;
    const email = field("email").value.trim().toLowerCase();
    const renewed = status === "opt_in" && (originalMarketing.status !== "opt_in" || email !== originalMarketing.email);
    field("marketingEvidence").required = status !== "unknown";
    $("directoryMarketingHelp").textContent = renewed ? "Para autorizar este correo, registra una nueva referencia de autorización. La fecha se guardará automáticamente." : "";
  }
  function dateText(value) {
    const date = value?.toDate ? value.toDate() : value instanceof Date ? value : null;
    return date && !Number.isNaN(date.getTime()) ? new Intl.DateTimeFormat("es-ES", { dateStyle: "medium" }).format(date) : "Sin registrar";
  }
  async function loadReviews() {
    if (!isAuthorized()) return;
    const sequence = ++reviewGeneration;
    const status = $("clientMailReviewsStatus");
    const list = $("clientMailReviewsList");
    const refresh = $("clientMailReviewsRefresh");
    status.textContent = "Cargando consultas…";
    list.replaceChildren();
    refresh.disabled = true;
    try {
      const reviews = await store.listReviews();
      if (sequence !== reviewGeneration || !isAuthorized()) return;
      for (const review of reviews) {
        const item = document.createElement("li");
        item.textContent = [review.name, review.email, review.phone, reviewReason(review.reason),
          "Mensaje " + (review.messageId || review.id), dateText(review.receivedAt)].filter(Boolean).join(" · ");
        list.append(item);
      }
      status.textContent = reviews.length ? reviews.length + " consultas pendientes." : "No hay consultas pendientes.";
    } catch {
      if (sequence === reviewGeneration) status.textContent = "No se pudieron cargar las consultas. Vuelve a intentarlo.";
    } finally {
      if (sequence === reviewGeneration) refresh.disabled = false;
    }
  }
  async function history(id) {
    const sequence = ++historyGeneration;
    const list = $("clientDirectoryHistory");
    list.textContent = id ? "Cargando historial…" : "Guarda la ficha para consultar el historial.";
    if (!id) return;
    try {
      const quotes = await store.listQuotes(id);
      if (sequence !== historyGeneration || !isAuthorized()) return;
      list.replaceChildren();
      if (!quotes.length) list.textContent = "No hay presupuestos vinculados.";
      for (const quote of quotes) {
        const button = document.createElement("button");
        button.type = "button";
        button.className = "text-button";
        button.textContent = [quote.quoteNumber || "Presupuesto", quote.eventName, quote.eventDate].filter(Boolean).join(" · ");
        button.addEventListener("click", async () => {
          try { await onOpenQuote(quote.id); }
          catch { message("No se pudo abrir el presupuesto."); }
        });
        list.append(button);
      }
    } catch {
      if (sequence === historyGeneration) list.textContent = "No se pudo cargar el historial.";
    }
  }
  function showEditor(id, fresh = false) {
    const client = fresh ? null : clients.find((entry) => entry.id === id);
    selected = client?.id || "";
    editor.hidden = !client && !fresh;
    dirty = false;
    if (editor.hidden) {
      $("clientDirectoryHistory").replaceChildren();
      return;
    }
    $("clientDirectoryEditorTitle").textContent = fresh ? "Nueva ficha" : "Ficha del cliente";
    const defaults = { name: "", email: "", phone: "", language: "unknown", stage: "inquiry", tags: [], notes: "", marketingStatus: "unknown", marketingEvidence: "" };
    const data = client || defaults;
    originalMarketing = { status: data.marketingStatus, email: (data.email || "").trim().toLowerCase() };
    for (const name of fields) field(name).value = name === "tags" ? (data.tags || []).join(", ") : (data[name] || "");
    marketingHelp();
    $("clientDirectoryLastInteraction").textContent = "Última interacción registrada · " + dateText(data.lastInteractionAt);
    history(selected);
    options();
  }
  async function load() {
    if (!isAuthorized()) return;
    const sequence = ++generation;
    busy = true;
    message("Cargando clientes…");
    options();
    try {
      const result = await store.listClients();
      if (sequence !== generation || !isAuthorized()) return;
      clients = result;
      loaded = true;
      tags();
      options();
      message(clients.length + " fichas disponibles.");
    } catch {
      if (sequence === generation) message("No se pudieron cargar los clientes. Comprueba el acceso y vuelve a intentarlo.");
    } finally {
      if (sequence === generation) { busy = false; options(); }
    }
  }
  $("clientDirectory").addEventListener("toggle", () => {
    if ($("clientDirectory").open && !loaded && !busy) load();
  });
  $("clientMailReviews").addEventListener("toggle", () => {
    if ($("clientMailReviews").open) loadReviews();
  });
  $("clientMailReviewsRefresh").addEventListener("click", loadReviews);
  $("clientDirectoryRefresh").addEventListener("click", async () => {
    if (!canDiscard()) return;
    clearEditor();
    await load();
    if ($("clientMailReviews").open) loadReviews();
  });
  for (const id of ["clientDirectorySearch", "clientDirectoryLanguage", "clientDirectoryStage", "clientDirectoryTag"]) {
    $(id).addEventListener(id === "clientDirectorySearch" ? "input" : "change", options);
  }
  $("clientDirectorySelect").addEventListener("change", (event) => {
    if (!canDiscard()) { event.target.value = selected; return; }
    showEditor(event.target.value);
  });
  $("clientDirectoryNew").addEventListener("click", () => {
    if (!canDiscard()) return;
    showEditor("", true);
    field("name").focus();
  });
  editor.addEventListener("input", () => { dirty = true; marketingHelp(); });
  editor.addEventListener("change", () => { dirty = true; marketingHelp(); });
  editor.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (busy || !isAuthorized()) return;
    const input = Object.fromEntries(fields.map((name) => [name, field(name).value]));
    input.tags = input.tags.split(",").map((tag) => tag.trim()).filter(Boolean);
    if (!selected && input.name.trim() && !input.email.trim() && !input.phone.trim() &&
        clients.some((client) => normalizeClientName(client.name) === normalizeClientName(input.name)) &&
        !window.confirm("Hay fichas con ese nombre. ¿Crear una ficha distinta? Cancela para seleccionar una existente.")) {
      $("clientDirectorySearch").value = input.name.trim();
      options();
      message("Selecciona la ficha existente o confirma una ficha distinta.");
      $("clientDirectorySearch").focus();
      return;
    }
    busy = true;
    const submit = editor.querySelector("button[type=submit]");
    submit.disabled = true;
    try {
      const id = await store.saveContact(input, selected);
      if (!isAuthorized()) return;
      dirty = false;
      busy = false;
      await load();
      // Keep the saved entry selectable even when an existing filter excludes it.
      $("clientDirectorySearch").value = "";
      $("clientDirectoryLanguage").value = "";
      $("clientDirectoryStage").value = "";
      $("clientDirectoryTag").value = "";
      options();
      showEditor(id);
      message("Ficha guardada.");
    } catch (error) {
      message(error.message || "No se pudo guardar la ficha.");
    } finally {
      busy = false;
      submit.disabled = false;
      options();
    }
  });
  $("clientDirectoryUse").addEventListener("click", () => {
    if (dirty) { message("Guarda o descarta los cambios antes de usar la ficha."); return; }
    const client = clients.find((entry) => entry.id === $("clientDirectorySelect").value);
    if (!client) return;
    if (onUseClient(client) !== false) message("Ficha seleccionada para el presupuesto.");
  });
  $("clientDirectoryAddSecondary").addEventListener("click", () => {
    if (dirty) { message("Guarda o descarta los cambios antes de usar la ficha."); return; }
    const client = clients.find((entry) => entry.id === $("clientDirectorySelect").value);
    if (!client) return;
    if (onAddClient?.(client) !== false) message("Contacto adicional seleccionado para el presupuesto.");
    options();
  });
  $("clientDirectoryExport").addEventListener("click", () => {
    if (!isAuthorized()) return;
    const eligible = filtered().filter(isMarketingEligible);
    if (!eligible.length) return;
    const url = URL.createObjectURL(new Blob([marketingCsv(eligible)], { type: "text/csv;charset=utf-8" }));
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = "cbme-contactos-autorizados.csv";
    anchor.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    message(eligible.length + " contactos autorizados exportados.");
  });
  return {
    updateSelection() { options(); },
    open(search = "") {
      $("clientDirectory").open = true;
      if (search) { $("clientDirectorySearch").value = search; options(); }
      $("clientDirectorySearch").focus();
      if (!loaded && !busy) load();
    },
    refresh() { if (loaded && !dirty) load(); },
    reset() {
      generation++;
      reviewGeneration++;
      clients = [];
      loaded = false;
      busy = false;
      clearEditor();
      $("clientDirectory").open = false;
      $("clientMailReviews").open = false;
      $("clientMailReviewsList").replaceChildren();
      $("clientMailReviewsStatus").textContent = "";
      $("clientMailReviewsRefresh").disabled = false;
      $("clientDirectorySearch").value = "";
      $("clientDirectoryLanguage").value = "";
      $("clientDirectoryStage").value = "";
      tags();
      options();
      message("");
    },
  };
}
