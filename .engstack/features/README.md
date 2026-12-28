# Feature map

## Quote request form

- Public routes: `/`, `/ca/`, `/en/`.
- The contact form posts to the existing Formspree endpoint. When Fetch is available, the page shows localized sending, success or error feedback; without Fetch, the native form submission remains available.
- GA4 records `generate_lead` only after a successful Formspree response, using values captured at submit time. Event parameters contain event type, guest-count bucket and presence flags, not contact details.
- Reproducible checks: `.engstack/project.json` (`node --test tests/contact-form.test.cjs` plus JavaScript syntax checks).
- Verification uses a local Formspree mock; it does not send an inquiry. Live receipt and deployed-page behavior remain unverified.

## Wedding DJ service page

- Public routes: `/es/dj-bodas-costa-brava.html`, `/ca/dj-bodas-costa-brava.html`, `/en/dj-bodas-costa-brava.html`, `/fr/dj-bodas-costa-brava.html`, `/de/dj-bodas-costa-brava.html`.
- The primary request-proposal CTA targets the matching home contact section and is tagged `wedding-service` for GA4 attribution.
- The contact-form test checks locale-specific CTA routing and attribution.

## Public website translations

- Homepages, all blog articles and hubs, service pages and local guides are available in Spanish, Catalan, English, French and German. French and German versions were added for the existing Spanish contact and feedback pages. `/presupuestos/` is excluded.
- Each translated page has a locale-specific canonical URL, reciprocal `hreflang` links, Open Graph locale metadata, a localized language selector and internal links within its locale. New French and German routes use the English page slug.
- The four issue #141 wedding articles are published and linked from all five blog indexes. Their 20 locale pages use `index,follow`, visible byline dates and `BlogPosting` dates; all canonical locale routes appear in `sitemap.xml` with the actual sitemap modification date.
- The analytics-consent notice and settings use the current page language, including French and German.
- Las portadas definen los enlaces de servicios, guías y blog en el HTML de su idioma. El script de traducción no los reescribe. Los identificadores de servicio se usan para medir clics cuando hay consentimiento.
- `node --test tests/service-links.e2e.test.cjs` comprueba las cinco portadas sin JavaScript, con el script actual y con una simulación del script anterior a francés y alemán. `node --test tests/analytics-consent.test.cjs` comprueba la medición de clics con HTML actual y almacenado.
- `python3 scripts/sync_locale_routes.py` verifies route inventory, metadata, selectors, localized links and sitemap coverage, and can add newly published canonical routes for all five locales. The quotes tool and feedback survey stay out of the public sitemap.

## Portadas públicas: carga móvil

- Portadas públicas: `/`, `/ca/`, `/en/`, `/fr/` y `/de/`. Los títulos incluyen `Costa Brava Music Events`; ES/CA/EN conservan ese texto cuando `main.js` aplica las traducciones.
- Las hojas externas de Google Fonts, Swiper y AOS se precargan sin bloquear el primer render y se activan al terminar la descarga; `<noscript>` conserva el enlace de estilos cuando JavaScript está desactivado.
- El logo de portada se sirve como WebP responsive de 400 px calidad 98 y 512 px lossless cuando el navegador lo admite, con el PNG original como alternativa. La imagen LCP mantiene dimensiones declaradas, carga eager y prioridad alta.
- Comprobación estática: `.engstack/project.json` valida la sintaxis de `scripts/measure-mobile-media.cjs`; la medición comparativa de cinco ejecuciones se documenta en `docs/seo/mobile-pagespeed-issue-142-2026-12-19.md`.
- Medición de laboratorio reproducible: `CBME_PERF_RUNS=5 CBME_GZIP_STATIC=1 CBME_ALLOW_EXTERNAL_STYLES=1 CBME_CHROME_EXECUTABLE=RUTA_CHROME node scripts/measure-mobile-media.cjs BASELINE_ROOT CANDIDATE_ROOT`. Usa viewport móvil 390×844, caché fría, latencia 150 ms y 200 KB/s; comprime recursos estáticos de texto como GitHub Pages, permite CSS y fuentes de los CDN y bloquea otros recursos externos.

## Presupuestos: plegar el panel de presupuestos guardados

- Internal route: `/presupuestos/`; the panel heading stays visible while its summary, search field and saved-quote list are folded.
- The control is keyboard operable and keeps `aria-expanded` synchronized with the panel. Folding changes only visibility and does not change the selected quote or form state.
- Reproducible check: `.engstack/project.json` runs `node --test presupuestos/saved-quotes-toggle.test.mjs` and checks `presupuestos/app.js` syntax.
- The local editor is protected by Google sign-in. The browser check reached that gate; no authenticated interaction was performed. The unit test checks toggle behavior without loading quote data.

## Presupuestos: dominio del presupuesto y cálculos

- `presupuestos/quote-domain.mjs` centraliza creación y normalización del estado, textos localizados de plantillas y partidas, y cálculos monetarios. Recibe el catálogo/configuración como datos y no depende del DOM ni de Firebase.
- Antes de guardar, imprimir o copiar el resumen, la interfaz exige entradas numéricas completas, cantidades y precios no negativos y resultados finitos. Si un importe no se puede calcular, no muestra la vista previa ni permite emitirla. El aviso se localiza en catalán, castellano e inglés.
- Reproducible check: `node --test presupuestos/quote-domain.test.mjs`; el contrato también comprueba la sintaxis de `presupuestos/app.js`.
- Las pruebas cubren fechas y estado inicial, normalización, preservación de texto editado, subtotal, IVA, redondeo de la paga y señal, entradas incompletas y desbordamiento de totales. No simulan Firebase ni una sesión autenticada.

