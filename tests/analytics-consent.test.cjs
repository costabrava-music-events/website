const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const vm = require("node:vm");

const source = fs.readFileSync(path.join(__dirname, "../assets/js/analytics.js"), "utf8");

function runWithPreference(preference, search = "", referrer = "") {
  const calls = [];
  const window = {
    location: { hostname: "costabravamusicevents.com", origin: "https://costabravamusicevents.com", pathname: "/", search },
    localStorage: { getItem: () => preference },
    sessionStorage: {
      getItem: (key) => { calls.push(["read", key]); return null; },
      setItem: (key, value) => calls.push(["write", key, value]),
      removeItem: (key) => calls.push(["remove", key]),
    },
  };
  const document = {
    documentElement: { lang: "es" },
    cookie: "",
    referrer,
    head: { appendChild: (element) => calls.push(["script", element.src]) },
    createElement: () => ({}),
    addEventListener: (name, listener) => { if (name === "click") calls.push(["click-listener", listener]); },
  };
  vm.runInNewContext(source, { window, document, URL, URLSearchParams, Date });
  return { calls, window };
}

function renderConsent(language, preference = null) {
  const bodyChildren = [];
  const checkbox = { checked: false };
  const elements = [];
  let insertedPreferences;
  const handlersFor = (element) => {
    const handlers = {};
    element.addEventListener = (name, handler) => { handlers[name] = handler; };
    element.click = () => handlers.click?.({ currentTarget: element });
    element.focus = () => { element.focused = true; };
    element.handlers = handlers;
    return element;
  };
  const choiceControls = ["granted", "denied"].map((choice) => handlersFor({ dataset: { choice } }));
  const configure = handlersFor({ dataset: {} });
  const save = handlersFor({ dataset: {} });
  const cancel = handlersFor({ dataset: {} });
  const privacyNote = { parentNode: { insertBefore: (element) => { insertedPreferences = element; } }, nextSibling: null };
  const document = {
    documentElement: { lang: "es" },
    cookie: "",
    referrer: "",
    head: { appendChild() {} },
    addEventListener() {},
    body: { appendChild: (element) => bodyChildren.push(element) },
    createElement(tagName) {
      const element = handlersFor({
        tagName,
        attributes: {},
        hidden: false,
        setAttribute(name, value) { this.attributes[name] = value; },
        appendChild(child) { this.child = child; child.parentNode = this; },
        querySelector(selector) {
          if (selector === "[data-analytics-option]") return checkbox;
          if (selector === "[data-configure]") return configure;
          if (selector === "[data-save]") return save;
          if (selector === "[data-cancel]") return cancel;
          return null;
        },
        querySelectorAll(selector) { return selector === "[data-choice]" ? choiceControls : []; },
        showModal() { this.open = true; },
        close() { this.open = false; this.handlers.close?.(); },
      });
      elements.push(element);
      return element;
    },
    querySelectorAll(selector) { return selector === '[data-i18n="form_privacy"]' ? [privacyNote] : []; },
  };
  const window = {
    location: { hostname: "costabravamusicevents.com", origin: "https://costabravamusicevents.com", pathname: `/${language}/contact.html`, search: "" },
    localStorage: { getItem: () => preference },
    sessionStorage: { removeItem() {}, getItem() { return null; }, setItem() {} },
    addEventListener() {},
    CBME_CONTACT_COPY: {
      [language]: { form_analytics_preferences: `${language} preferences` },
    },
  };
  vm.runInNewContext(source, { window, document, URL, URLSearchParams, Date });
  return { bodyChildren, elements, insertedPreferences, checkbox, cancel };
}

test("does not load analytics or read attribution before consent", () => {
  for (const preference of [null, "denied", "invalid"]) {
    const { calls, window } = runWithPreference(preference);
    assert.equal(window["ga-disable-G-3LVTS738CB"], true);
    assert.equal(window.dataLayer, undefined);
    assert.equal(calls.some(([type]) => ["script", "read", "write"].includes(type)), false);
  }
});

test("loads analytics only after a stored grant with advertising denied", () => {
  const { calls, window } = runWithPreference("granted");
  assert.equal(window["ga-disable-G-3LVTS738CB"], false);
  assert.equal(calls.filter(([type]) => type === "script").length, 1);
  const commands = window.dataLayer.map((args) => Array.from(args));
  assert.equal(commands[0][0], "consent");
  assert.equal(commands[0][2].analytics_storage, "denied");
  assert.equal(commands[1][2].analytics_storage, "granted");
  assert.equal(commands[1][2].ad_storage, "denied");
  assert.equal(commands.find(([type]) => type === "config")[2].allow_google_signals, false);
});

