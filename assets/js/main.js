/* Costa Brava Music Events — static site JS (vanilla + Alpine) */

/**
 * Subtle hero parallax (respects reduced motion)
 */
(() => {
  const reduce = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (reduce) return;

  const hero = document.querySelector("[data-hero]");
  if (!hero) return;

  const onScroll = () => {
    const y = window.scrollY || 0;
    // Move background layers slightly for depth
    hero.style.setProperty("--parallax", `${Math.min(y * 0.12, 80)}px`);
  };

  onScroll();
  window.addEventListener("scroll", onScroll, { passive: true });
})();

/**
 * Internal quote tool easter egg.
 * Type "presu" on the public site.
 */
(() => {
  const code = "presu";
  let buffer = "";
  const isTyping = (target) =>
    target && ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName);

  window.addEventListener("keydown", (event) => {
    if (event.metaKey || event.ctrlKey || event.altKey || isTyping(event.target)) return;
    buffer = `${buffer}${event.key.toLowerCase()}`.slice(-code.length);
    if (buffer !== code) return;

    const localPrefix = /\/(ca|es|en)\//.test(window.location.pathname) ? "../" : "./";
    window.location.href =
      window.location.protocol === "http:" || window.location.protocol === "https:"
        ? `${window.location.origin}/presupuestos/`
        : `${localPrefix}presupuestos/index.html`;
  });
})();

/**
 * Swipers (autoplay respects reduced motion and can be toggled by the visitor).
 */
(() => {
  if (typeof Swiper === "undefined") return;

  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  const breakpoints = {
    640: { slidesPerView: 2.0, spaceBetween: 16 },
    1024: { slidesPerView: 3.0, spaceBetween: 18 },
    1280: { slidesPerView: 4.0, spaceBetween: 20 },
  };

  const initialize = (selector, options) => {
    const el = document.querySelector(selector);
    if (!el) return;

    const autoplayOptions = options.autoplay;
    const swiper = new Swiper(el, {
      ...options,
      keyboard: { enabled: true, onlyInViewport: true, pageUpDown: false },
      autoplay: {
        ...autoplayOptions,
        enabled: !reducedMotion.matches,
      },
    });
    const button = el.parentElement.querySelector("[data-swiper-toggle]");

    const setAutoplay = (enabled) => {
      if (enabled) {
        swiper.params.autoplay.enabled = true;
        swiper.autoplay.start();
      } else {
        swiper.autoplay.stop();
      }
      button?.setAttribute("aria-pressed", String(enabled));
    };

    button?.addEventListener("click", () => {
      setAutoplay(button.getAttribute("aria-pressed") !== "true");
    });

    reducedMotion.addEventListener?.("change", (event) => {
      if (event.matches) setAutoplay(false);
    });
    button?.setAttribute("aria-pressed", String(!reducedMotion.matches));
  };

  initialize(".js-gallery-swiper", {
    loop: true,
    speed: 1800,
    slidesPerView: 1.15,
    spaceBetween: 16,
    centeredSlides: false,
    autoplay: {
      delay: 1400,
      disableOnInteraction: false,
      pauseOnMouseEnter: true,
    },
    breakpoints,
  });

  initialize(".js-partners-swiper", {
    loop: true,
    speed: 1200,
    slidesPerView: 1.15,
    spaceBetween: 16,
    centeredSlides: false,
    autoplay: {
      delay: 3200,
      disableOnInteraction: false,
      pauseOnMouseEnter: true,
    },
    allowTouchMove: true,
    breakpoints,
  });

  initialize(".js-event-partners-swiper", {
    loop: false,
    rewind: true,
    speed: 1200,
    slidesPerView: 1.15,
    spaceBetween: 16,
    centeredSlides: false,
    autoplay: {
      delay: 3600,
      disableOnInteraction: false,
      pauseOnMouseEnter: true,
    },
    allowTouchMove: true,
    breakpoints,
  });
})();

/**
 * AOS init (scroll animations)
 */
