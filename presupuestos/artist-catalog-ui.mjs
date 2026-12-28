import { artistQuoteItem, normalizeArtist, parseArtistExport } from "./artist-catalog.mjs";

const fields = ["contactEmail", "name", "formats", "area", "links", "pricingNotes", "missing", "notes", "clientDescription", "clientPrice", "status"];
const statuses = { pending_review: "Pendiente", approved: "Aprobado", declined: "Descartado" };

export function bindArtistCatalog(root, { loadArtists, importArtists, saveArtist, addItem }) {
  const $ = (selector) => root.querySelector(selector);
  let artists = [];
  let selected = null;
  let pendingImport = null;
  let generation = 0;
  let loadSequence = 0;
  let busy = false;
  const message = (text) => { $("#artistStatus").textContent = text; };

  function isFormDirty() {
    const artist = artists.find((entry) => entry.id === selected);
    return !!artist && fields.some((field) => $("#artist-" + field).value !== (artist[field] || ""));
  }

  function isDirty() {
    return isFormDirty() || !!$("#artistEventPrice").value;
  }

  function discardChanges() {
    return !isDirty() || window.confirm("¿Descartar los cambios de esta ficha que aún no has guardado?");
  }

  function renderList() {
    const term = $("#artistSearch").value.trim().toLocaleLowerCase();
    const select = $("#artistSelect");
    select.replaceChildren();
    const placeholder = document.createElement("option");
    placeholder.value = "";
    placeholder.textContent = "Selecciona un artista";
    select.append(placeholder);
    for (const artist of artists.filter((entry) => entry.id === selected ||
      [entry.name, entry.formats, entry.area].join(" ").toLocaleLowerCase().includes(term))) {
      const option = document.createElement("option");
      option.value = artist.id;
      option.textContent = artist.name + " · " + (statuses[artist.status] || "Pendiente");
      select.append(option);
    }
    select.value = [...select.options].some((option) => option.value === selected) ? selected : "";
    $("#artistEditor").hidden = !selected;
  }

  function showSelection() {
    selected = $("#artistSelect").value || null;
    const artist = artists.find((entry) => entry.id === selected);
    $("#artistEditor").hidden = !artist;
    if (!artist) return;
    $("#artistEmail").textContent = artist.email || artist.contactEmail || "Sin correo registrado";
    $("#artistContactEmailLabel").hidden = !!artist.email;
    for (const field of fields) $("#artist-" + field).value = artist[field] || "";
    $("#artistEventPrice").value = "";
    $("#addArtistItem").disabled = artist.status !== "approved";
  }

  async function refresh() {
    if (!discardChanges()) return;
    showSelection();
    const token = generation;
    const sequence = ++loadSequence;
    message("Cargando catálogo…");
    try {
      const result = await loadArtists();
      if (token !== generation || sequence !== loadSequence) return;
      if (isDirty()) {
        message("Hay cambios sin guardar. Guarda la ficha antes de actualizar.");
        return;
      }
      artists = result;
      renderList();
      showSelection();
      message(artists.length + " fichas privadas.");
    } catch (error) {
      if (token === generation && sequence === loadSequence) message(error.code === "permission-denied" ? "No tienes permisos para consultar el catálogo." : "No se pudo cargar el catálogo.");
    }
  }

  function reset() {
    generation++;
    loadSequence++;
    artists = [];
    selected = null;
    pendingImport = null;
    busy = false;
    $("#artistSearch").value = "";
    $("#artistImportFile").value = "";
    $("#updateExistingArtists").checked = false;
    $("#artistEmail").textContent = "";
    for (const field of fields) $("#artist-" + field).value = "";
    $("#artistEventPrice").value = "";
    $("#importArtists").disabled = true;
    $("#artistCatalog").open = false;
    renderList();
    message("");
  }

  $("#artistCatalog").addEventListener("toggle", () => {
    if ($("#artistCatalog").open) refresh();
  });
  $("#refreshArtists").addEventListener("click", refresh);
  $("#artistSearch").addEventListener("input", renderList);
  $("#artistSelect").addEventListener("change", () => {
    if (busy || !discardChanges()) {
      $("#artistSelect").value = selected || "";
      return;
    }
    showSelection();
  });
  $("#artistImportFile").addEventListener("change", async (event) => {
    pendingImport = null;
    $("#importArtists").disabled = true;
    const file = event.target.files[0];
    if (!file) return;
    const token = generation;
    try {
      if (file.size > 1000000) throw new Error("Archivo demasiado grande");
      const parsed = parseArtistExport(JSON.parse(await file.text()));
      if (token !== generation) return;
      pendingImport = parsed;
      $("#importArtists").disabled = !parsed.length;
      message(parsed.length + " fichas preparadas. Solo se importarán las nuevas.");
    } catch (error) {
      if (token === generation) message(error.message || "Archivo no válido.");
    }
  });
  $("#importArtists").addEventListener("click", async () => {
    if (!pendingImport || busy) return;
    busy = true;
    const token = generation;
    $("#importArtists").disabled = true;
    try {
      const updateExisting = $("#updateExistingArtists").checked;
      if (updateExisting && !window.confirm("Se actualizarán los datos privados de fichas existentes y volverán a revisión si cambian. ¿Continuar?")) return;
      const result = await importArtists(pendingImport, updateExisting);
      if (token !== generation) return;
      pendingImport = null;
      $("#artistImportFile").value = "";
      $("#updateExistingArtists").checked = false;
      await refresh();
      message("Nuevas " + result.added + " · Actualizadas " + result.updated + " · Sin cambios " + result.skipped + ".");
    } catch {
      if (token === generation) message("Importación incompleta. Puedes reintentar sin duplicar fichas.");
    } finally {
      if (token === generation) {
        busy = false;
        $("#importArtists").disabled = !pendingImport;
      }
    }
  });
  $("#artistEditor").addEventListener("submit", async (event) => {
    event.preventDefault();
    if (!selected || busy) return;
    const artist = artists.find((entry) => entry.id === selected);
    const values = Object.fromEntries(fields.map((field) => [field, $("#artist-" + field).value]));
    const token = generation;
    try {
      const updated = normalizeArtist({ ...artist, ...values });
      busy = true;
      const revision = await saveArtist(artist.id, updated, artist.revision);
      if (token !== generation) return;
      artists = artists.map((entry) => entry.id === artist.id ? { ...updated, id: artist.id, revision } : entry);
      renderList();
      showSelection();
      message("Ficha guardada.");
    } catch (error) {
      if (token === generation) message(error.message || "No se pudo guardar la ficha.");
    } finally {
      if (token === generation) busy = false;
    }
  });
  $("#artistEditor").addEventListener("input", (event) => {
    const editable = fields.filter((field) => field !== "status").map((field) => "artist-" + field);
    if (editable.includes(event.target.id) && $("#artist-status").value === "approved") {
      $("#artist-status").value = "pending_review";
      message("La ficha modificada necesita una nueva aprobación.");
    }
    const artist = artists.find((entry) => entry.id === selected);
    $("#addArtistItem").disabled = !artist || artist.status !== "approved" || isFormDirty();
  });
  $("#addArtistItem").addEventListener("click", () => {
    try {
      if (isFormDirty()) throw new Error("Guarda y aprueba los cambios antes de añadir la partida.");
      const artist = artists.find((entry) => entry.id === selected);
      const rawPrice = $("#artistEventPrice").value.trim();
      if (!rawPrice) throw new Error("Introduce el precio de venta para este evento.");
      addItem(artistQuoteItem(artist, Number(rawPrice)));
      message("Partida añadida al presupuesto.");
    } catch (error) {
      message(error.message || "No se pudo añadir la partida.");
    }
  });
  reset();
  return { reset, refresh };
}
