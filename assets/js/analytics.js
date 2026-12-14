
/* Costa Brava Music Events — GA4 + conversion events */
(() => {
  if (window.location.hostname === "www.costabravamusicevents.com") {
    window.location.replace(`https://costabravamusicevents.com${window.location.pathname}${window.location.search}${window.location.hash}`);
    return;
  }

  // Set your real GA4 Measurement ID, e.g. G-ABC123XYZ.
  const GA4_ID = "G-3LVTS738CB";
  const isConfigured = /^G-[A-Z0-9]+$/i.test(GA4_ID) && GA4_ID !== "G-XXXXXXXXXX";
  if (!isConfigured) return;

  const script = document.createElement("script");
  script.async = true;
  script.src = `https://www.googletagmanager.com/gtag/js?id=${GA4_ID}`;
  document.head.appendChild(script);

  window.dataLayer = window.dataLayer || [];
  function gtag() {
    window.dataLayer.push(arguments);
  }
  window.gtag = gtag;

  gtag("js", new Date());
  gtag("config", GA4_ID, {
    anonymize_ip: true,
    allow_google_signals: true,
  });

  const ATTRIBUTION_STORAGE_KEY = "cbme_utm_attribution";
  const LEAD_CONTEXT_STORAGE_KEY = "cbme_lead_context";
  const LEAD_CONTEXT_MAX_AGE_MS = 60 * 60 * 1000;
  const CAMPAIGN_KEYS = [
    "utm_source",
    "utm_medium",
    "utm_campaign",
    "utm_content",
  ];

  const campaignParamsFromObject = (value) => {
    if (!value || typeof value !== "object" || Array.isArray(value)) return {};
    return CAMPAIGN_KEYS.reduce((campaignParams, key) => {
      if (typeof value[key] !== "string") return campaignParams;
      const campaignValue = value[key].trim().slice(0, 100);
      if (campaignValue) campaignParams[key] = campaignValue;
      return campaignParams;
    }, {});
  };

  const campaignParamsFromUrl = (search) => {
    const urlParams = new URLSearchParams(search);
    return campaignParamsFromObject(
      CAMPAIGN_KEYS.reduce((campaignParams, key) => {
        campaignParams[key] = urlParams.get(key) || "";
        return campaignParams;
      }, {}),
    );
  };

  const captureAttribution = () => {
    const currentAttribution = campaignParamsFromUrl(window.location.search);
    try {
      const storedAttribution = window.sessionStorage.getItem(ATTRIBUTION_STORAGE_KEY);
      if (storedAttribution !== null) {
        return campaignParamsFromObject(JSON.parse(storedAttribution));
      }
      window.sessionStorage.setItem(
        ATTRIBUTION_STORAGE_KEY,
        JSON.stringify(currentAttribution),
      );
    } catch (_error) {
      // Private browsing or disabled storage must not stop analytics events.
    }
    return currentAttribution;
  };

  const sessionAttribution = captureAttribution();

  const pageContext = () => ({
    page_language: document.documentElement.lang || "unknown",
    page_path: window.location.pathname,
  });

  const track = (name, params = {}) => {
    if (typeof window.gtag !== "function") return;
    window.gtag("event", name, {
      ...pageContext(),
      ...sessionAttribution,
      ...params,
    });
  };

  const guestBucket = (value) => {
    const count = Number(value);
    if (!Number.isFinite(count) || count <= 0) return "unknown";
    if (count <= 50) return "1_50";
    if (count <= 100) return "51_100";
    if (count <= 200) return "101_200";
    return "201_plus";
  };

  const leadParams = (form, data = new FormData(form)) => {
    const rawEventType = String(data.get("event_type") || "").trim();
    return {
      form_id: form.getAttribute("id") || "contact_form",
      form_action: form.getAttribute("action") || "",
      contact_method: "form",
      cta_location: form.getAttribute("data-cta-location") || "contact_form",
      event_type: !rawEventType || rawEventType === "not_indicated" ? "unknown" : rawEventType.slice(0, 60),
      guest_count_bucket: guestBucket(data.get("guest_count")),
      has_phone: Boolean(String(data.get("phone") || "").trim()),
      has_event_date: Boolean(String(data.get("event_date") || "").trim()),
      has_event_location: Boolean(String(data.get("event_location") || "").trim()),
    };
  };

  const saveLeadContext = (link, ctaLocation) => {
    try {
      const target = new URL(link.getAttribute("href") || "", window.location.href);
      if (target.hash !== "#contacto") return;
      window.sessionStorage.setItem(LEAD_CONTEXT_STORAGE_KEY, JSON.stringify({
        page_path: window.location.pathname,
        cta_location: ctaLocation || "unknown",
        captured_at: Date.now(),
      }));
    } catch (_error) {
      // Contact flow remains available when session storage is disabled.
    }
  };

  const leadContextParams = (consume = false) => {
    try {
      const value = window.sessionStorage.getItem(LEAD_CONTEXT_STORAGE_KEY);
      if (!value) return {};
      const context = JSON.parse(value);
      if (!context || typeof context !== "object") {
        if (consume) window.sessionStorage.removeItem(LEAD_CONTEXT_STORAGE_KEY);
        return {};
      }
      if (Date.now() - Number(context.captured_at) > LEAD_CONTEXT_MAX_AGE_MS) {
        if (consume) window.sessionStorage.removeItem(LEAD_CONTEXT_STORAGE_KEY);
        return {};
      }
      if (consume) window.sessionStorage.removeItem(LEAD_CONTEXT_STORAGE_KEY);
      return {
        lead_source_path: typeof context.page_path === "string" ? context.page_path.slice(0, 200) : "unknown",
        cta_location: typeof context.cta_location === "string" ? context.cta_location.slice(0, 60) : "unknown",
      };
    } catch (_error) {
      return {};
    }
  };

  const formEventParams = (form, event) => ({
    ...leadParams(form, event.detail?.formData),
    ...leadContextParams(false),
    form_page_path: window.location.pathname,
  });
  const startedForms = new WeakSet();

  document.addEventListener("click", (event) => {
    const link = event.target.closest("a[href]");
    if (!link) return;

    const href = link.getAttribute("href") || "";
    const label = (link.textContent || "").trim().slice(0, 120);
    const ctaLocation = link.getAttribute("data-cta-location") || "";
    const service = link.getAttribute("data-service-link") || "";

    if (href.includes("wa.me/") || href.includes("api.whatsapp.com/")) {
      track("contact_whatsapp_click", {
        link_url: href.split("?")[0],
        link_text: label,
        contact_method: "whatsapp",
        cta_location: ctaLocation || "contact",
      });
      return;
    }

    if (href.startsWith("tel:")) {
      track("contact_phone_click", {
        link_url: href,
        link_text: label,
        contact_method: "phone",
        cta_location: ctaLocation || "contact",
      });
      return;
    }

    if (href.startsWith("mailto:")) {
      track("contact_email_click", {
        link_url: href,
        link_text: label,
        contact_method: "email",
        cta_location: ctaLocation || "contact",
      });
      return;
    }

    if (href.includes("instagram.com/")) {
      track("instagram_click", { link_url: href, link_text: label });
      return;
    }

    if (ctaLocation || href === "#contacto" || href.endsWith("/#contacto")) {
      track("contact_cta_click", {
        link_url: href,
        link_text: label,
        contact_method: "form",
        cta_location: ctaLocation || "unknown",
      });
      saveLeadContext(link, ctaLocation);
      return;
    }

    if (service) {
      track("service_link_click", {
        service,
        link_url: href,
        link_text: label,
        cta_location: ctaLocation || "service_content",
      });
    }
  });

  document.addEventListener("cbme:lead", (event) => {
    const form = event.target;
    if (!(form instanceof HTMLFormElement)) return;
    try {
      track("generate_lead", {
        ...leadParams(form, event.detail?.formData),
        ...leadContextParams(true),
        form_page_path: window.location.pathname,
      });
    } catch (_error) {
      // Analytics failures must not interrupt a successfully sent form.
    }
  });

  document.addEventListener("focusin", (event) => {
    const form = event.target.closest?.('form[action^="https://formspree.io/f/"]');
    if (!(form instanceof HTMLFormElement) || startedForms.has(form)) return;
    startedForms.add(form);
    try {
      track("contact_form_start", formEventParams(form, event));
    } catch (_error) {
      // Analytics failures must not interfere with a form interaction.
    }
  });

  document.addEventListener("cbme:form-failure", (event) => {
    const form = event.target;
    if (!(form instanceof HTMLFormElement)) return;
    try {
      track("contact_form_failure", {
        ...formEventParams(form, event),
        failure_category: ["http_client_error", "http_server_error", "network"].includes(event.detail?.failureCategory)
          ? event.detail.failureCategory
          : "unknown",
      });
    } catch (_error) {
      // Analytics failures must not interfere with the contact form.
    }
  });
})();


/* Load date-gated festive decoration on public pages. */
(() => {
  try {
    const currentScript = document.currentScript;
    if (!currentScript || document.querySelector("script[data-cbme-seasonal-effects]")) return;

    const seasonalScript = document.createElement("script");
    seasonalScript.src = new URL("seasonal-effects.js", currentScript.src).href;
    seasonalScript.dataset.cbmeSeasonalEffects = "true";
    seasonalScript.async = true;
    document.head.append(seasonalScript);
  } catch (_error) {
    // The seasonal script is optional and must not affect core page behavior.
  }
})();
