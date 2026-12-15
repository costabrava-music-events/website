const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const vm = require("node:vm");

const root = path.resolve(__dirname, "..");
const analyticsSource = fs.readFileSync(path.join(root, "assets/js/analytics.js"), "utf8");
const formsSource = fs.readFileSync(path.join(root, "assets/js/forms.js"), "utf8");

class FormDataMock {
  constructor(form) {
    this.values = { ...form.values };
  }

  get(name) {
    return this.values[name] || "";
  }
}

class CustomEventMock {
  constructor(type, options = {}) {
    this.type = type;
    this.bubbles = Boolean(options.bubbles);
    this.detail = options.detail;
  }
}

class FormMock {
  constructor() {
    this.values = {
      name: "Private test name",
      email: "private@example.test",
      phone: "+34123456789",
      event_type: "wedding",
      guest_count: "72",
      event_date: "2027-06-12",
      event_location: "Girona",
      message: "Private test message",
    };
    this.attributes = {
      id: "contact-form",
      action: "https://formspree.io/f/xaqdrwdp",
      method: "POST",
      "data-cta-location": "contact_form",
    };
    this.dataset = {
      formSending: "Sending...",
      formSuccess: "Request received.",
      formError: "Please try again.",
    };
    this.status = { textContent: "" };
    this.button = { disabled: false };
    this.resetCalled = false;
  }

  getAttribute(name) {
    return this.attributes[name] || null;
  }

  setAttribute(name, value) {
    this.attributes[name] = value;
  }

  removeAttribute(name) {
    delete this.attributes[name];
  }

  querySelector(selector) {
    if (selector === "[data-form-status]") return this.status;
    if (selector === "button[type='submit'], input[type='submit']") return this.button;
    return null;
  }

  dispatchEvent(event) {
    for (const listener of listeners[event.type] || []) listener({ target: this, detail: event.detail });
    return true;
  }

  reset() {
    this.resetCalled = true;
  }
}

const listeners = {};

function initializeSite(fetchImpl, language = "en", storage = new Map()) {
  for (const name of Object.keys(listeners)) delete listeners[name];
  const window = {
    location: {
      origin: "https://costabravamusicevents.com",
      hostname: "costabravamusicevents.com",
      pathname: "/",
      search: "",
      href: "https://costabravamusicevents.com/",
    },
    localStorage: { getItem: () => "granted" },
    sessionStorage: {
      getItem: (key) => storage.get(key) ?? null,
      setItem: (key, value) => storage.set(key, value),
      removeItem: (key) => storage.delete(key),
    },
    fetch: fetchImpl,
    dataLayer: [],
  };
  const document = {
    documentElement: { lang: language },
    head: { appendChild() {} },
    createElement: () => ({}),
    addEventListener(name, listener) {
      if (!listeners[name]) listeners[name] = [];
      listeners[name].push(listener);
    },
  };
  const context = {
    window,
    document,
    HTMLFormElement: FormMock,
    FormData: FormDataMock,
    CustomEvent: CustomEventMock,
    URL,
    URLSearchParams,
    Number,
    Boolean,
    String,
    Date,
  };

  vm.runInNewContext(formsSource, context);
  vm.runInNewContext(analyticsSource, context);

  return { form: new FormMock(), window };
}

function submitForm(form) {
  let prevented = false;
  for (const listener of listeners.submit || []) {
    listener({
      target: form,
      preventDefault() { prevented = true; },
    });
  }
  return prevented;
}

function leadEvents(dataLayer) {
  return dataLayer
    .map((args) => Array.from(args))
    .filter(([type, name]) => type === "event" && name === "generate_lead");
}

const flushRequest = () => new Promise((resolve) => setImmediate(resolve));

function events(dataLayer, name) {
  return dataLayer.map((args) => Array.from(args))
    .filter(([type, event]) => type === "event" && event === name);
}

test("preserves CTA attribution across navigation and consumes it after success", async () => {
  const storage = new Map();
  const source = initializeSite(undefined, "es", storage);
  source.window.location.pathname = "/es/dj-bodas-costa-brava.html";
  source.window.location.href = "https://costabravamusicevents.com/es/dj-bodas-costa-brava.html";
  const link = { getAttribute: (name) => ({ href: "../#contacto", "data-cta-location": "wedding-service" })[name], textContent: "Pedir propuesta" };
  for (const listener of listeners.click || []) listener({ target: { closest: () => link } });

  const { form, window } = initializeSite(async () => ({ ok: true }), "es", storage);
  for (const listener of listeners.focusin || []) listener({ target: { closest: () => form } });
  for (const listener of listeners.focusin || []) listener({ target: { closest: () => form } });
  assert.equal(events(window.dataLayer, "contact_form_start").length, 1);
  assert.equal(events(window.dataLayer, "contact_form_start")[0][2].cta_location, "wedding-service");
  submitForm(form);
  await flushRequest();
  const leads = leadEvents(window.dataLayer);
  assert.equal(leads.length, 1);
  assert.equal(leads[0][2].lead_source_path, "/es/dj-bodas-costa-brava.html");
  assert.equal(leads[0][2].cta_location, "wedding-service");
  assert.equal(leads[0][2].form_page_path, "/");
  assert.equal(storage.has("cbme_lead_context"), false);
  assert.equal(Object.hasOwn(leads[0][2], "message"), false);
});

