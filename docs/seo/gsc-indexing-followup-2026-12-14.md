# Seguimiento de indexación en Search Console — 14/12/2026

## Alcance y fecha

Se revisó la propiedad de dominio `costabravamusicevents.com` en Google Search Console. El informe de indexación y el sitemap se consultaron el 14/12/2026. Se probaron en vivo varias URL y se solicitó un nuevo rastreo para la página de fiestas privadas.

## Estado general

El informe incluye URL indexadas y exclusiones por redirección, `noindex`, canonical alternativa, páginas rastreadas sin indexar y páginas descubiertas sin rastrear. No mostraba motivos de error 404 ni canonical duplicada. El sitemap se procesó correctamente. Las exclusiones históricas, por sí solas, no demuestran un fallo actual ni justifican una solicitud masiva de indexación.

## Comprobaciones en vivo

### `/es/produccion-eventos-girona.html`

La prueba en vivo declaró la URL disponible para Google: rastreo permitido, obtención correcta, indexación permitida y canonical declarada igual a la URL inspeccionada. El informe histórico tenía un estado de página rastreada sin indexar y un aviso antiguo de procesamiento del sitemap; no se observó un bloqueo en la prueba actual.

### `/contact.html`

La prueba en vivo declaró la URL disponible para Google, con rastreo y descarga correctos, indexación permitida y canonical declarada propia. La versión local no tenía un enlace HTML entrante desde otra página; se añadió un enlace de pie de página desde la portada española. Las etiquetas en catalán e inglés aclaran que el destino está en español.

### `/?lang=en`

La prueba en vivo declaró la URL disponible para Google: rastreo permitido, descarga correcta e indexación permitida. La canonical de la versión publicada apunta ahora a `https://costabravamusicevents.com/en/`, en lugar de la canonical distinta que aparecía en un registro histórico. Esto indica que Search Console conserva datos históricos de una variante que la web servida ya normaliza.

### `/es/dj-fiestas-privadas-costa-brava.html`

El registro histórico mostraba la página como rastreada pero no indexada. La prueba en vivo posterior declaró que la URL está disponible para Google: rastreo permitido, obtención correcta, indexación permitida y canonical declarada propia.

Se solicitó indexación desde una cuenta con acceso a la propiedad. Search Console confirmó que la URL se añadió a la cola prioritaria. Esto pide un nuevo rastreo; no confirma que Google la vaya a indexar ni altera su posición.

## Enlaces internos y clasificación

Las páginas de ejemplo con estado «Descubierta» pertenecían a artículos, guías y servicios en catalán, inglés y español. La revisión local encontró enlaces HTML entrantes a las páginas de servicio y contenido revisadas; `contact.html` era la excepción. Su enlace desde la portada española mejora la navegación y el descubrimiento, pero no garantiza la indexación.

Antes de cambiar canonical, sitemap o directivas `noindex`, hay que clasificar las exclusiones por idioma y tipo de página, revisar las variantes antiguas de idioma y confirmar que el HTML inspeccionado coincide con el despliegue. En la muestra examinada no se encontró un bloqueo actual de rastreo, obtención HTTP o `noindex`.

## Rendimiento y contenido

La revisión de Search Console no encontró datos de Core Web Vitals para móvil ni escritorio. No hay evidencia de campo suficiente para atribuir un problema de LCP u otros Core Web Vitals; la medición local de pesos de imagen no sustituye esa evidencia.

La guía inglesa sobre micrófonos para discursos mostró una oportunidad para alinear mejor el resultado de búsqueda con el contenido. Se actualizó su `<title>` y descripción para describir la guía; el cuerpo y la canonical no cambiaron. Esta edición aún no está desplegada y no hay medición posterior que permita atribuirle cambios de CTR.

La página de DJ para bodas requiere confirmar qué versión está publicada y qué municipios o zonas atiende realmente antes de revisar su relevancia local. No se añadieron afirmaciones de cobertura geográfica sin esa confirmación.

## Siguiente paso

1. Reconciliar el código fuente con la revisión publicada antes de desplegar.
2. Publicar y medir el cambio de título y descripción de la guía inglesa con un período comparable.
3. Confirmar la cobertura geográfica antes de revisar el contenido de DJ para bodas.
4. Clasificar las exclusiones restantes por idioma e intención, contrastando contenido, enlaces internos, canonical y alternates en producción.
5. Comprobar si Google vuelve a rastrear e indexa la página de fiestas privadas; la solicitud no garantiza ese resultado.
