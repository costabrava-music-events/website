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
  const createButton = (label) => {
    const listeners = new Map();
    return {
      getAttribute: (name) => name === "aria-label" ? label : null,
      addEventListener: (name, listener) => listeners.set(name, listener),
      click: () => listeners.get("click")?.(),
    };
  };
  const createElement = (id) => {
    const previousButton = createButton(`Previous ${id}`);
    const nextButton = createButton(`Next ${id}`);
    const controls = {
      querySelector: (selector) => selector === "[data-carousel-prev]" ? previousButton
        : selector === "[data-carousel-next]" ? nextButton : null,
    };
    return {
      id,
      previousButton,
      nextButton,
      parentElement: { querySelector: (selector) => selector === ".cbme-carousel-controls" ? controls : null },
    };
  };
  const elements = new Map([
    [".js-gallery-swiper", createElement("moments")],
    [".js-partners-swiper", createElement("artists")],
    [".js-event-partners-swiper", createElement("event-partners")],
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

test("all homepage locales hide native video controls and add accessible carousel arrows", () => {
  const motionButtonCopy = /data-swiper-toggle|cbme-swiper-toggle|Movimiento automático|Moviment automàtic|Automatic movement|Défilement automatique|Automatische Bewegung/;

  for (const path of homepages) {
    const html = readFileSync(path, "utf8");
    assert.doesNotMatch(html, motionButtonCopy, `${path} has no automatic-motion button`);
    assert.doesNotMatch(html, /carousel-motion\.js/);
    assert.equal((html.match(/data-carousel-prev/g) || []).length, 3);
    assert.equal((html.match(/data-carousel-next/g) || []).length, 3);

    const videos = [...html.matchAll(/<video\b([^>]*)>/g)];
    assert.equal(videos.length, 4, `${path} keeps all four performance videos`);
    for (const [, attributes] of videos) {
      for (const attribute of ["autoplay", "muted", "loop", "playsinline"]) {
        assert.match(attributes, new RegExp(`\\b${attribute}\\b`), `${path} video keeps ${attribute}`);
      }
      assert.doesNotMatch(attributes, /\bcontrols\b/);
      assert.match(attributes, /preload="auto"/);
    }
  }

  assert.doesNotMatch(readFileSync("assets/js/main.js", "utf8"), /carousel_motion|CBMECarouselMotion|data-swiper-toggle/);
  assert.doesNotMatch(readFileSync("assets/css/styles.css", "utf8"), /cbme-swiper-toggle/);
});

test("all carousels loop while artists and partners autoplay and the video gallery stays still", () => {
  const { elements, listeners } = initializeCarousels();
  for (const [selector, element] of elements) {
    assert.equal(element.configuration.loop, true, `${selector} uses a continuous circular loop`);
    assert.notEqual(element.configuration.rewind, true, `${selector} does not reverse at the end`);
  }
  assert.equal(elements.get(".js-gallery-swiper").configuration.autoplay.enabled, false);
  assert.equal(elements.get(".js-partners-swiper").configuration.autoplay.enabled, true);
  assert.equal(elements.get(".js-event-partners-swiper").configuration.autoplay.enabled, true);
  assert.equal(listeners.length, 2);

  const artists = elements.get(".js-partners-swiper");
  assert.equal(artists.configuration.navigation.prevEl, artists.previousButton);
  assert.equal(artists.configuration.navigation.nextEl, artists.nextButton);
  assert.equal(artists.configuration.a11y.prevSlideMessage, "Previous artists");
  assert.equal(artists.configuration.a11y.nextSlideMessage, "Next artists");
  artists.previousButton.click();
  assert.equal(artists.configuration.autoplay.enabled, false);
  assert.equal(artists.stopCount, 1);
});

test("video gallery shows fewer slides than it contains at every configured breakpoint", () => {
  const { elements } = initializeCarousels();
  const gallery = elements.get(".js-gallery-swiper");
  const videoCount = 4;
  const visibleSlides = [
    gallery.configuration.slidesPerView,
    ...Object.values(gallery.configuration.breakpoints).map(({ slidesPerView }) => slidesPerView),
  ];

  assert.ok(
    visibleSlides.every((count) => count < videoCount),
    `gallery should keep at least one of its ${videoCount} videos outside the viewport for navigation`,
  );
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

  artists.nextButton.click();
  assert.equal(artists.configuration.autoplay.enabled, false);
  assert.equal(artists.stopCount, 1);

  for (const listener of listeners) listener({ matches: true });
  assert.equal(artists.configuration.autoplay.enabled, false);
  assert.equal(partners.configuration.autoplay.enabled, false);
  assert.equal(artists.stopCount, 2);
  assert.equal(partners.stopCount, 1);

  for (const listener of listeners) listener({ matches: false });
  assert.equal(artists.configuration.autoplay.enabled, false);
  assert.equal(partners.configuration.autoplay.enabled, true);
});
