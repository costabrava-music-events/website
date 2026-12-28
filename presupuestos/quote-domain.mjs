import { normalizeClientIds, validClientId } from "./client-directory.mjs";

const DEFAULT_LANGUAGE = "ca";
const QUOTE_STATUSES = ["draft", "sent", "accepted", "discarded"];

export function readQuoteLineInput(input) {
  if (input?.validity?.badInput) return null;
  const rawValue = String(input?.value ?? "").trim();
  if (rawValue === "") return 0;
  const amount = Number(rawValue);
  return Number.isFinite(amount) && amount >= 0 ? amount : null;
}

export function resolveQuoteLanguageSelection(currentLanguage, requestedLanguage, hasIncompleteLineInput) {
  return hasIncompleteLineInput
    ? { accepted: false, language: currentLanguage }
    : { accepted: true, language: requestedLanguage };
}

export function areQuoteLineInputsValid(inputs) {
  return Array.from(inputs || []).every((input) => readQuoteLineInput(input) !== null);
}

export function createQuoteDomain(data, { now = () => new Date() } = {}) {
  const allItems = data.catalog.flatMap((group) =>
    group.items.map((item) => ({ ...item, group: group.group })),
  );

  function makeQuoteNumber() {
    const date = now();
    return `CBME-${date.getFullYear()}${String(date.getMonth() + 1).padStart(2, "0")}${String(date.getDate()).padStart(2, "0")}`;
  }

  function todayISO() {
    const current = now();
    return new Date(current.getTime() - current.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
  }

  function isValidDateValue(value) {
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(value || ""));
    if (!match) return false;
    const date = new Date(`${value}T00:00:00`);
    return !Number.isNaN(date.getTime()) && date.getFullYear() === Number(match[1]) && date.getMonth() + 1 === Number(match[2]) && date.getDate() === Number(match[3]);
  }

  function defaultTerms(language = DEFAULT_LANGUAGE) {
    return [...(data.localizedTerms[language] || data.localizedTerms[DEFAULT_LANGUAGE] || data.defaultTerms)];
  }

  function templateText(template, language = DEFAULT_LANGUAGE) {
    const copy = data.templateCopy[template.id] && data.templateCopy[template.id][language];
    return copy ? { name: copy[0], eventType: copy[1], intro: copy[2] } : { name: template.name, eventType: template.eventType, intro: template.intro };
  }

  function itemText(item, language = DEFAULT_LANGUAGE) {
    const copy = data.itemCopy[item.id] && data.itemCopy[item.id][language];
    return copy ? { name: copy[0], description: copy[1] } : { name: item.name, description: item.description };
  }

  function localizedItem(item, language = DEFAULT_LANGUAGE) {
    if (item.custom) return item;
    const base = allItems.find((entry) => entry.id === item.id) || item;
    const copy = itemText(base, language);
    return { ...item, ...(item.nameEdited ? {} : { name: copy.name }), ...(item.descriptionEdited ? {} : { description: copy.description }), group: base.group };
  }

  function templateItems(template, language = DEFAULT_LANGUAGE) {
    return template.itemIds
      .map((id) => allItems.find((item) => item.id === id))
      .filter(Boolean)
      .map((item) => ({ ...item, ...itemText(item, language), qty: 1, custom: false, nameEdited: false, descriptionEdited: false }));
  }

  function createInitialState() {
    const language = DEFAULT_LANGUAGE;
    const template = data.templates[0];
    return {
      quoteId: null,
      language,
      templateId: template.id,
      quoteNumber: makeQuoteNumber(),
      quoteDate: todayISO(),
      validUntil: "",
      clientName: "",
      clientEmail: "",
      clientPhone: "",
      clientId: "",
      clientIds: [],
      status: "draft",
      eventName: templateText(template, language).eventType,
      eventDate: "",
      eventPlace: "Costa Brava / Girona",
      guests: 120,
      intro: templateText(template, language).intro,
      includeTax: false,
      hideBranding: false,
      items: templateItems(template, language),
      terms: defaultTerms(language),
    };
  }

  function normalizeItem(item, language) {
    const base = allItems.find((entry) => entry.id === item.id) || item;
    const copy = itemText(base, language);
    const name = String(item.name ?? copy.name);
    const description = String(item.description ?? copy.description ?? "");
    const nameEdited = item.nameEdited === true || (item.nameEdited !== false && name !== copy.name);
    const descriptionEdited = item.descriptionEdited === true || (item.descriptionEdited !== false && description !== String(copy.description || ""));
    return {
      ...item,
      ...(!item.custom && !nameEdited ? { name: copy.name } : { name }),
      ...(!item.custom && !descriptionEdited ? { description: copy.description } : { description }),
      group: base.group,
      nameEdited,
      descriptionEdited,
      qty: Number(item.qty || 0),
      price: Number(item.price || 0),
    };
  }

  function normalizeState(draft) {
    const fresh = createInitialState();
    const language = data.copy[draft.language] ? draft.language : DEFAULT_LANGUAGE;
    return {
      ...fresh,
      ...draft,
      language,
      clientId: typeof draft.clientId === "string" && /^[a-f0-9]{64}$/.test(draft.clientId) ? draft.clientId : "",
      clientIds: normalizeClientIds(validClientId(draft.clientId) ? draft.clientId : "", draft.clientIds),
      clientPhone: String(draft.clientPhone || ""),
      quoteDate: isValidDateValue(draft.quoteDate) ? draft.quoteDate : fresh.quoteDate,
      validUntil: isValidDateValue(draft.validUntil) ? draft.validUntil : "",
      eventDate: isValidDateValue(draft.eventDate) ? draft.eventDate : "",
      status: QUOTE_STATUSES.includes(draft.status) ? draft.status : "draft",
      terms: Array.isArray(draft.terms) ? draft.terms : String(draft.terms || "").split("\n"),
      items: Array.isArray(draft.items) ? draft.items.map((item) => normalizeItem(item, language)) : fresh.items,
    };
  }

  function calculateTotals(items, includeTax) {
    const base = items.reduce((sum, item) => sum + Number(item.price || 0) * Number(item.qty || 0), 0);
    const tax = includeTax ? base * data.taxRate : 0;
    const total = base + tax;
    const deposit = Math.round(total * data.depositRate);
    return { base, tax, total, deposit, pending: total - deposit };
  }

  function hasValidLineItems(items, includeTax = false) {
    if (!Array.isArray(items) || !items.every((item) => {
      const quantity = Number(item?.qty);
      const price = Number(item?.price);
      return Number.isFinite(quantity) && quantity >= 0 && Number.isFinite(price) && price >= 0;
    })) return false;
    return Object.values(calculateTotals(items, includeTax)).every(Number.isFinite);
  }

  return {
    allItems,
    calculateTotals,
    createInitialState,
    defaultTerms,
    hasValidLineItems,
    isValidDateValue,
    itemText,
    localizedItem,
    makeQuoteNumber,
    normalizeState,
    templateItems,
    templateText,
    todayISO,
  };
}