(() => {
  if (typeof AOS === "undefined") return;
  AOS.init({
    duration: 650,
    easing: "ease-out-cubic",
    once: true,
    offset: 90,
    disable: () =>
      window.matchMedia &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches,
  });
})();

/**
 * Alpine app state
 * - Shared across pages to keep layout consistent.
 */
window.cbmeApp = function cbmeApp() {
  return {
    openMenu: false,
    lockBody(lock) {
      document.body.classList.toggle("cbme-lock", !!lock);
    },
  };
};

/**
 * Basic i18n (ES/CA/EN) for static text content.
 */
(() => {
  const selector = document.querySelector("#language-selector");
  const langButtons = Array.from(document.querySelectorAll("[data-lang]"));
  if (!selector || langButtons.length === 0) return;
  const canUseCanonicalUrls = () =>
    window.location.protocol === "http:" || window.location.protocol === "https:";
  const isStaticLocalePath = (path) =>
    path.endsWith("/ca/") || path.endsWith("/ca/index.html") || path.endsWith("/en/") || path.endsWith("/en/index.html");
  const goToCanonicalLocale = (locale, mode = "assign") => {
    if (!canUseCanonicalUrls()) return false;
    const localePath = { es: "/", ca: "/ca/", en: "/en/" }[locale];
    if (!localePath) return false;
    const current = new URL(window.location.href);
    const target = new URL(localePath, current.origin);
    current.searchParams.forEach((value, key) => {
      if (key !== "lang") target.searchParams.append(key, value);
    });
    target.hash = current.hash;
    if (target.href === current.href) return false;
    window.location[mode](target.href);
    return true;
  };
  const localPrefix = () => {
    const path = window.location.pathname || "";
    return isStaticLocalePath(path) ? "../" : "./";
  };
  const localHref = (path) => `${localPrefix()}${path}`;
  const guidesHub = {
    es: "es/guias-locales.html",
    ca: "ca/guies-locals.html",
    en: "en/local-guides.html",
  };
  const blogHub = {
    es: "es/blog.html",
    ca: "ca/blog.html",
    en: "en/blog.html",
  };
  const serviceLinks = {
    es: { dj: "es/dj-bodas-costa-brava.html", sound: "es/alquiler-sonido-eventos-girona.html", decor: "es/decoracion-eventos-costa-brava.html", privateEvents: "es/musica-eventos-privados-girona.html" },
    ca: { dj: "ca/dj-bodas-costa-brava.html", sound: "ca/alquiler-sonido-eventos-girona.html", decor: "ca/decoracion-eventos-costa-brava.html", privateEvents: "ca/musica-eventos-privados-girona.html" },
    en: { dj: "en/dj-bodas-costa-brava.html", sound: "en/alquiler-sonido-eventos-girona.html", decor: "en/decoracion-eventos-costa-brava.html", privateEvents: "en/musica-eventos-privados-girona.html" },
  };

  const translations = {
    es: {
      page_title: "DJ, música y sonido para eventos en Costa Brava | CBME",
      meta_description: "DJ, música en vivo, sonido e iluminación para bodas y eventos privados en Costa Brava y Girona. Producción técnica y musical a medida.",
      meta_og_title: "DJ, música y sonido para eventos en Costa Brava | CBME",
      meta_og_description: "DJ, música en vivo, sonido e iluminación para bodas y eventos privados en Costa Brava y Girona. Producción técnica y musical a medida.",
      skip_to_content: "Saltar al contenido",
      hero_title: "Tu boda o evento, recordado por su música.",
      hero_subtitle: "Un solo equipo lo coordina todo, de la primera reunión a la última canción.",
      hero_proof: "Más de 20 años de experiencia y más de 120 clientes.",
      hero_intro:
        'Para bodas y celebraciones en la Costa Brava, Girona y Cataluña, reunimos DJs, música en directo, sonido, iluminación y coordinación en un solo equipo. Diseñamos una propuesta a medida de tu espacio, tus invitados y la energía que quieres crear.',
      hero_offers_title: "Todo lo que necesitas para crear ese ambiente:",
      hero_bullet_1: "DJ y una selección musical pensada para tus invitados",
      hero_bullet_2: "Música en directo para el cóctel, la cena y los momentos clave",
      hero_bullet_3: "Sonido profesional, claro y proporcionado al espacio",
      hero_bullet_4: "Iluminación para dar carácter a cada zona y elevar la fiesta",
      hero_bullet_5: "Coordinación técnica para que el día avance sin imprevistos",
      hero_outro:
        "Desde la ceremonia hasta la última canción, cuidamos el ritmo del día para que tú solo tengas que disfrutarlo.",
      hero_signature: "Tú imaginas cómo quieres que se sienta. Nosotros lo hacemos realidad.",
      hero_cta_primary: "Pedir mi propuesta",
      hero_cta_whatsapp: "Hablar por WhatsApp",
      proposal_title: "¿Quieres que preparemos tu propuesta?",
      proposal_copy:
        "Cuéntanos la fecha, el espacio y el número de invitados. Te responderemos con una propuesta clara y ajustada a tu celebración.",
      proposal_cta: "Pedir propuesta",
      carousel_motion: "Movimiento automático",
      partners_title: "Artistas",
      partners_copy:
        "Colaboramos con DJs, bandas y propuestas en vivo para crear experiencias musicales a medida en cada evento.",
      event_partners_title: "Partners",
      event_partners_copy: "Espacios, marcas y proyectos con los que compartimos eventos, criterio y forma de trabajar.",
      partner_logo_pending: "Logo pendiente",
      partner_can_marc_name: "Can Marc",
      partner_can_marc_desc: "Espacio exclusivo en Begur para bodas, eventos y celebraciones, con jardines mediterráneos y vistas privilegiadas.",
      partner_la_cala_navega_name: "La Cala Navega",
      partner_la_cala_navega_desc: "Propuesta gastronómica de Palamós liderada por el chef Tomàs Brull, con producto del mar, cocina catalana y una mirada contemporánea.",
      partner_bcn_alturas_name: "BCN en las Alturas",
      partner_bcn_alturas_desc: "Market pionero en Barcelona que fusiona moda, gastronomía, arte, ocio y actuaciones musicales en Torre Bellesguard.",
      partner_flan_sin_nata_name: "Flan Sin Nata",
      partner_flan_sin_nata_desc: "Agencia de eventos corporativos que diseña experiencias personalizadas, creativas y sostenibles para marcas, convenciones y team building.",
      partner_bodalia_name: "Bodalia",
      partner_bodalia_desc: "Proveedor recomendado en Bodalia para parejas que preparan su boda y buscan música, sonido e iluminación.",
      partners_instagram_cta: "Ver Instagram",
      role_dj: "DJ",
      role_band: "Banda",
      role_dance: "Baile",
      role_artist: "Artista",
      style_dj_pro: "DJ profesional",
      style_oneday: "Música 80/90 con percusión y batería en directo",
      style_rumba: "Rumba Catalana",
      style_litus: "Versiones de Pop/Rock (U2, REM, Queen, Beatles y Oasis)",
      style_bailaoras: "Bailaoras de Flamenco",
      style_inma: "Boleros, chill y música mediterránea",
      style_flamenco_trad: "Flamenco tradicional",
      moments_title: "Momentos",
      moments_copy:
        "Así suenan y se viven nuestros eventos: música en vivo, ritmo en la pista y momentos que nadie olvida.",
      moment_1_title: "Boda",
      moment_1_desc: "El Jardí de Can Marc (Begur - Costa Brava)",
      moment_2_desc: "Actuación en directo de Bailaoras de Flamenco y trío flamenco tradicional",
      moment_3_desc: "Versiones electrónicas 80/90s con percusión y dj en directo",
      moment_4_desc: "Boleros, chill y música mediterránea",
      services_title: "Servicios",
      services_copy:
        "Diseñamos música personalizada para tu evento, adaptada a tu estilo y a tus invitados. Trabajamos todos los géneros musicales, con equipos de sonido ajustados al espacio e iluminación con ambiente de discoteca y decoración adaptada a los diferentes espacios.",
      service_card_1_title: "DJs y Grupos Musicales",
      service_card_1_desc:
        "Selección de DJs y grupos musicales adaptados a tu evento, con repertorio pensado para tu estilo y tus invitados.",
      service_card_2_title: "Sonido & iluminación",
      service_card_2_desc:
        "Sistema de sonido ajustado al recinto, cabina DJ y propuesta de iluminación decorativa y de fiesta.",
      service_card_3_title: "Decoración",
      service_card_3_desc:
        "Ofrecemos servicios de decoración para tu evento: flores, globos, fuego frío, confeti y más, adaptados a tu estilo.",
      private_events_cta: "Música, DJ, sonido e iluminación para eventos privados en Girona",
      contact_title: "Contacto / Reserva",
      contact_email: "Email",
      contact_phone: "Teléfono de contacto",
      contact_whatsapp: "Contactar por WhatsApp",
      form_title: "Envíanos un mensaje",
      form_note: "Respondemos normalmente en menos de 24 horas laborables.",
      form_name: "Nombre",
      form_email: "Email",
      form_phone: "Teléfono",
      form_location: "Ubicación del evento",
      form_date: "Fecha del evento",
      form_guests: "Número de invitados",
      form_event_type: "Tipo de evento",
      event_wedding: "Boda",
      event_private: "Evento privado",
      event_anniversary: "Aniversario",
      event_fiesta: "Fiesta mayor",
      event_select: "Selecciona un tipo de evento",
      event_corporate: "Evento corporativo",
      event_other: "Otro",
      form_message: "Mensaje",
      form_optional_details: "Añadir datos del evento (opcional; ayuda a ajustar el presupuesto)",
      form_submit: "Enviar",
      form_privacy: "Usaremos tus datos solo para responder a tu solicitud.",
      footer_local_guides: "Guías locales",
      footer_blog: "Blog",
      footer_contact_page: "Contacto",
      footer_brand: "Costa Brava Music Events",
      footer_tagline: "Música, sonido e iluminación que hacen vibrar tu evento",
      footer_rights:
        '© <span x-text="new Date().getFullYear()"></span> Costa Brava Music Events. Todos los derechos reservados.',
    },
    ca: {
      page_title: "DJ, música i so per a esdeveniments a Costa Brava | CBME",
      meta_description: "DJ, música en directe, so i il·luminació per a casaments i esdeveniments privats a Costa Brava i Girona.",
      meta_og_title: "DJ, música i so per a esdeveniments a Costa Brava | CBME",
      meta_og_description: "DJ, música en directe, so i il·luminació per a casaments i esdeveniments privats a Costa Brava i Girona.",
      skip_to_content: "Vés al contingut",
      hero_title: "El teu casament o esdeveniment, recordat per la música.",
      hero_subtitle: "Un sol equip ho coordina tot, de la primera reunió a l'última cançó.",
      hero_proof: "Més de 20 anys d'experiència i més de 120 clients.",
      hero_intro:
        "Per a casaments i celebracions a la Costa Brava, Girona i Catalunya, reunim DJs, música en directe, so, il·luminació i coordinació en un sol equip. Dissenyem una proposta a mida del teu espai, els teus convidats i l'energia que vols crear.",
      hero_offers_title: "Tot el que necessites per crear aquest ambient:",
      hero_bullet_1: "DJ i una selecció musical pensada per als teus convidats",
      hero_bullet_2: "Música en directe per al còctel, el sopar i els moments clau",
      hero_bullet_3: "So professional, clar i proporcionat a l'espai",
      hero_bullet_4: "Il·luminació per donar caràcter a cada zona i fer créixer la festa",
      hero_bullet_5: "Coordinació tècnica perquè el dia avanci sense imprevistos",
      hero_outro: "Des de la cerimònia fins a l'última cançó, cuidem el ritme del dia perquè tu només t'hagis de dedicar a gaudir-lo.",
      hero_signature: "Tu imagines com vols que se senti. Nosaltres ho fem realitat.",
      hero_cta_primary: "Demanar la meva proposta",
      hero_cta_whatsapp: "Parlar per WhatsApp",
      proposal_title: "Vols que preparem la teva proposta?",
      proposal_copy: "Explica'ns la data, l'espai i el nombre de convidats. Et respondrem amb una proposta clara i ajustada a la teva celebració.",
      proposal_cta: "Demanar proposta",
      carousel_motion: "Moviment automàtic",
      partners_title: "Artistes",
      partners_copy: "Col·laborem amb DJs, bandes i propostes en directe per crear experiències musicals a mida a cada esdeveniment.",
      event_partners_title: "Partners",
      event_partners_copy: "Espais, marques i projectes amb qui compartim esdeveniments, criteri i manera de treballar.",
      partner_logo_pending: "Logo pendent",
      partner_can_marc_name: "Can Marc",
      partner_can_marc_desc: "Espai exclusiu a Begur per a casaments, esdeveniments i celebracions, amb jardins mediterranis i vistes privilegiades.",
      partner_la_cala_navega_name: "La Cala Navega",
      partner_la_cala_navega_desc: "Proposta gastronòmica de Palamós liderada pel xef Tomàs Brull, amb producte del mar, cuina catalana i una mirada contemporània.",
      partner_bcn_alturas_name: "BCN en las Alturas",
      partner_bcn_alturas_desc: "Market pioner a Barcelona que fusiona moda, gastronomia, art, oci i actuacions musicals a Torre Bellesguard.",
      partner_flan_sin_nata_name: "Flan Sin Nata",
      partner_flan_sin_nata_desc: "Agència d’esdeveniments corporatius que dissenya experiències personalitzades, creatives i sostenibles per a marques, convencions i team building.",
      partner_bodalia_name: "Bodalia",
      partner_bodalia_desc: "Proveïdor recomanat a Bodalia per a parelles que preparen el seu casament i busquen música, so i il·luminació.",
      partners_instagram_cta: "Veure Instagram",
      role_dj: "DJ",
      role_band: "Banda",
      role_dance: "Ball",
      role_artist: "Artista",
      style_dj_pro: "DJ professional",
      style_oneday: "Música 80/90 amb percussió i bateria en directe",
      style_rumba: "Rumba catalana",
      style_litus: "Versions de Pop/Rock (U2, REM, Queen, Beatles i Oasis)",
      style_bailaoras: "Bailaoras de flamenc",
      style_inma: "Boleros, chill i música mediterrània",
      style_flamenco_trad: "Flamenc tradicional",
      moments_title: "Moments",
      moments_copy: "Així sonen i es viuen els nostres esdeveniments: música en viu, ritme a la pista i moments que ningú oblida.",
      moment_1_title: "Casament",
      moment_1_desc: "El Jardí de Can Marc (Begur - Costa Brava)",
      moment_2_desc: "Actuació en directe de bailaoras de flamenc i trio flamenc tradicional",
      moment_3_desc: "Versions electròniques 80/90 amb percussió i DJ en directe",
      moment_4_desc: "Boleros, chill i música mediterrània",
      services_title: "Serveis",
      services_copy:
        "Dissenyem música personalitzada per al teu esdeveniment, adaptada al teu estil i als teus convidats. Treballem tots els gèneres musicals, amb equips de so ajustats a l'espai i il·luminació amb ambient de discoteca i decoració adaptada als diferents espais.",
      service_card_1_title: "DJs i grups musicals",
      service_card_1_desc: "Selecció de DJs i grups musicals adaptats al teu esdeveniment, amb repertori pensat per al teu estil i els teus convidats.",
      service_card_2_title: "So & il·luminació",
      service_card_2_desc: "Sistema de so ajustat al recinte, cabina DJ i proposta d'il·luminació decorativa i de festa.",
      service_card_3_title: "Decoració",
      service_card_3_desc: "Oferim serveis de decoració per al teu esdeveniment: flors, globus, foc fred, confeti i més, adaptats al teu estil.",
      private_events_cta: "Música, DJ, so i il·luminació per a esdeveniments privats a Girona",
      contact_title: "Contacte / Reserva",
      contact_email: "Correu electrònic",
      contact_phone: "Telèfon de contacte",
      contact_whatsapp: "Contactar per WhatsApp",
      form_title: "Envia'ns un missatge",
      form_note: "Normalment responem en menys de 24 hores laborables.",
      form_name: "Nom",
      form_email: "Correu electrònic",
      form_phone: "Telèfon",
      form_location: "Ubicació de l'esdeveniment",
      form_date: "Data de l'esdeveniment",
      form_guests: "Nombre de convidats",
      form_event_type: "Tipus d'esdeveniment",
      event_wedding: "Casament",
      event_private: "Esdeveniment privat",
      event_anniversary: "Aniversari",
      event_fiesta: "Festa major",
      event_select: "Selecciona el tipus d'esdeveniment",
      event_corporate: "Esdeveniment corporatiu",
      event_other: "Altres",
      form_message: "Missatge",
      form_optional_details: "Afegir dades de l'esdeveniment (opcional; ajuda a ajustar el pressupost)",
      form_submit: "Enviar",
      form_privacy: "Farem servir les teves dades només per respondre la sol·licitud.",
      footer_local_guides: "Guies locals",
      footer_blog: "Blog",
      footer_contact_page: "Contacte (ES)",
      footer_brand: "Costa Brava Music Events",
      footer_tagline: "Música, so i il·luminació que fan vibrar el teu esdeveniment",
      footer_rights:
        '© <span x-text="new Date().getFullYear()"></span> Costa Brava Music Events. Tots els drets reservats.',
    },
    en: {
      page_title: "DJ, live music and sound for Costa Brava events | CBME",
      meta_description: "DJ, live music, sound and lighting for weddings and private events in Costa Brava and Girona. Tailored technical production.",
      meta_og_title: "DJ, live music and sound for Costa Brava events | CBME",
      meta_og_description: "DJ, live music, sound and lighting for weddings and private events in Costa Brava and Girona. Tailored technical production.",
      skip_to_content: "Skip to content",
      hero_title: "Your destination wedding, remembered for the music.",
      hero_subtitle: "One local team coordinates it all, from the first briefing to the final song.",
      hero_proof: "Over 20 years of experience and more than 120 clients.",
      hero_intro:
        'For couples planning from abroad, we bring together DJs, live music, sound, lighting and on-the-day coordination for destination weddings and private events across the Costa Brava and Catalonia. One local team, one clear point of contact, and a celebration that feels like yours.',
      hero_offers_title: "Everything you need to shape the atmosphere:",
      hero_bullet_1: "Professional DJs and a music plan built around your guests",
      hero_bullet_2: "Live music for the ceremony, cocktail hour, dinner or key moments",
      hero_bullet_3: "Clear, well-sized sound for your venue",
      hero_bullet_4: "Lighting that gives every space its own atmosphere",
      hero_bullet_5: "Technical coordination so the day runs smoothly",
      hero_outro:
        "From the ceremony to the final song, we look after the flow of the day so you can enjoy it.",
      hero_signature: "You set the feeling. We bring it to life.",
      hero_cta_primary: "Request my proposal",
      hero_cta_whatsapp: "Talk to us on WhatsApp",
      proposal_title: "Planning a destination wedding or event?",
      proposal_copy: "Tell us your date, venue and guest count. We will come back with a clear proposal tailored to your celebration.",
      proposal_cta: "Request a proposal",
      carousel_motion: "Automatic movement",
      partners_title: "Artists",
      partners_copy: "We collaborate with DJs, bands and live acts to create tailor-made music experiences for every event.",
      event_partners_title: "Partners",
      event_partners_copy: "Venues, brands and projects that share our events, standards and way of working.",
      partner_logo_pending: "Logo pending",
      partner_can_marc_name: "Can Marc",
      partner_can_marc_desc: "Exclusive venue in Begur for weddings, events and celebrations, with Mediterranean gardens and privileged views.",
      partner_la_cala_navega_name: "La Cala Navega",
      partner_la_cala_navega_desc: "A Palamós culinary project led by chef Tomàs Brull, combining seafood, Catalan cooking and a contemporary approach.",
      partner_bcn_alturas_name: "BCN en las Alturas",
      partner_bcn_alturas_desc: "Pioneering Barcelona market blending fashion, gastronomy, art, leisure and live music at Torre Bellesguard.",
      partner_flan_sin_nata_name: "Flan Sin Nata",
      partner_flan_sin_nata_desc: "Corporate events agency creating personalised, creative and sustainable experiences for brands, conventions and team building.",
      partner_bodalia_name: "Bodalia",
      partner_bodalia_desc: "Recommended supplier on Bodalia for couples planning their wedding and looking for music, sound and lighting.",
      partners_instagram_cta: "View Instagram",
      role_dj: "DJ",
      role_band: "Band",
      role_dance: "Dance",
      role_artist: "Artist",
      style_dj_pro: "Professional DJ",
      style_oneday: "80/90s music with live percussion and drums",
      style_rumba: "Catalan rumba",
      style_litus: "Pop/Rock covers (U2, REM, Queen, Beatles and Oasis)",
      style_bailaoras: "Flamenco dancers",
      style_inma: "Boleros, chill and Mediterranean music",
      style_flamenco_trad: "Traditional flamenco",
      moments_title: "Moments",
      moments_copy: "This is how our events sound and feel: live music, rhythm on the dance floor and moments no one forgets.",
      moment_1_title: "Wedding",
      moment_1_desc: "El Jardí de Can Marc (Begur - Costa Brava)",
      moment_2_desc: "Live performance with flamenco dancers and a traditional flamenco trio",
      moment_3_desc: "Electronic 80/90s versions with live percussion and DJ",
      moment_4_desc: "Boleros, chill and Mediterranean music",
      services_title: "Services",
      services_copy:
        "We design custom music for your event, adapted to your style and guests. We work across all musical genres, with sound systems tuned to the venue and lighting with nightclub ambiance plus decoration adapted to each space.",
      service_card_1_title: "DJs and Music Groups",
      service_card_1_desc:
        "Selection of DJs and music groups tailored to your event, with a repertoire designed for your style and guests.",
      service_card_2_title: "Sound & lighting",
      service_card_2_desc:
        "Sound system tailored to the venue, DJ booth and decorative plus party lighting proposal.",
      service_card_3_title: "Decoration",
      service_card_3_desc:
        "We offer decoration services for your event: flowers, balloons, cold sparks, confetti and more, adapted to your style.",
      private_events_cta: "Music, DJ, sound and lighting for private events in Girona",
      contact_title: "Contact / Booking",
      contact_email: "Email",
      contact_phone: "Contact phone",
      contact_whatsapp: "Contact via WhatsApp",
      form_title: "Send us a message",
      form_note: "We usually reply within one business day.",
      form_name: "Name",
      form_email: "Email",
      form_phone: "Phone",
      form_location: "Event location",
      form_date: "Event date",
      form_guests: "Number of guests",
      form_event_type: "Event type",
      event_wedding: "Wedding",
      event_private: "Private event",
      event_anniversary: "Anniversary",
      event_fiesta: "Local festival",
      event_select: "Select an event type",
      event_corporate: "Corporate event",
      event_other: "Other",
      form_message: "Message",
      form_optional_details: "Add event details (optional; helps tailor your proposal)",
      form_submit: "Send",
      form_privacy: "We will only use your details to respond to your request.",
      footer_local_guides: "Local guides",
      footer_blog: "Blog",
      footer_contact_page: "Contact (Spanish)",
      footer_brand: "Costa Brava Music Events",
      footer_tagline: "Music, sound and lighting that make your event come alive",
      footer_rights:
        '© <span x-text="new Date().getFullYear()"></span> Costa Brava Music Events. All rights reserved.',
    },
  };

  const applyLanguage = (lang) => {
    const locale = translations[lang] ? lang : "es";
    const dict = translations[locale];

    document.documentElement.lang = locale;
    langButtons.forEach((button) => {
      const isActive = button.getAttribute("data-lang") === locale;
      button.classList.toggle("is-active", isActive);
      if (isActive) button.setAttribute("aria-current", "page");
      else button.removeAttribute("aria-current");
    });

    document.title = dict.page_title;
    const titleNode = document.querySelector("#page-title");
    if (titleNode) titleNode.textContent = dict.page_title;

    const metaDescription = document.querySelector("#meta-description");
    if (metaDescription) metaDescription.setAttribute("content", dict.meta_description);

    const metaOgTitle = document.querySelector("#meta-og-title");
    if (metaOgTitle) metaOgTitle.setAttribute("content", dict.meta_og_title);

    const metaOgDescription = document.querySelector("#meta-og-description");
    if (metaOgDescription) metaOgDescription.setAttribute("content", dict.meta_og_description);

    const metaTwitterTitle = document.querySelector("#meta-twitter-title");
    if (metaTwitterTitle) metaTwitterTitle.setAttribute("content", dict.meta_og_title);

    const metaTwitterDescription = document.querySelector("#meta-twitter-description");
    if (metaTwitterDescription) metaTwitterDescription.setAttribute("content", dict.meta_og_description);

    const metaOgLocale = document.querySelector("#meta-og-locale");
    if (metaOgLocale) {
      metaOgLocale.setAttribute("content", { es: "es_ES", ca: "ca_ES", en: "en_GB" }[locale]);
    }

    document.querySelectorAll("[data-i18n]").forEach((node) => {
      const key = node.getAttribute("data-i18n");
      if (!key || !dict[key]) return;
      node.textContent = dict[key];
    });

    document.querySelectorAll("[data-i18n-html]").forEach((node) => {
      const key = node.getAttribute("data-i18n-html");
      if (!key || !dict[key]) return;
      node.innerHTML = dict[key];
    });

    const guidesLink = document.querySelector("#local-guides-link");
    if (guidesLink) guidesLink.setAttribute("href", localHref(guidesHub[locale]));
    const blogLink = document.querySelector("#blog-link");
    if (blogLink) blogLink.setAttribute("href", localHref(blogHub[locale]));
    document.querySelectorAll("[data-service-link]").forEach((node) => {
      const key = node.getAttribute("data-service-link");
      const href = serviceLinks[locale] && serviceLinks[locale][key];
      if (href) node.setAttribute("href", localHref(href));
    });

  };

  const getInitialLanguage = () => {
    try {
      const urlLang = new URLSearchParams(window.location.search).get("lang");
      if (urlLang && translations[urlLang]) {
        goToCanonicalLocale(urlLang, "replace");
        return urlLang;
      }
    } catch (_error) {
      // ignore URLSearchParams errors
    }
    try {
      const path = window.location.pathname;
      if (path.endsWith("/ca/") || path.endsWith("/ca/index.html")) return "ca";
      if (path.endsWith("/en/") || path.endsWith("/en/index.html")) return "en";
    } catch (_error) {
      // ignore path errors
    }
    return "es";
  };

  langButtons.forEach((link) => {
    link.addEventListener("click", (event) => {
      if (!window.location.search && !window.location.hash) return;
      const locale = link.getAttribute("data-lang");
      if (goToCanonicalLocale(translations[locale] ? locale : "es")) event.preventDefault();
    });
  });

  applyLanguage(getInitialLanguage());
})();

/**
 * Optional Instagram links for artist/partner cards.
 * Show the CTA only when a URL is present in `data-instagram-url`.
 */
(() => {
  document.querySelectorAll("[data-instagram-link]").forEach((link) => {
    const href = (link.getAttribute("data-instagram-url") || "").trim();
    if (!href) return;

    link.setAttribute("href", href);
    link.classList.remove("hidden");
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
