import assert from "node:assert/strict";
import test from "node:test";

import { areQuoteLineInputsValid, createQuoteDomain, readQuoteLineInput, resolveQuoteLanguageSelection } from "./quote-domain.mjs";

const fixedDate = new Date(2026, 11, 18, 12);
const data = {
  taxRate: 0.21,
  depositRate: 1 / 3,
  defaultTerms: ["Default term"],
  localizedTerms: {
    ca: ["Condicions CA"],
    es: ["Condiciones ES"],
    en: ["Terms EN"],
  },
  copy: { ca: {}, es: {}, en: {} },
  catalog: [{
    group: "So",
    items: [{ id: "speaker", name: "Equip de so", description: "Descripció base", price: 100 }],
  }],
  templates: [{
    id: "wedding",
    name: "Casament mitjà",
    eventType: "Casament",
    intro: "Proposta base",
    itemIds: ["speaker"],
  }],
  templateCopy: {
    wedding: {
      es: ["Boda mediana", "Boda", "Propuesta base"],
      en: ["Medium wedding", "Wedding", "Base proposal"],
    },
  },
  itemCopy: {
    speaker: {
      es: ["Equipo de sonido", "Descripción en español"],
      en: ["Sound system", "English description"],
    },
  },
};

function makeDomain() {
  return createQuoteDomain(data, { now: () => new Date(fixedDate) });
}

test("normalizes legacy and multi-contact quote snapshots", () => {
  const domain = makeDomain();
  const [a, b] = ["a".repeat(64), "b".repeat(64)];
  const legacy = domain.normalizeState({ clientId: a });
  assert.deepEqual(legacy.clientIds, [a]);
  const reopened = domain.normalizeState(JSON.parse(JSON.stringify({ ...legacy, clientIds: [b, a, b] })));
  assert.equal(reopened.clientId, a);
  assert.deepEqual(reopened.clientIds, [a, b]);
});

test("creates independent default state with local date, terms and template items", () => {
  const domain = makeDomain();
  const first = domain.createInitialState();

  assert.equal(first.quoteNumber, "CBME-20261218");
  assert.equal(first.quoteDate, "2026-12-18");
  assert.equal(first.language, "ca");
  assert.equal(first.eventName, "Casament");
  assert.deepEqual(first.terms, ["Condicions CA"]);
  assert.deepEqual(first.items, [{
    id: "speaker",
    name: "Equip de so",
    description: "Descripció base",
    price: 100,
    group: "So",
    qty: 1,
    custom: false,
    nameEdited: false,
    descriptionEdited: false,
  }]);

  first.terms.push("Changed");
  first.items[0].name = "Changed";
  const second = domain.createInitialState();
  assert.deepEqual(second.terms, ["Condicions CA"]);
  assert.equal(second.items[0].name, "Equip de so");
});

test("normalizes dates, language, status, terms and localized item copy", () => {
  const domain = makeDomain();
  const state = domain.normalizeState({
    language: "es",
    quoteDate: "2024-02-29",
    validUntil: "2024-02-30",
    eventDate: "2024-02-29",
    status: "unknown",
    terms: "Primera\nSegunda",
    clientName: "Ana",
    items: [{ id: "speaker", qty: "2", price: "125", name: "Equipo de sonido", description: "Descripción en español" }],
  });

  assert.equal(state.language, "es");
  assert.equal(state.quoteDate, "2024-02-29");
  assert.equal(state.validUntil, "");
  assert.equal(state.eventDate, "2024-02-29");
  assert.equal(state.status, "draft");
  assert.deepEqual(state.terms, ["Primera", "Segunda"]);
  assert.equal(state.clientName, "Ana");
  assert.deepEqual(state.items[0], {
    id: "speaker",
    qty: 2,
    price: 125,
    name: "Equipo de sonido",
    description: "Descripción en español",
    group: "So",
    nameEdited: false,
    descriptionEdited: false,
  });
});

test("localizes unedited text while preserving client-edited copy", () => {
  const domain = makeDomain();
  assert.deepEqual(domain.templateText(data.templates[0], "en"), {
    name: "Medium wedding", eventType: "Wedding", intro: "Base proposal",
  });
  assert.equal(domain.templateItems(data.templates[0], "en")[0].name, "Sound system");
  const translated = domain.localizedItem({
    id: "speaker", name: "Equipo de sonido", description: "Descripción en español",
    qty: 1, price: 150, nameEdited: false, descriptionEdited: false,
  }, "en");
  const edited = domain.localizedItem({
    id: "speaker", name: "Custom name", description: "Custom description",
    qty: 1, price: 150, nameEdited: true, descriptionEdited: true,
  }, "en");

  assert.equal(translated.name, "Sound system");
  assert.equal(translated.description, "English description");
  assert.equal(edited.name, "Custom name");
  assert.equal(edited.description, "Custom description");
  assert.equal(edited.group, "So");
});

test("calculates subtotal, tax, rounded deposit and pending balance", () => {
  const domain = makeDomain();
  const items = [{ qty: 2, price: 100 }, { qty: 1, price: 80 }];

  assert.deepEqual(domain.calculateTotals(items, false), {
    base: 280, tax: 0, total: 280, deposit: 93, pending: 187,
  });
  assert.deepEqual(domain.calculateTotals(items, true), {
    base: 280, tax: 58.8, total: 338.8, deposit: 113, pending: 225.8,
  });
});

test("accepts nonnegative values only when the resulting totals remain finite", () => {
  const domain = makeDomain();

  assert.equal(domain.hasValidLineItems([]), true);
  assert.equal(domain.hasValidLineItems([{ qty: 0, price: 0 }, { qty: 1.5, price: 10.25 }]), true);
  assert.equal(domain.hasValidLineItems([{ qty: -1, price: 10 }]), false);
  assert.equal(domain.hasValidLineItems([{ qty: 1, price: -10 }]), false);
  assert.equal(domain.hasValidLineItems([{ qty: Infinity, price: 10 }]), false);
  assert.equal(domain.hasValidLineItems([{ qty: 1, price: NaN }]), false);
  assert.equal(domain.hasValidLineItems([{ qty: 1e200, price: 1e200 }]), false);
  assert.equal(domain.hasValidLineItems(null), false);
});

test("rejects incomplete, negative and nonfinite numeric input values", () => {
  assert.equal(areQuoteLineInputsValid([{ value: "", validity: { badInput: false } }]), true);
  assert.equal(areQuoteLineInputsValid([{ value: "", validity: { badInput: true } }]), false);
  assert.equal(readQuoteLineInput({ value: "", validity: { badInput: true } }), null);
  assert.equal(readQuoteLineInput({ value: "", validity: { badInput: false } }), 0);
  assert.equal(areQuoteLineInputsValid([{ value: "-10", validity: { badInput: false } }]), false);
  assert.equal(areQuoteLineInputsValid([{ value: "Infinity", validity: { badInput: false } }]), false);
  assert.equal(areQuoteLineInputsValid([{ value: "125.5", validity: { badInput: false } }]), true);
});

test("keeps the active language selected until incomplete line input is corrected", () => {
  assert.deepEqual(resolveQuoteLanguageSelection("ca", "es", true), {
    accepted: false,
    language: "ca",
  });
  assert.deepEqual(resolveQuoteLanguageSelection("ca", "es", false), {
    accepted: true,
    language: "es",
  });
});
