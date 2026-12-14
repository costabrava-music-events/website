# Publicación y fuentes de contenido

Revisión del árbol del repositorio en `ffcbadfad9c62e1b13747fd33f1a33c2357dd003` (14/12/2026).

## Publicación: evidencia disponible

El repositorio no permite confirmar qué proveedor publica el sitio ni qué revisión está desplegada:

- `.github/workflows/tests.yml` ejecuta pruebas en `pull_request` y en `push` a `main`; no contiene pasos de publicación.
- `firebase.json` configura Firestore y Authentication, pero no incluye `hosting`.
- `.firebaserc` identifica el proyecto Firebase, pero no demuestra que Firebase Hosting publique el sitio.
- No se encontró un workflow de GitHub Pages ni un archivo de configuración de otro proveedor.
- El README anterior describía cómo configurar GitHub Pages; era una guía, no evidencia de la configuración activa.

El código fuente vive en la raíz: `index.html`, `contact.html`, directorios `ca/`, `en/` y `es/`, y `assets/`. Esto describe la estructura del repositorio, no confirma el directorio que sirve el proveedor.

Para cerrar esta verificación, registrar desde el panel del proveedor:

1. proveedor y proyecto/sitio;
2. rama y directorio de publicación o comando de build;
3. identificador de despliegue y SHA desplegado;
4. fecha de consulta y URL del registro del proveedor.

No se atribuye aquí `main` ni `/` al despliegue porque el panel de publicación no estaba disponible durante esta revisión.

## Generadores y archivos fuente

- `package.json` contiene comandos de prueba, pero no de build, generación de páginas ni publicación.
- `assets/css/tailwind.css` está versionado y lo enlazan las páginas; `assets/css/tailwind.input.css` es el archivo de entrada visible. No hay dependencia de Tailwind ni compilador declarado en `package.json`.
- Las páginas de cada idioma son HTML estático independiente. La traducción interactiva de la portada está también en `assets/js/main.js`.
- Las páginas publican su propio `title`, descripción, canonical y hreflang. `sitemap.xml` mantiene el inventario de URLs y sus alternativas; no genera los metadatos de cada documento.
- Los cuatro formularios de `index.html`, `ca/index.html`, `en/index.html` y `contact.html` repiten el marcado y textos. `assets/js/main.js` contiene parte del vocabulario compartido que se usa al cambiar el idioma; el HTML de cada página sigue siendo el contenido inicial y la versión que funciona sin JavaScript.
- No se encontró un generador que sincronice estas copias. Por ahora, el HTML de cada URL es fuente de verdad para su contenido visible y metadatos; `sitemap.xml` lo es para el inventario de URLs; `assets/js/main.js` lo es para las cadenas de cambio de idioma. Al editar un formulario, hay que revisar los cuatro documentos; al editar una equivalencia de portada, revisar las tres portadas y el sitemap.

## `contact.html`

`contact.html` es una página estática de contacto en español con canonical propio y una entrada independiente en `sitemap.xml`. La portada española también contiene un formulario. Tras comprobar en Search Console que `contact.html` no tenía página de referencia detectada, se añadió un enlace HTML desde el pie de la portada (`index.html`). En el selector dinámico de idioma, el enlace se etiqueta como `Contacte (ES)` o `Contact (Spanish)` porque no hay una página de contacto equivalente en catalán o inglés. Las portadas `/ca/` y `/en/` mantienen sus formularios integrados. El enlace mejora la navegación y el descubrimiento; no garantiza que Google elija indexar la página.
