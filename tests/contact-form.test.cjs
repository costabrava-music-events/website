const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const vm = require("node:vm");

const root = path.resolve(__dirname, "..");
const analyticsSource = fs.readFileSync(path.join(root, "assets/js/analytics.js"), "utf8");

class FormDataMock {
  constructor(form) {
    this.values = { ...form.values };
  }

  get(name) {
    return this.values[name] || "";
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

  reset() {
    this.resetCalled = true;
  }
}

function initializeAnalytics(fetchImpl, language = "en") {
  const listeners = {};
  const window = {
    location: {
      hostname: "costabravamusicevents.com",
      pathname: `/${language}/`,
      search: "",
      href: `https://costabravamusicevents.com/${language}/`,
    },
    sessionStorage: {
      getItem: () => null,
      setItem() {},
    },
    fetch: fetchImpl,
    dataLayer: [],
  };
  const document = {
    documentElement: { lang: language },
    head: { appendChild() {} },
    createElement: () => ({}),
    addEventListener(name, listener) { listeners[name] = listener; },
  };

  vm.runInNewContext(analyticsSource, {
    window,
    document,
    HTMLFormElement: FormMock,
    FormData: FormDataMock,
    URL,
    URLSearchParams,
    Number,
    Boolean,
    String,
    Date,
  });

  return { listeners, form: new FormMock(), window };
}

function leadEvents(dataLayer) {
  return dataLayer
    .map((args) => Array.from(args))
    .filter(([type, name]) => type === "event" && name === "generate_lead");
}

const flushRequest = () => new Promise((resolve) => setImmediate(resolve));

test("counts a lead from the submitted values only after Formspree accepts it", async () => {
  let resolveResponse;
  let request;
  const { listeners, form, window } = initializeAnalytics((url, options) => {
    request = { url, options };
    return new Promise((resolve) => { resolveResponse = resolve; });
  });
  let prevented = false;

  listeners.submit({ target: form, preventDefault() { prevented = true; } });
  assert.equal(prevented, true);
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
  const { listeners, form, window } = initializeAnalytics(async () => ({ ok: false }));

  listeners.submit({ target: form, preventDefault() {} });
  await flushRequest();

  assert.equal(form.resetCalled, false);
  assert.equal(form.values.email, "private@example.test");
  assert.equal(form.status.textContent, "Please try again.");
  assert.equal(form.getAttribute("aria-busy"), null);
  assert.equal(form.button.disabled, false);
  assert.equal(leadEvents(window.dataLayer).length, 0);
});

test("keeps entered values and restores the form after a network failure", async () => {
  const { listeners, form, window } = initializeAnalytics(async () => {
    throw new Error("offline");
  });

  listeners.submit({ target: form, preventDefault() {} });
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
  const { listeners, form, window } = initializeAnalytics(() => {
    requests += 1;
    return new Promise((resolve) => { resolveResponse = resolve; });
  });
  let prevented = 0;
  const event = { target: form, preventDefault() { prevented += 1; } };

  listeners.submit(event);
  listeners.submit(event);
  assert.equal(prevented, 2);
  assert.equal(requests, 1);

  resolveResponse({ ok: true });
  await flushRequest();
  assert.equal(requests, 1);
  assert.equal(leadEvents(window.dataLayer).length, 1);
});

test("leaves native submission available when Fetch is unavailable", () => {
  const { listeners, form } = initializeAnalytics(undefined);
  let prevented = false;

  listeners.submit({ target: form, preventDefault() { prevented = true; } });

  assert.equal(prevented, false);
  assert.equal(form.getAttribute("aria-busy"), null);
  assert.equal(form.button.disabled, false);
});

test("keeps the proposal CTA on each language route and tags its source", () => {
  const routes = [
    ["es", "../#contacto"],
    ["ca", "./#contacto"],
    ["en", "./#contacto"],
  ];

  for (const [locale, href] of routes) {
    const file = locale === "es" ? "es/dj-bodas-costa-brava.html" : `${locale}/dj-bodas-costa-brava.html`;
    const html = fs.readFileSync(path.join(root, file), "utf8");
    assert.match(html, new RegExp(`<a href="${href.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}" data-cta-location="wedding-service"`));
  }
});

test("homepages expose an accessible status and disabled state in each language", () => {
  for (const [locale, file] of [["es", "index.html"], ["ca", "ca/index.html"], ["en", "en/index.html"]]) {
    const html = fs.readFileSync(path.join(root, file), "utf8");
    const form = html.match(/<form[\s\S]*?id="contact-form"[\s\S]*?<\/form>/)?.[0];
    assert.ok(form, `${file} has the quote request form`);
    assert.match(form, /<p data-form-status[^>]*role="status"[^>]*aria-live="polite"/);
    assert.match(form, /disabled:cursor-wait disabled:opacity-70/);
    assert.match(html, new RegExp(`<html lang="${locale}"`));
  }
});
