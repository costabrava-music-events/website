const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { test } = require("node:test");
const vm = require("node:vm");
const motion = require("./carousel-motion.js");
const { initialEnabled, bindMotion } = require("./carousel-motion.js");

test("reduced motion overrides saved autoplay and a pause survives reload", () => {
  const values = new Map();
  const storage = { getItem: (key) => values.get(key), setItem: (key, value) => values.set(key, value) };
  const listeners = {};
  const attrs = {};
  const button = {
    setAttribute: (key, value) => { attrs[key] = value; },
    addEventListener: (key, fn) => { listeners[key] = fn; },
  };
  let playing = true;
  const swiper = { params: { autoplay: {} }, autoplay: {
    start: () => { playing = true; }, stop: () => { playing = false; },
  } };
  const media = { addEventListener: (key, fn) => { listeners[key] = fn; } };
  assert.equal(initialEnabled(true, storage, "artists"), false);
  assert.equal(initialEnabled(false, storage, "artists"), true);
  bindMotion({ swiper, button, media, storage, id: "artists", enabled: true });
  listeners.click();
  assert.equal(playing, false);
  assert.equal(attrs["aria-pressed"], "false");
  assert.equal(initialEnabled(false, storage, "artists"), false);
  assert.equal(initialEnabled(false, storage, "other"), true);
  listeners.click();
  assert.equal(playing, true);
  listeners.change({ matches: true });
  assert.equal(playing, false);
  assert.equal(initialEnabled(true, storage, "artists"), false);
});

test("homepages keep partner motion controls and autoplay muted videos in a stationary gallery", () => {
  for (const path of ["index.html", "ca/index.html", "en/index.html", "fr/index.html", "de/index.html"]) {
    const html = readFileSync(path, "utf8");
    assert.ok(html.indexOf("assets/js/carousel-motion.js") < html.indexOf("assets/js/main.js"));
    assert.equal((html.match(/data-swiper-toggle/g) || []).length, 2);
    assert.doesNotMatch(html, /data-swiper-toggle[^>]*aria-controls="moments-carousel"/);
    for (const video of html.matchAll(/<video\b([^>]*)>/g)) {
      assert.match(video[1], /\bcontrols\b/);
      assert.match(video[1], /\bautoplay\b/);
      assert.match(video[1], /\bmuted\b/);
      assert.match(video[1], /\bloop\b/);
      assert.match(video[1], /\bplaysinline\b/);
      assert.match(video[1], /preload="auto"/);
    }
  }
});

test("the video gallery does not enable carousel autoplay", () => {
  const source = readFileSync("assets/js/main.js", "utf8");
  const section = source.slice(source.indexOf("/**\n * Swipers"), source.indexOf("/**\n * AOS init"));
  const bindings = [];
  const carouselMotion = {
    ...motion,
    bindMotion: (configuration) => bindings.push(configuration),
  };
  const gallery = { id: "moments", parentElement: { querySelector: () => null } };
  let options;
  function Swiper(_element, configuration) {
    options = configuration;
    this.params = configuration;
    this.autoplay = { start() {}, stop() {} };
  }
  vm.runInNewContext(section, {
    Swiper,
    window: {
      CBMECarouselMotion: carouselMotion,
      localStorage: { getItem: () => null },
      matchMedia: () => ({ matches: false }),
    },
    document: {
      querySelector: (selector) => selector === ".js-gallery-swiper" ? gallery : null,
    },
  });
  assert.equal(options.autoplay.enabled, false);
  assert.equal(bindings.length, 0);
});

test("the homepage initializer uses the persisted preference", () => {
  const source = readFileSync("assets/js/main.js", "utf8");
  const section = source.slice(source.indexOf("/**\n * Swipers"), source.indexOf("/**\n * AOS init"));
  const attrs = {}, handlers = {}, values = new Map([["cbme-carousel-motion:artists", "off"]]);
  const button = { setAttribute: (key, value) => { attrs[key] = value; }, addEventListener: (key, fn) => { handlers[key] = fn; } };
  const element = { id: "artists", parentElement: { querySelector: () => button } };
  const storage = { getItem: (key) => values.get(key), setItem: (key, value) => values.set(key, value) };
  let options;
  function Swiper(_element, config) {
    options = config;
    this.params = config;
    this.autoplay = { start() {}, stop() {} };
  }
  vm.runInNewContext(section, { Swiper, window: { CBMECarouselMotion: motion, localStorage: storage,
    matchMedia: () => ({ matches: false }) }, document: { querySelector: (selector) =>
    selector === ".js-partners-swiper" ? element : null } });
  assert.equal(options.autoplay.enabled, false);
  assert.equal(attrs["aria-pressed"], "false");
  handlers.click();
  assert.equal(values.get("cbme-carousel-motion:artists"), "on");
});
