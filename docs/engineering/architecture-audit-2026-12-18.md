# Auditoría de arquitectura y código

Revisión de `costabrava-music-events/website` para el issue [#131](https://github.com/costabrava-music-events/website/issues/131).

- Base revisada: `dea923e73af0f1f85f0d608417bd842e65e4004d` (`main`, páginas FR/DE incluidas).
- Alcance: arquitectura del sitio estático, JavaScript compartido, herramienta de presupuestos, Firebase, scripts de sincronización y cobertura de verificación.
- Criterio: aplicar separación de responsabilidades y dependencias explícitas donde reduzcan riesgo; mantener HTML estático para las rutas públicas y evitar migraciones de framework sin beneficio demostrado.

## Mapa de arquitectura

- **Sitio público:** 222 páginas HTML localizadas en ES/CA/EN/FR/DE, CSS compilado y estilos propios. No hay servidor de aplicación ni generador de páginas en `package.json`; el HTML estático permite servir contenido y metadatos de cada ruta directamente.
- **JavaScript público:** las portadas cargan scripts clásicos en orden: `carousel-motion.js`, `contact-copy.js`, `main.js`, `forms.js` y `analytics.js`. `contact-copy.js` publica `CBME_CONTACT_COPY`; `main.js` comparte interacciones, traducciones y rutas de idioma; `forms.js` gestiona el envío a Formspree y eventos propios; `analytics.js` aplica consentimiento y consume esos eventos. Otras páginas cargan analítica sin el conjunto completo de interacciones.
- **Fuentes y sincronización:** `content/contact-form.json` alimenta el contenido de formularios con `scripts/sync_contact_content.py`. `scripts/sync_locale_routes.py` comprueba rutas, canonical, `hreflang`, selectores y sitemap para los cinco idiomas. Las páginas de servicios y artículos siguen siendo archivos estáticos por idioma.
- **Presupuestos:** `presupuestos/index.html` carga `data.js` y luego `app.js` como módulo. La app usa Firebase Auth/Firestore para el acceso privado, historial y catálogo; `firestore.rules` define permisos. Ya existen módulos separados para el catálogo de artistas y el panel plegable.
- **Verificación:** `.engstack/project.json` ejecuta pruebas de comportamiento y scripts de inventario; GitHub Actions instala dependencias y Chromium y ejecuta `npm test`. Las pruebas de reglas Firestore requieren un emulador y no están en el workflow actual.

## Hallazgos y decisiones

### P1 — Los importes negativos podían guardarse como presupuestos

**Evidencia en la base:** `presupuestos/app.js` convertía los campos numéricos con `Number()` y guardaba el payload en Firestore. Las filas declaraban `min="0"`, pero Guardar es `type="button"` (`presupuestos/index.html`), por lo que la validación nativa de envío no se ejecutaba. Se aceptaban cantidades/precios negativos; además, una entrada parcial en un campo numérico podía leerse como vacío y convertirse en cero, y dos operandos finitos podían producir un subtotal infinito.

**Impacto:** un importe accidentalmente negativo o imposible de calcular podía aparecer en la vista previa, copiarse, imprimirse o quedar persistido en el historial.

**Corrección:** se movió la lógica pura de creación, normalización, localización y cálculo a `presupuestos/quote-domain.mjs`, que recibe los datos como dependencia explícita. `app.js` revisa `validity.badInput` antes de convertir campos vacíos, conserva el último valor válido en el borrador local y restaura el selector de idioma vigente mientras haya una entrada parcial. Valida cantidades/precios y comprueba que subtotal, IVA, total, depósito y saldo sean finitos. Guardar, imprimir y copiar usan la misma comprobación; si falla, la vista previa queda oculta y no se ejecuta la escritura. El aviso se localiza en CA/ES/EN. Las reglas Firebase y el formato de presupuestos guardados no cambian.

### P2 — El editor mezclaba dominio, interfaz y Firebase

**Evidencia en la base:** `presupuestos/app.js` tenía 936 líneas y reunía estado y normalización de presupuestos, almacenamiento local, render HTML, eventos, autenticación y CRUD/versiones de Firestore.

**Impacto:** la lógica monetaria y de estado era difícil de probar sin iniciar el editor autenticado, y los cambios de presentación quedaban cerca de operaciones que contienen datos de clientes.

**Corrección realizada:** las funciones puras de estado, traducción de partidas, fechas y cálculo se aislaron en `quote-domain.mjs`, con pruebas directas sin DOM/Firebase. La interfaz y las operaciones autenticadas permanecen en `app.js`; no se separó el historial, el almacenamiento local ni la autenticación porque hoy no tienen una prueba de integración autenticada que permita demostrar equivalencia.

### P2 — Los scripts públicos dependen de globals y orden de carga

**Evidencia:** las portadas cargan `contact-copy.js` antes de `main.js`, y `forms.js` antes de `analytics.js`; existen dependencias globales y eventos DOM entre estos archivos. `assets/js/main.js` y `assets/js/analytics.js` abarcan varias responsabilidades.

**Impacto:** reorganizar o convertir scripts clásicos en módulos puede afectar numerosas páginas e idiomas.

**Decisión:** se mantuvo el orden y las interfaces actuales. Los cambios sobre consentimiento, envío y atribución se coordinan con los issues existentes #97 y #101. No se justifica una reescritura general del sitio estático a partir de este hallazgo.

### P2 — Las reglas Firestore no tienen una ejecución automática en CI

**Evidencia:** `presupuestos/artist-catalog.rules.test.mjs` requiere `FIRESTORE_EMULATOR_HOST`; el contrato local describe cómo usar el emulador, pero `.github/workflows/tests.yml` no lo inicia y el conjunto ordinario lo omite.

**Impacto:** CI comprueba lógica de catálogo y sintaxis, pero no demuestra por sí sola el comportamiento real de las reglas. Esta revisión no cambia permisos ni reglas.

**Seguimiento:** valorar una configuración de emulador aislada para CI en una tarea específica. No se añade Firebase CLI ni se modifica el alcance de autorización de este refactor.

## Verificación

- `node --test presupuestos/*.test.mjs`: 14 pruebas, 13 correctas y 1 omitida porque la prueba de reglas necesita `FIRESTORE_EMULATOR_HOST`.
- `npm ci`: instaló las dependencias ya declaradas en `package-lock.json`; no reportó vulnerabilidades.
- `npm test`: 39 pruebas, 38 correctas y 1 omitida. Incluye las pruebas E2E de Formspree y efectos estacionales con Playwright.
- `node --check` para `presupuestos/app.js`, `presupuestos/quote-domain.mjs`, `presupuestos/data.js` y `presupuestos/quote-domain.test.mjs`; JSON del contrato y `git diff --check`: correctos.
- `engstack verify --root <worktree> --execute`: **pass**, 15/15 checks, sin reparaciones. El digest inicial y final coinciden. Reporte local: `.engstack/run/verify-aa89e6199b704dfaa6fd595993325f70.json`.
- La verificación del editor con sesión autenticada, escrituras reales en Firestore y recepción real de Formspree no se ejecutaron.
