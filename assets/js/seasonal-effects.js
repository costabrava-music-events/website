
(() => {
  const START_DATE = "2026-12-14";
  const END_DATE_EXCLUSIVE = "2027-01-07";
  const FLAKE_COUNT = 28;
  const seasonalScript = document.currentScript || document.querySelector('script[src*="seasonal-effects.js"]');
  const HOLIDAY_LOGO_SRC = seasonalScript
    ? new URL("../img/cbme-christmas-logo.png", seasonalScript.src).href
    : "/assets/img/cbme-christmas-logo.png";

  const restorePictureSources = (logo) => {
    logo.closest("picture")?.querySelectorAll("source[data-cbme-original-srcset]").forEach((source) => {
      source.setAttribute("srcset", source.dataset.cbmeOriginalSrcset);
      if (source.dataset.cbmeOriginalTypePresent === "true") {
        source.setAttribute("type", source.dataset.cbmeOriginalType || "");
      } else {
        source.removeAttribute("type");
      }
      if (source.dataset.cbmeOriginalMediaPresent === "true") {
        source.setAttribute("media", source.dataset.cbmeOriginalMedia || "");
      } else {
        source.removeAttribute("media");
      }
      delete source.dataset.cbmeOriginalSrcset;
      delete source.dataset.cbmeOriginalTypePresent;
      delete source.dataset.cbmeOriginalType;
      delete source.dataset.cbmeOriginalMediaPresent;
      delete source.dataset.cbmeOriginalMedia;
    });
  };

  try {
    const today = new Intl.DateTimeFormat("en-CA", {
      timeZone: "Europe/Madrid",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(new Date());

    if (today < START_DATE || today >= END_DATE_EXCLUSIVE) return;

    const decorate = () => {
      const logoSelector = [
        'img[alt*="Costa Brava Music Events" i]',
        'img[src*="logo-hero-white-text-512"]',
        'img[src*="logo-transparente-512"]',
      ].join(",");

      document.querySelectorAll(logoSelector).forEach((logo) => {
        const originalSrc = logo.getAttribute("src");
        if (!originalSrc || logo.dataset.cbmeOriginalSrc) return;

        logo.dataset.cbmeOriginalSrc = originalSrc;
        logo.closest("picture")?.querySelectorAll("source[srcset]").forEach((source) => {
          source.dataset.cbmeOriginalSrcset = source.getAttribute("srcset") || "";
          source.dataset.cbmeOriginalTypePresent = String(source.hasAttribute("type"));
          source.dataset.cbmeOriginalMediaPresent = String(source.hasAttribute("media"));
          if (source.hasAttribute("type")) {
            source.dataset.cbmeOriginalType = source.getAttribute("type") || "";
          }
          if (source.hasAttribute("media")) {
            source.dataset.cbmeOriginalMedia = source.getAttribute("media") || "";
          }
          source.setAttribute("type", "image/png");
          source.setAttribute("srcset", HOLIDAY_LOGO_SRC);
        });
        logo.addEventListener("error", () => {
          restorePictureSources(logo);
          logo.setAttribute("src", originalSrc);
          delete logo.dataset.cbmeOriginalSrc;
        }, { once: true });
        logo.setAttribute("src", HOLIDAY_LOGO_SRC);
      });

      if (!document.querySelector(".cbme-snowfall")) {
        const snow = document.createElement("div");
        snow.className = "cbme-snowfall";
        snow.setAttribute("aria-hidden", "true");

        for (let index = 0; index < FLAKE_COUNT; index += 1) {
          const flake = document.createElement("span");
          flake.className = "cbme-snowfall__flake";
          flake.style.left = ((index * 37) % 100) + "%";
          flake.style.setProperty("--flake-size", (2 + (index % 3)) + "px");
          flake.style.setProperty("--flake-delay", "-" + (index % 14) + "s");
          flake.style.setProperty("--flake-duration", (10 + (index % 8)) + "s");
          flake.style.setProperty("--flake-drift", ((index % 2 ? 1 : -1) * (8 + (index % 16))) + "px");
          flake.style.setProperty("--flake-top", ((index * 31) % 100) + "vh");
          snow.appendChild(flake);
        }

        document.body.appendChild(snow);
      }

      const root = document.documentElement;
      root.classList.add("cbme-seasonal-active");

      const expiry = Date.parse("2027-01-07T00:00:00+01:00");
      window.setTimeout(() => {
        root.classList.remove("cbme-seasonal-active");
        document.querySelector(".cbme-snowfall")?.remove();
        document.querySelectorAll("img[data-cbme-original-src]").forEach(restorePictureSources);
        document.querySelectorAll("[data-cbme-original-src]").forEach((logo) => {
          logo.setAttribute("src", logo.dataset.cbmeOriginalSrc);
          delete logo.dataset.cbmeOriginalSrc;
        });
      }, Math.max(0, expiry - Date.now()));
    };

    if (document.readyState === "loading") {
      document.addEventListener("DOMContentLoaded", decorate, { once: true });
    } else {
      decorate();
    }
  } catch (_error) {
    // Seasonal decoration is optional and must never disrupt core site behavior.
  }
})();