test("categorizes failures without recording a lead or losing attribution", async () => {
  const storage = new Map([["cbme_lead_context", JSON.stringify({
    page_path: "/es/dj-bodas-costa-brava.html", cta_location: "wedding-service", captured_at: Date.now(),
  })]]);
  const { form, window } = initializeSite(async () => ({ ok: false, status: 503 }), "es", storage);
  submitForm(form);
  await flushRequest();
  const failures = events(window.dataLayer, "contact_form_failure");
  assert.equal(failures.length, 1);
  assert.equal(failures[0][2].failure_category, "http_server_error");
  assert.equal(failures[0][2].cta_location, "wedding-service");
  assert.equal(leadEvents(window.dataLayer).length, 0);
  assert.equal(storage.has("cbme_lead_context"), true);
});

test("counts a lead from the submitted values only after Formspree accepts it", async () => {
  let resolveResponse;
  let request;
  const { form, window } = initializeSite((url, options) => {
    request = { url, options };
    return new Promise((resolve) => { resolveResponse = resolve; });
  });

  assert.equal(submitForm(form), true);
  assert.equal(request.url, "https://formspree.io/f/xaqdrwdp");
  assert.equal(request.options.body.values.email, "private@example.test");
  assert.equal(form.getAttribute("aria-busy"), "true");
  assert.equal(form.button.disabled, true);
  assert.equal(leadEvents(window.dataLayer).length, 0);

  form.values.event_type = "changed after submit";
  form.values.guest_count = "150";
  resolveResponse({ ok: true });
  await flushRequest();

  assert.equal(form.resetCalled, true);
  assert.equal(form.status.textContent, "Request received.");
  assert.equal(form.getAttribute("aria-busy"), null);
  assert.equal(form.button.disabled, false);

  const [, , params] = leadEvents(window.dataLayer)[0];
  assert.equal(params.event_type, "wedding");
  assert.equal(params.guest_count_bucket, "51_100");
  assert.equal(params.has_phone, true);
  for (const field of ["name", "email", "phone", "message", "event_location"]) {
    assert.equal(Object.hasOwn(params, field), false);
  }
});

test("keeps entered values and records no lead when Formspree rejects the request", async () => {
  const { form, window } = initializeSite(async () => ({ ok: false }));
  assert.equal(submitForm(form), true);
  await flushRequest();
  assert.equal(form.resetCalled, false);
  assert.equal(form.values.email, "private@example.test");
  assert.equal(form.status.textContent, "Please try again.");
  assert.equal(form.getAttribute("aria-busy"), null);
  assert.equal(form.button.disabled, false);
  assert.equal(leadEvents(window.dataLayer).length, 0);
});

test("keeps entered values and restores the form after a network failure", async () => {
  const { form, window } = initializeSite(async () => { throw new Error("offline"); });
  assert.equal(submitForm(form), true);
  await flushRequest();
  assert.equal(form.resetCalled, false);
  assert.equal(form.values.email, "private@example.test");
  assert.equal(form.status.textContent, "Please try again.");
  assert.equal(form.getAttribute("aria-busy"), null);
  assert.equal(form.button.disabled, false);
  assert.equal(leadEvents(window.dataLayer).length, 0);
});

test("ignores duplicate submits while one request is pending", async () => {
  let resolveResponse;
  let requests = 0;
  const { form, window } = initializeSite(() => {
    requests += 1;
    return new Promise((resolve) => { resolveResponse = resolve; });
  });
  assert.equal(submitForm(form), true);
  assert.equal(submitForm(form), true);
  assert.equal(requests, 1);
  resolveResponse({ ok: true });
  await flushRequest();
  assert.equal(requests, 1);
  assert.equal(leadEvents(window.dataLayer).length, 1);
});

test("does not turn a successful submission into an error when analytics throws", async () => {
  const { form, window } = initializeSite(async () => ({ ok: true }));
  window.gtag = () => { throw new Error("analytics unavailable"); };
  assert.equal(submitForm(form), true);
  await flushRequest();
  assert.equal(form.resetCalled, true);
  assert.equal(form.status.textContent, "Request received.");
});

test("leaves native submission available when Fetch is unavailable", () => {
  const { form } = initializeSite(undefined);
  assert.equal(submitForm(form), false);
  assert.equal(form.getAttribute("aria-busy"), null);
  assert.equal(form.button.disabled, false);
});

test("keeps the proposal CTA on each language route and tags its source", () => {
  const routes = [["es", "../#contacto"], ["ca", "./#contacto"], ["en", "./#contacto"]];
  for (const [locale, href] of routes) {
    const file = locale === "es" ? "es/dj-bodas-costa-brava.html" : locale + "/dj-bodas-costa-brava.html";
    const html = fs.readFileSync(path.join(root, file), "utf8");
    assert.ok(html.includes('<a href="' + href + '" data-cta-location="wedding-service"'));
  }
});

test("homepages expose an accessible status and disabled state in each language", () => {
  for (const [locale, file] of [["es", "index.html"], ["ca", "ca/index.html"], ["en", "en/index.html"]]) {
    const html = fs.readFileSync(path.join(root, file), "utf8");
    const form = html.match(/<form[\s\S]*?id="contact-form"[\s\S]*?<\/form>/)?.[0];
    assert.ok(form, file + " has the quote request form");
    assert.match(form, /<p data-form-status[^>]*role="status"[^>]*aria-live="polite"/);
    assert.match(form, /disabled:cursor-wait disabled:opacity-70/);
    assert.match(html, new RegExp('<html lang="' + locale + '"'));
  }
});
