const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { test } = require("node:test");
const vm = require("node:vm");

const homepages = ["index.html", "ca/index.html", "en/index.html", "fr/index.html", "de/index.html"];
const carouselSection = () => {
  const source = readFileSync("assets/js/main.js", "utf8");
  return source.slice(source.indexOf("/**\n * Artist and partner carousels"), source.indexOf("/**\n * AOS init"));
};

function initializeCarousels(reducedMotion = false) {
  const elements = new Map([
    [".js-gallery-swiper", { id: "moments" }],
    [".js-partners-swiper", { id: "artists" }],
    [".js-event-partners-swiper", { id: "event-partners" }],
  ]);
  const listeners = [];
  const media = {
    matches: reducedMotion,
    addEventListener: (_name, listener) => listeners.push(listener),
  };

  function Swiper(element, configuration) {
    element.configuration = configuration;
    element.startCount = 0;
    element.stopCount = 0;
    this.params = configuration;
    this.autoplay = {
      start: () => { element.startCount += 1; },
      stop: () => { element.stopCount += 1; },
    };
  }

  vm.runInNewContext(carouselSection(), {
    Swiper,
    window: { matchMedia: () => media },
    document: { querySelector: (selector) => elements.get(selector) || null },
  });

  return { elements, listeners };
}

test("all homepage locales remove motion buttons and keep autoplay video controls", () => {
  const motionButtonCopy = /data-swiper-toggle|cbme-swiper-toggle|Movimiento automático|Moviment automàtic|Automatic movement|Défilement automatique|Automatische Bewegung/;

  for (const path of homepages) {
    const html = readFileSync(path, "utf8");
    assert.doesNotMatch(html, motionButtonCopy, `${path} has no automatic-motion button`);
    assert.doesNotMatch(html, /carousel-motion\.js/);

    const videos = [...html.matchAll(/<video\b([^>]*)>/g)];
    assert.equal(videos.length, 4, `${path} keeps all four performance videos`);
    for (const [, attributes] of videos) {
      for (const attribute of ["autoplay", "muted", "loop", "playsinline", "controls"]) {
        assert.match(attributes, new RegExp(`\\b${attribute}\\b`), `${path} video keeps ${attribute}`);
      }
      assert.match(attributes, /preload="auto"/);
    }
  }

  assert.doesNotMatch(readFileSync("assets/js/main.js", "utf8"), /carousel_motion|CBMECarouselMotion|data-swiper-toggle/);
  assert.doesNotMatch(readFileSync("assets/css/styles.css", "utf8"), /cbme-swiper-toggle/);
});

test("artist and partner carousels autoplay while the performance gallery stays still", () => {
  const { elements, listeners } = initializeCarousels();
  assert.equal(elements.get(".js-gallery-swiper").configuration.autoplay.enabled, false);
  assert.equal(elements.get(".js-partners-swiper").configuration.autoplay.enabled, true);
  assert.equal(elements.get(".js-event-partners-swiper").configuration.autoplay.enabled, true);
  assert.equal(listeners.length, 2);
});

test("carousel autoplay follows changes to the system reduced-motion preference", () => {
  const { elements, listeners } = initializeCarousels(true);
  const artists = elements.get(".js-partners-swiper");
  const partners = elements.get(".js-event-partners-swiper");

  assert.equal(artists.configuration.autoplay.enabled, false);
  assert.equal(partners.configuration.autoplay.enabled, false);
  for (const listener of listeners) listener({ matches: false });
  assert.equal(artists.configuration.autoplay.enabled, true);
  assert.equal(partners.configuration.autoplay.enabled, true);
  assert.equal(artists.startCount, 1);
  assert.equal(partners.startCount, 1);

  for (const listener of listeners) listener({ matches: true });
  assert.equal(artists.configuration.autoplay.enabled, false);
  assert.equal(partners.configuration.autoplay.enabled, false);
  assert.equal(artists.stopCount, 1);
  assert.equal(partners.stopCount, 1);
});