## Presupuestos: catálogo privado de artistas

- El editor abre el historial plegado y permite consultarlo sin alterar el presupuesto en curso.
- El menú de artistas requiere una cuenta administradora verificada. Las fichas se importan desde el registro privado, quedan pendientes de revisión y solo se añaden al presupuesto tras aprobación y entrada de un precio para el evento.
- La versión 2 del archivo permite fichas sin correo y utiliza el nombre normalizado para identificarlas. Los nombres ambiguos se omiten cuando una ficha carece de correo. Las fichas sin correo admiten después un correo de contacto privado. El correo usado como identidad al importar permanece inmutable.
- La importación es explícita. Una actualización de datos privados vuelve a poner la ficha en revisión y conserva la descripción y el precio para cliente. Los permisos de publicación y las notas privadas no se incorporan al presupuesto.
- Verificación con `node --test presupuestos/artist-catalog.test.mjs`, `sh scripts/artist_network/verify.sh` y la prueba de historial anterior. Para comprobar las reglas con el emulador local, ejecutar `FIRESTORE_EMULATOR_HOST=127.0.0.1:PUERTO node --test presupuestos/artist-catalog.rules.test.mjs` contra el proyecto de prueba `demo-cbme` con `firestore.rules`.

## Presupuestos: directorio privado de clientes

- El directorio permite buscar y editar fichas, consultar presupuestos vinculados y exportar contactos con autorización de marketing documentada. Se mantiene plegado hasta abrirlo y exige acceso de administrador.
- Al guardar un presupuesto se busca la identidad por correo o teléfono y se crea la ficha si falta. Los conflictos requieren selección explícita. Los cambios conservan las versiones del presupuesto.
- La tarea local de Gmail procesa solicitudes de clientes y registra referencias a los mensajes. Los conflictos quedan para revisión. La importación histórica tiene una simulación sin escrituras. Véase [operación del directorio](../../docs/client-directory.md).
- Verificación automática con `node --test presupuestos/client-directory.test.mjs`, `node --check presupuestos/client-directory-ui.mjs` y `python3 -m unittest discover -s scripts/client_directory -p 'test_*.py'`.
- Para comprobar las reglas con el emulador local, ejecutar `FIRESTORE_EMULATOR_HOST=127.0.0.1:PUERTO node --test scripts/client_directory/client-directory.rules.test.mjs` contra el proyecto de prueba `demo-cbme` con `firestore.rules`.

## Carruseles y contenido de contacto

- Los carruseles de artistas, partners y actuaciones tienen flechas accesibles y avanzan en un bucle circular continuo; pulsar una flecha detiene el autoplay de ese carrusel. La galería de vídeos no avanza sola, muestra como máximo tres de sus cuatro vídeos y mantiene las flechas activas para navegar en bucle.
- Los vídeos se reproducen automáticamente, silenciados y en bucle sin mostrar controles nativos. Los desplegables de idioma muestran nombres sin banderas y mantienen la ruta equivalente; `python3 scripts/sync_locale_routes.py` comprueba su mapa en todas las páginas localizadas.
- `node --test assets/js/carousel-motion.test.cjs assets/js/language-selector.test.cjs` verifica flechas, autoplay, movimiento reducido, reproducción de vídeo y navegación del selector.
- `content/contact-form.json` es la fuente de campos y textos. `python3 scripts/sync_contact_content.py` verifica cada formulario público de contacto y el JavaScript generado en su idioma.

## URLs canónicas y atribución

- `python3 scripts/audit_canonical_links.py` revisa los enlaces HTML de las páginas del sitemap.
- `node --test tests/contact-form.test.cjs` comprueba la atribución entre páginas, los eventos de formulario y el envío simulado. La conciliación con GA4 y el proveedor requiere evidencia externa.

## Tríptico de eventos privados

- El generador presenta la experiencia de Costa Brava Music Events y utiliza una única lista de nueve referencias en ambas caras.
- `python3 scripts/print/verify_trifold_credentials.py` comprueba la lista y la ausencia de referencias retiradas.
- En macOS, ejecutar el generador Swift desde la raíz y revisar visualmente ambas caras. `CBME_TRIFOLD_OUTPUT_DIR` permite guardar las pruebas fuera del sitio. La verificación de texto no comprueba el acabado de impresión.

## Preferencias de analítica

- Las páginas públicas cargan GA4 únicamente tras aceptar la analítica. El aviso inicial ofrece aceptar, rechazar o configurar y guarda la elección en el navegador; no se muestra un control persistente en el pie de página.
- Si se rechaza la analítica, se detienen los eventos propios y se eliminan la atribución de sesión y las cookies de GA accesibles. El formulario de contacto sigue enviándose a Formspree.
- `node --test tests/analytics-consent.test.cjs` comprueba la carga y los estados iniciales. `node --test tests/contact-form.e2e.test.cjs` verifica la elección, la sincronización entre pestañas y el contacto con red simulada.
- La información completa del responsable y la configuración externa siguen pendientes de validación.

## Responsive homepage branding

- The language selector and Instagram controls share a 44 px height on all five homepages. The hero logo scales consistently for normal and seasonal assets.
- `node --test tests/header-sizing.e2e.test.cjs` checks mobile and desktop widths, language variants, keyboard focus and the seasonal logo in Chromium.
