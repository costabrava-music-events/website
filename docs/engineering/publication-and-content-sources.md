# Publicación y fuentes de contenido

Revisión de publicación y fuentes del sitio, 15/12/2026.

## Publicación

La API de GitHub Pages confirma el proveedor activo. El sitio se publica desde `main` y la raíz `/` en modo legacy. El dominio público es `https://costabravamusicevents.com/`.

El último build comprobado estaba en estado `built` para [302e9a9](https://github.com/costabrava-music-events/website/commit/302e9a9747a74e09a4e31f70069caab3bbe22daf), actualizado el 15/12/2026 a las 09:06 UTC. Para verificar una publicación posterior, consultar `gh api repos/costabrava-music-events/website/pages` y `gh api repos/costabrava-music-events/website/pages/builds/latest`.

El workflow `.github/workflows/tests.yml` ejecuta pruebas en pull requests y pushes a `main`. `firebase.json` configura Firestore y autenticación para presupuestos, sin Firebase Hosting.

## Generadores y archivos fuente

- `package.json` contiene pruebas, sin comandos de build o publicación. `assets/css/tailwind.css` está versionado y `assets/css/tailwind.input.css` es su entrada visible.
- `content/contact-form.json` define campos, opciones, rutas de formularios y textos ES/CA/EN. Ejecutar `python3 scripts/sync_contact_content.py --write` para actualizar las cadenas estáticas y el JavaScript de traducción. Sin `--write` se comprueba la sincronización y la estructura de los cuatro formularios.
- `sitemap.xml` mantiene las URLs y equivalencias de idioma. Los metadatos de cada página se mantienen en su HTML y se contrastan con `python3 docs/seo/verify_public_site.py`.
- El HTML generado del formulario funciona sin JavaScript. Al cambiar una equivalencia de portada, revisar las tres portadas y el sitemap.

## `contact.html`

`contact.html` es una página estática de contacto en español con canonical propio y una entrada independiente en `sitemap.xml`. La portada española también contiene un formulario. Tras comprobar en Search Console que `contact.html` no tenía página de referencia detectada, se añadió un enlace HTML desde el pie de la portada (`index.html`). En el selector dinámico de idioma, el enlace se etiqueta como `Contacte (ES)` o `Contact (Spanish)` porque no hay una página de contacto equivalente en catalán o inglés. Las portadas `/ca/` y `/en/` mantienen sus formularios integrados. El enlace mejora la navegación y el descubrimiento; no garantiza que Google elija indexar la página.
