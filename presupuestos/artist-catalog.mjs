const limits = {
  email: 254, contactEmail: 254, name: 200, formats: 1000, area: 300, links: 3000,
  pricingNotes: 3000, missing: 2000, notes: 4000,
  clientDescription: 2000, clientPrice: 300,
};

export function normalizeArtist(input, status = input?.status || "pending_review") {
  if (!input || typeof input !== "object" || !["pending_review", "approved", "declined"].includes(status)) {
    throw new Error("Ficha de artista no válida");
  }
  const artist = {};
  for (const [field, max] of Object.entries(limits)) {
    const value = input[field] ?? "";
    if (typeof value !== "string" || value.trim().length > max) throw new Error(`Campo no válido: ${field}`);
    artist[field] = value.trim();
  }
  artist.email = artist.email.toLowerCase();
  artist.contactEmail = artist.contactEmail.toLowerCase();
  if ((artist.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(artist.email)) || !artist.name) {
    throw new Error("La ficha necesita un nombre y un correo válido si se indica");
  }
  if ((artist.contactEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(artist.contactEmail)) ||
      (artist.email && artist.contactEmail)) throw new Error("Contacto de correo no válido");
  if (status === "approved" && ![artist.formats, artist.area, artist.pricingNotes, artist.clientDescription].every(Boolean)) {
    throw new Error("Para aprobar se necesitan formatos, zona, condiciones y descripción para cliente");
  }
  return { ...artist, status };
}

export function parseArtistExport(data) {
  if (![1, 2].includes(data?.version) || !Array.isArray(data.artists) || data.artists.length > 200) {
    throw new Error("Archivo de catálogo no válido o con más de 200 fichas");
  }
  const join = (value) => {
    if (!Array.isArray(value) || !value.every((entry) => typeof entry === "string")) {
      throw new Error("Lista de catálogo no válida");
    }
    return value.join("\n");
  };
  const artists = data.artists.map((entry) => normalizeArtist({
    email: entry.email, name: entry.name, formats: join(entry.formats), area: entry.area,
    links: join(entry.links), pricingNotes: entry.pricing_notes, missing: join(entry.missing),
    notes: entry.notes, clientDescription: entry.client_description, clientPrice: entry.client_price,
  }, "pending_review"));
  if (data.version === 1 && artists.some((artist) => !artist.email)) {
    throw new Error("La versión 1 requiere correo para cada ficha");
  }
  const keys = artists.map(artistIdentity);
  if (new Set(keys).size !== artists.length) {
    throw new Error("El archivo contiene identidades duplicadas");
  }
  const names = new Map();
  for (const artist of artists) {
    const name = normalizedArtistName(artist.name);
    if (names.has(name) && (!artist.email || !names.get(name))) {
      throw new Error("El archivo contiene nombres ambiguos sin correo");
    }
    names.set(name, artist.email);
  }
  return artists;
}

export async function artistId(email, cryptoProvider = globalThis.crypto) {
  const digest = await cryptoProvider.subtle.digest("SHA-256", new TextEncoder().encode(email.trim().toLowerCase()));
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

export function normalizedArtistName(name) {
  return name.normalize("NFKC").trim().replace(/\s+/g, " ").toLowerCase();
}

export function artistIdentity(artist) {
  return artist.email ? "email:" + artist.email.trim().toLowerCase() : "name:" + normalizedArtistName(artist.name);
}

export async function artistDocumentId(artist, cryptoProvider = globalThis.crypto) {
  // Existing email-based document IDs remain unchanged.
  return artistId(artist.email || "name:" + normalizedArtistName(artist.name), cryptoProvider);
}

export function mergeArtistImport(previous, incoming) {
  const current = normalizeArtist(previous);
  const source = normalizeArtist(incoming, "pending_review");
  const fields = ["name", "formats", "area", "links", "pricingNotes", "missing", "notes"];
  if (fields.every((field) => current[field] === source[field])) return null;
  return { ...current, ...Object.fromEntries(fields.map((field) => [field, source[field]])), status: "pending_review" };
}

export function artistQuoteItem(artist, price) {
  const checked = normalizeArtist(artist);
  if (checked.status !== "approved") throw new Error("La ficha aún no está aprobada");
  if (typeof price !== "number" || !Number.isFinite(price) || price < 0 || price > 1000000) {
    throw new Error("Introduce un precio de venta válido para este evento");
  }
  return {
    id: `artist-${artist.id}`, name: checked.name, description: checked.clientDescription,
    qty: 1, price, custom: true,
  };
}
