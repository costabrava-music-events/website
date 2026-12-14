(() => {
  const START_DATE = "2026-12-14";
  const END_DATE_EXCLUSIVE = "2027-01-07";
  const FLAKE_COUNT = 28;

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
        if (logo.closest(".cbme-holiday-logo") || !logo.parentNode) return;

        const wrapper = document.createElement("span");
        wrapper.className = "cbme-holiday-logo";
        if (logo.getBoundingClientRect().width <= 120) {
          wrapper.classList.add("cbme-holiday-logo--compact");
        }

        logo.parentNode.insertBefore(wrapper, logo);
        wrapper.appendChild(logo);

        const hat = document.createElement("span");
        hat.className = "cbme-santa-hat";
        hat.setAttribute("aria-hidden", "true");
        hat.innerHTML = '<span class="cbme-santa-hat__cap"></span><span class="cbme-santa-hat__brim"></span><span class="cbme-santa-hat__pom"></span>';
        wrapper.appendChild(hat);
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
        document.querySelectorAll(".cbme-holiday-logo").forEach((wrapper) => {
          const logo = wrapper.querySelector("img");
          if (logo && wrapper.parentNode) wrapper.parentNode.insertBefore(logo, wrapper);
          wrapper.remove();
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
