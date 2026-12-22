/* Costa Brava Music Events — analytics preferences */
(() => {
  if (window.location.hostname === "www.costabravamusicevents.com") {
    window.location.replace(`https://costabravamusicevents.com${window.location.pathname}${window.location.search}${window.location.hash}`);
    return;
  }

  const preferenceKey = "cbme_analytics_consent_v1";
  const gaId = "G-3LVTS738CB";
  let allowed = false;
  let analytics = null;

  function clearAnalyticsStorage() {
    try {
      window.sessionStorage.removeItem("cbme_utm_attribution");
      window.sessionStorage.removeItem("cbme_lead_context");
    } catch (_error) {}
    try {
      const cookies = document.cookie.split(";").map((part) => part.trim().split("=")[0]);
      for (const name of cookies.filter((key) => /^_ga(?:_|$)/.test(key))) {
        document.cookie = `${name}=; Max-Age=0; Path=/; SameSite=Lax`;
        document.cookie = `${name}=; Max-Age=0; Path=/; Domain=.${window.location.hostname}; SameSite=Lax`;
      }
    } catch (_error) {}
  }

  const setAllowed = (value) => {
    allowed = value;
    window[`ga-disable-${gaId}`] = !value;
    if (value) {
      if (!analytics) analytics = startAnalytics(() => allowed);
      else analytics.resume();
    } else if (analytics) {
      analytics.stop();
    }
  };

  function startAnalytics(isAllowed) {
    // Set your real GA4 Measurement ID, e.g. G-ABC123XYZ.
    const GA4_ID = gaId;
    const isConfigured = /^G-[A-Z0-9]+$/i.test(GA4_ID) && GA4_ID !== "G-XXXXXXXXXX";
    if (!isConfigured) return null;

    const script = document.createElement("script");
    script.async = true;
    script.src = `https://www.googletagmanager.com/gtag/js?id=${GA4_ID}`;
    document.head.appendChild(script);

    window.dataLayer = window.dataLayer || [];
    function gtag() {
      window.dataLayer.push(arguments);
    }
    window.gtag = gtag;

    const consent = (analyticsStorage) => ({
      analytics_storage: analyticsStorage,
      ad_storage: "denied",
      ad_user_data: "denied",
      ad_personalization: "denied",
    });
    gtag("consent", "default", consent("denied"));
    gtag("consent", "update", consent("granted"));
    gtag("js", new Date());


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
        const campaignValue = value[key].trim();
        // Discard free text and values containing long digit sequences.
        if (/^[a-z0-9._-]{1,100}$/i.test(campaignValue) && !/\d{7,}/.test(campaignValue) &&
            (campaignValue.match(/\d/g) || []).length < 7) {
          campaignParams[key] = campaignValue;
        }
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

    let sessionAttribution = captureAttribution();
    const safeReferrer = () => {
      try {
        if (!document.referrer) return "";
        const referrer = new URL(document.referrer);
        return referrer.origin === window.location.origin ? referrer.origin + referrer.pathname : referrer.origin;
      } catch (_error) { return ""; }
    };
    gtag("config", GA4_ID, {
      anonymize_ip: true,
      allow_google_signals: false,
      allow_ad_personalization_signals: false,
      page_location: window.location.origin + window.location.pathname,
      page_referrer: safeReferrer(),
      ...(sessionAttribution.utm_source && { campaign_source: sessionAttribution.utm_source }),
      ...(sessionAttribution.utm_medium && { campaign_medium: sessionAttribution.utm_medium }),
      ...(sessionAttribution.utm_campaign && { campaign_name: sessionAttribution.utm_campaign }),
      ...(sessionAttribution.utm_content && { campaign_content: sessionAttribution.utm_content }),
    });

    const pageContext = () => ({
      page_language: document.documentElement.lang || "unknown",
      page_path: window.location.pathname,
    });

    const track = (name, params = {}) => {
      if (!isAllowed() || typeof window.gtag !== "function") return;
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
      if (!isAllowed()) return;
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
      if (!isAllowed()) return;
      const link = event.target.closest("a[href]");
      if (!link) return;

      const href = link.getAttribute("href") || "";
      const ctaLocation = link.getAttribute("data-cta-location") || "";
      const service = link.getAttribute("data-service-link") || "";

      if (href.includes("wa.me/") || href.includes("api.whatsapp.com/")) {
        track("contact_whatsapp_click", {
          contact_method: "whatsapp",
          cta_location: ctaLocation || "contact",
        });
        return;
      }

      if (href.startsWith("tel:")) {
        track("contact_phone_click", {
          contact_method: "phone",
          cta_location: ctaLocation || "contact",
        });
        return;
      }

      if (href.startsWith("mailto:")) {
        track("contact_email_click", {
          contact_method: "email",
          cta_location: ctaLocation || "contact",
        });
        return;
      }

      if (href.includes("instagram.com/")) {
        track("instagram_click");
        return;
      }

      if (ctaLocation || href === "#contacto" || href.endsWith("/#contacto")) {
        track("contact_cta_click", {
          contact_method: "form",
          cta_location: ctaLocation || "unknown",
        });
        saveLeadContext(link, ctaLocation);
        return;
      }

      if (service) {
        track("service_link_click", {
          service,
          cta_location: ctaLocation || "service_content",
        });
      }
    });

    document.addEventListener("cbme:lead", (event) => {
      if (!isAllowed()) return;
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
      if (!isAllowed()) return;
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
      if (!isAllowed()) return;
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
    return {
      resume() {
        sessionAttribution = captureAttribution();
        if (typeof window.gtag === "function") window.gtag("consent", "update", consent("granted"));
      },
      stop() {
        sessionAttribution = {};
        clearAnalyticsStorage();
        try {
          if (typeof window.gtag === "function") window.gtag("consent", "update", consent("denied"));
        } catch (_error) {}
      },
    };
  }

  function initPreferences() {
    const texts = {
      es: {
        title: "Preferencias de analítica",
        description: "Si aceptas, usamos Google Analytics para medir visitas y consultas. El formulario funciona igualmente.",
        accept: "Aceptar analítica", reject: "Rechazar analítica", configure: "Configurar",
        option: "Permitir Google Analytics",
        save: "Guardar preferencias", cancel: "Cancelar",
      },
      ca: {
        title: "Preferències d’analítica",
        description: "Si ho acceptes, fem servir Google Analytics per mesurar visites i consultes. El formulari continua disponible.",
        accept: "Acceptar analítica", reject: "Rebutjar analítica", configure: "Configurar",
        option: "Permetre Google Analytics",
        save: "Desar preferències", cancel: "Cancel·lar",
      },
      en: {
        title: "Analytics preferences",
        description: "If you agree, we use Google Analytics to measure visits and inquiries. The contact form remains available.",
        accept: "Accept analytics", reject: "Reject analytics", configure: "Configure",
        option: "Allow Google Analytics",
        save: "Save preferences", cancel: "Cancel",
      },
      fr: {
        title: "Préférences d’analyse",
        description: "Si vous y consentez, nous utilisons Google Analytics pour mesurer les visites et les demandes. Le formulaire de contact reste disponible.",
        accept: "Accepter l’analyse", reject: "Refuser l’analyse", configure: "Paramétrer",
        option: "Autoriser Google Analytics",
        save: "Enregistrer mes préférences", cancel: "Annuler",
      },
      de: {
        title: "Analyse-Einstellungen",
        description: "Wenn Sie zustimmen, verwenden wir Google Analytics, um Besuche und Anfragen zu messen. Das Kontaktformular bleibt verfügbar.",
        accept: "Analyse erlauben", reject: "Analyse ablehnen", configure: "Einstellungen",
        option: "Google Analytics zulassen",
        save: "Einstellungen speichern", cancel: "Abbrechen",
      },
    };
    const routeLocale = (window.location.pathname || "")
      .split("/")
      .filter((segment) => Object.hasOwn(texts, segment))
      .pop();
    const pageLocale = routeLocale || document.documentElement.lang;
    const t = texts[pageLocale] || texts.es;
    const valid = (value) => value === "granted" || value === "denied";
    const read = () => {
      try { return window.localStorage.getItem(preferenceKey); } catch (_error) { return null; }
    };
    let choice = read();
    if (!valid(choice)) choice = null;
    setAllowed(choice === "granted");
    if (choice === "denied") clearAnalyticsStorage();

    // The preference UI is independent of the contact form and analytics script.
    if (!document.body) return;
    const style = document.createElement("style");
    style.textContent = `
      .cbme-consent { box-sizing:border-box; font: 16px/1.45 system-ui,sans-serif; color:#10243a; background:#fff; }
      .cbme-consent * { box-sizing:border-box; }
      .cbme-consent-banner { position:fixed; z-index:10000; inset:auto 12px 12px; max-width:750px; margin:auto; padding:20px; border:1px solid #aebaca; border-radius:14px; box-shadow:0 6px 30px #0004; }
      .cbme-consent h2 { font-size:1.2rem; margin:0 0 8px; color:#10243a; }
      .cbme-consent p { margin:0 0 14px; }
      .cbme-consent-actions { display:flex; flex-wrap:wrap; gap:8px; }
      .cbme-consent button { cursor:pointer; padding:10px 14px; border:1px solid #52677e; background:#fff; color:#10243a; border-radius:7px; font:inherit; font-weight:600; }
      .cbme-consent button:focus-visible { outline:3px solid #2376c5; outline-offset:2px; }
      .cbme-form-analytics-preferences { margin-top:6px; }
      .cbme-form-preferences-trigger { padding:0; border:0; background:transparent; color:inherit; cursor:pointer; font:inherit; font-weight:600; text-align:left; text-decoration:underline; text-underline-offset:0.15em; }
      .cbme-form-preferences-trigger:focus-visible { border-radius:2px; outline:2px solid currentColor; outline-offset:3px; }
      .cbme-consent-dialog { max-width:min(480px,calc(100% - 24px)); border:1px solid #aebaca; border-radius:14px; padding:22px; }
      .cbme-consent-dialog::backdrop { background:#0008; }
      .cbme-consent-dialog label { display:flex; align-items:center; gap:8px; margin:0 0 16px; }
      .cbme-consent[hidden], .cbme-consent [hidden] { display:none !important; }
    `;
    document.head.appendChild(style);

    const dialogId = "cbme-analytics-preferences-dialog";
    const banner = document.createElement("section");
    banner.className = "cbme-consent cbme-consent-banner";
    banner.setAttribute("aria-label", t.title);
    banner.innerHTML = `<h2>${t.title}</h2><p>${t.description}</p>
      <div class="cbme-consent-actions">
        <button type="button" data-choice="granted">${t.accept}</button>
        <button type="button" data-choice="denied">${t.reject}</button>
        <button type="button" data-configure>${t.configure}</button>
      </div>`;
    const dialog = document.createElement("dialog");
    dialog.id = dialogId;
    dialog.className = "cbme-consent cbme-consent-dialog";
    dialog.setAttribute("aria-labelledby", "cbme-consent-title");
    dialog.setAttribute("aria-describedby", "cbme-consent-dialog-description");
    dialog.innerHTML = `<h2 id="cbme-consent-title">${t.title}</h2><p id="cbme-consent-dialog-description">${t.description}</p>
      <label><input type="checkbox" data-analytics-option> ${t.option}</label>
      <div class="cbme-consent-actions"><button type="button" data-save>${t.save}</button>
      <button type="button" data-cancel>${t.cancel}</button></div>`;
    document.body.appendChild(banner);
    document.body.appendChild(dialog);

    const render = () => {
      banner.hidden = Boolean(choice);
    };
    const choose = (value, persist = true) => {
      choice = value;
      if (persist) {
        try { window.localStorage.setItem(preferenceKey, value); } catch (_error) {}
      }
      setAllowed(value === "granted");
      if (value === "denied") clearAnalyticsStorage();
      render();
    };
    let dialogOpener = null;
    const open = (event) => {
      dialogOpener = event?.currentTarget || document.activeElement;
      dialog.querySelector("[data-analytics-option]").checked = choice === "granted";
      dialog.showModal();
    };
    dialog.addEventListener("close", () => {
      const opener = dialogOpener;
      dialogOpener = null;
      opener?.focus?.();
    });
    document.querySelectorAll('[data-i18n="form_privacy"]').forEach((note) => {
      if (!note.parentNode) return;
      const wrapper = document.createElement("div");
      wrapper.className = "cbme-form-analytics-preferences";
      const trigger = document.createElement("button");
      trigger.type = "button";
      trigger.className = "cbme-form-preferences-trigger";
      trigger.setAttribute("aria-haspopup", "dialog");
      trigger.setAttribute("aria-controls", dialogId);
      trigger.textContent = window.CBME_CONTACT_COPY?.[pageLocale]?.form_analytics_preferences || t.configure;
      trigger.addEventListener("click", open);
      wrapper.appendChild(trigger);
      note.parentNode.insertBefore(wrapper, note.nextSibling);
    });
    banner.querySelectorAll("[data-choice]").forEach((button) => {
      button.addEventListener("click", () => choose(button.dataset.choice));
    });
    banner.querySelector("[data-configure]").addEventListener("click", open);
    dialog.querySelector("[data-save]").addEventListener("click", () => {
      choose(dialog.querySelector("[data-analytics-option]").checked ? "granted" : "denied");
      dialog.close();
    });
    dialog.querySelector("[data-cancel]").addEventListener("click", () => dialog.close());
    window.addEventListener("storage", (event) => {
      if (event.key !== preferenceKey && event.key !== null) return;
      const next = read();
      choice = valid(next) ? next : null;
      setAllowed(choice === "granted");
      if (choice !== "granted") clearAnalyticsStorage();
      render();
    });
    render();
  }

  initPreferences();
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