test("keeps safe campaign attribution and rejects email and phone values", () => {
  const { calls, window } = runWithPreference("granted", "?utm_source=alice%40example.com&utm_medium=organic&utm_campaign=summer_2027&utm_content=34687962905");
  const config = window.dataLayer.map((args) => Array.from(args)).find(([type]) => type === "config")[2];
  assert.equal(config.campaign_medium, "organic");
  assert.equal(config.campaign_name, "summer_2027");
  assert.equal(config.campaign_source, undefined);
  assert.equal(config.campaign_content, undefined);
  const stored = JSON.parse(calls.find(([type]) => type === "write")[2]);
  assert.equal(stored.utm_source, undefined);
  assert.equal(stored.utm_content, undefined);
});

test("sanitizes referrers and omits link text and URLs from contact events", () => {
  const { calls, window } = runWithPreference("granted", "", "https://example.test/private?email=alice@example.test#section");
  const config = window.dataLayer.map((args) => Array.from(args)).find(([type]) => type === "config")[2];
  assert.equal(config.page_referrer, "https://example.test");
  const click = calls.find(([type]) => type === "click-listener")[1];
  for (const href of ["#contacto", "mailto:info@example.test", "tel:+34123456789", "https://instagram.com/example"]) {
    const link = { getAttribute: (name) => name === "href" ? href : "", textContent: "Private label" };
    click({ target: { closest: () => link } });
  }
  const events = window.dataLayer.map((args) => Array.from(args)).filter(([type]) => type === "event");
  assert.equal(events.length, 4);
  for (const [, , params] of events) {
    assert.equal(params.link_url, undefined);
    assert.equal(params.link_text, undefined);
  }
});

test("renders localized consent choices and a persistent form settings control", () => {
  const expected = {
    fr: [
      "Préférences d’analyse",
      "Si vous y consentez, nous utilisons Google Analytics pour mesurer les visites et les demandes. Le formulaire de contact reste disponible.",
      "Accepter l’analyse",
      "Refuser l’analyse",
      "Paramétrer",
      "Autoriser Google Analytics",
      "Enregistrer mes préférences",
      "Annuler",
    ],
    de: [
      "Analyse-Einstellungen",
      "Wenn Sie zustimmen, verwenden wir Google Analytics, um Besuche und Anfragen zu messen. Das Kontaktformular bleibt verfügbar.",
      "Analyse erlauben",
      "Analyse ablehnen",
      "Einstellungen",
      "Google Analytics zulassen",
      "Einstellungen speichern",
      "Abbrechen",
    ],
  };

  for (const [language, [title, description, accept, reject, configure, option, save, cancel]] of Object.entries(expected)) {
    const { bodyChildren } = renderConsent(language);
    const [banner, dialog] = bodyChildren;
    assert.equal(bodyChildren.length, 2);
    assert.equal(banner.attributes["aria-label"], title);
    assert.ok(banner.innerHTML.includes(title));
    for (const copy of [description, accept, reject, configure]) assert.ok(banner.innerHTML.includes(copy));
    for (const copy of [description, option, save, cancel]) assert.ok(dialog.innerHTML.includes(copy));

    const savedChoice = renderConsent(language, "denied");
    assert.equal(savedChoice.bodyChildren.length, 2);
    assert.equal(savedChoice.bodyChildren[0].hidden, true);
  }
});

test("opens the preferences dialog from the form and restores focus after closing", () => {
  const { insertedPreferences, bodyChildren, checkbox, cancel } = renderConsent("fr", "granted");
  const trigger = insertedPreferences.child;
  const dialog = bodyChildren[1];

  assert.equal(trigger.textContent, "fr preferences");
  assert.equal(trigger.type, "button");
  assert.equal(trigger.attributes["aria-haspopup"], "dialog");
  assert.equal(trigger.attributes["aria-controls"], "cbme-analytics-preferences-dialog");
  trigger.click();
  assert.equal(dialog.open, true);
  assert.equal(checkbox.checked, true);
  cancel.click();
  assert.equal(dialog.open, false);
  assert.equal(trigger.focused, true);
});
