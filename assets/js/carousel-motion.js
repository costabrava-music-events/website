/* Visitor-controlled carousel motion preferences. */
(() => {
  const keyFor = (id) => "cbme-carousel-motion:" + id;

  function initialEnabled(reducedMotion, storage, id) {
    if (reducedMotion) return false;
    try {
      return storage?.getItem(keyFor(id)) !== "off";
    } catch {
      return true;
    }
  }

  function bindMotion({ swiper, button, media, storage, id, enabled }) {
    const setEnabled = (next, persist = false) => {
      enabled = next;
      if (next) {
        swiper.params.autoplay.enabled = true;
        swiper.autoplay.start();
      } else {
        swiper.autoplay.stop();
      }
      button?.setAttribute("aria-pressed", String(next));
      if (persist) {
        try {
          storage?.setItem(keyFor(id), next ? "on" : "off");
        } catch {
          // Storage may be unavailable in private browsing.
        }
      }
    };
    button?.setAttribute("aria-pressed", String(enabled));
    button?.addEventListener("click", () => setEnabled(!enabled, true));
    media?.addEventListener?.("change", (event) => {
      if (event.matches) setEnabled(false);
    });
  }

  const api = { initialEnabled, bindMotion };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else globalThis.CBMECarouselMotion = api;
})();
