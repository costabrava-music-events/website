# Verificación de URL canónicas y formulario

Revisión del 15/12/2026 sobre la publicación `f3f735be9e0c81e50a0b0ab146497221571ba823`. GitHub Pages informó `built` a las 09:42 UTC.

## URLs y redirecciones · #26

- Las variantes HTTP y HTTPS con `www`, y HTTP sin `www`, respondieron 301 hacia `https://costabravamusicevents.com/` al comprobar las cabeceras públicas.
- `/?lang=ca`, `/?lang=en` y `/?lang=es` responden 200 desde Pages. En Chromium, el JavaScript redirigió respectivamente a `/ca/`, `/en/` y `/`, conservando `utm_source` y el fragmento y eliminando `lang`. Las tres páginas declararon su canonical propia.
- Se corrigieron los tres enlaces de `contact.html` que apuntaban a `./index.html`. `python3 scripts/audit_canonical_links.py` comprueba enlaces HTML de las 124 páginas del sitemap.
- Pages sirve archivos estáticos y no emite una redirección HTTP para `?lang=`. La canonical y el sitemap señalan las rutas limpias. La evolución de impresiones de variantes queda pendiente de Search Console.

## Formulario y atribución · #97

`node --test tests/contact-form.test.cjs` comprueba el POST, los estados y la atribución de CTA, inicio, error y éxito. La prueba simula el proveedor y no envía datos reales.

Una revisión independiente en Chromium comprobó el salto desde la página de DJ de bodas hasta el formulario, una respuesta simulada 200 con un único `generate_lead` y una respuesta 422 con `contact_form_failure` sin otro lead. La ruta y el identificador de CTA se conservaron. La conciliación con envíos reales y la configuración de eventos automáticos sigue en #81.

La integración de Search Console solicitó una suscripción activa. La cuenta abierta en el navegador no tenía acceso a la propiedad de CBME. No se pudo actualizar la serie de impresiones desde esas fuentes.
