# Issue #99 — Clasificación de exclusiones de indexación

**Corte:** 14 de diciembre de 2026  
**Propiedad:** `sc-domain:costabravamusicevents.com`  
**Informe de páginas actualizado por Google:** 11 de diciembre de 2026  
**Sitemap:** estado `Correcto`; última lectura 14 de diciembre; 124 páginas descubiertas.

## Resumen

Search Console muestra 74 páginas indexadas y 57 sin indexar. Las 57 se reparten en 33 `Descubierta: actualmente sin indexar`, 18 `Rastreada: actualmente sin indexar`, 4 páginas con redirección, 1 URL con `noindex` y 1 página alternativa con canonical adecuada. No hay 404 ni duplicados con otra canonical elegida por Google en este corte.

Las 33 páginas descubiertas aparecen en el sitemap de producción. Las 18 rastreadas también aparecen, salvo `/?lang=en`, una variante antigua que hoy redirige a `/en/`. En el CSV, `1970-01-01` es el valor centinela de Google para las páginas descubiertas sin fecha de rastreo; no es una fecha real.

## Fuentes y límites

- Exportaciones de Search Console descargadas el 14/12/2026: resumen de cobertura, 33 URLs descubiertas, 18 URLs rastreadas y páginas de destino con enlaces internos.
- Sitemap público leído el 14/12/2026 y contraste de rutas en producción para `/es/`, `/?lang=ca`, `/?lang=en` y `/index.html`.
- El informe de enlaces internos da 130 enlaces y solo 8 páginas de destino. Ninguna de las 51 URLs afectadas aparece en esas 8 filas; el informe no da el recuento individual del resto. Por tanto, el número de enlaces entrantes por URL queda **desconocido**; no se interpreta como cero.
- El checkout local no está sincronizado con producción y contiene cambios sin commitear. No se usa para inferir la cobertura, las canonicals o los enlaces actuales de las páginas publicadas.

## Cruce por idioma, tipo y sitemap

| Estado de Search Console | URLs | Idioma | Tipo de página | Sitemap de producción | Enlaces internos por URL |
|---|---:|---|---|---|---|
| Descubierta, sin rastreo registrado | 33 | CA 10 · EN 10 · ES 13 | 27 artículos · 4 servicios · 2 guías locales | 33/33 | Desconocidos; no salen en las 8 filas del informe |
| Rastreada, sin indexar | 18 | CA 1 · EN 8 · ES 7 · común 1 · variante 1 | 10 artículos · 6 servicios · contacto 1 · variante de idioma 1 | 17/18; la variante con parámetro queda fuera | Desconocidos; no salen en las 8 filas del informe |

## URLs descubiertas sin rastreo (33)

Las recomendaciones `D1` priorizan páginas de servicio; `D2` enlazan artículos desde hubs y servicios de su idioma; `D3` mejoran el acceso a guías locales. La recomendación no implica solicitar indexación hasta confirmar que la página publicada responde con contenido útil y canonical correcta.

| Ruta | Idioma | Tipo | En sitemap | Inlinks GSC | Siguiente acción |
|---|---|---|---|---|---|
| `/ca/blog-casament-destinacio-costa-brava-musica-produccio.html` | CA | Artículo | Sí | Desconocidos | D2 |
| `/ca/blog-casament-diversos-dies-costa-brava.html` | CA | Artículo | Sí | Desconocidos | D2 |
| `/ca/blog-esdeveniment-corporatiu-aire-lliure-girona.html` | CA | Artículo | Sí | Desconocidos | D2 |
| `/ca/blog-festa-aniversari-restaurant-girona.html` | CA | Artículo | Sí | Desconocidos | D2 |
| `/ca/blog-festa-empresa-barcelona-dj-so-illuminacio.html` | CA | Artículo | Sí | Desconocidos | D2 |
| `/ca/blog-presentacio-producte-barcelona-so-illuminacio.html` | CA | Artículo | Sí | Desconocidos | D2 |
| `/ca/blog-so-conferencies-taules-rodones-girona.html` | CA | Artículo | Sí | Desconocidos | D2 |
| `/ca/guies-locals.html` | CA | Guía local | Sí | Desconocidos | D3 |
| `/ca/iluminacion-ambiental-bodas-costa-brava.html` | CA | Servicio | Sí | Desconocidos | D1 |
| `/ca/musica-eventos-privados-girona.html` | CA | Servicio | Sí | Desconocidos | D1 |
| `/en/blog-birthday-party-restaurant-girona.html` | EN | Artículo | Sí | Desconocidos | D2 |
| `/en/blog-company-party-barcelona-dj-sound-lighting.html` | EN | Artículo | Sí | Desconocidos | D2 |
| `/en/blog-conference-panel-sound-girona.html` | EN | Artículo | Sí | Desconocidos | D2 |
| `/en/blog-destination-wedding-costa-brava-music-production.html` | EN | Artículo | Sí | Desconocidos | D2 |
| `/en/blog-how-to-choose-wedding-dj-costa-brava.html` | EN | Artículo | Sí | Desconocidos | D2 |
| `/en/blog-long-table-dinner-sound-costa-brava.html` | EN | Artículo | Sí | Desconocidos | D2 |
| `/en/blog-multi-day-wedding-costa-brava.html` | EN | Artículo | Sí | Desconocidos | D2 |
| `/en/blog-music-anniversaries-openings-costa-brava.html` | EN | Artículo | Sí | Desconocidos | D2 |
| `/en/blog-outdoor-corporate-event-girona.html` | EN | Artículo | Sí | Desconocidos | D2 |
| `/en/blog-product-launch-barcelona-sound-lighting.html` | EN | Artículo | Sí | Desconocidos | D2 |
| `/es/blog-boda-varios-dias-costa-brava.html` | ES | Artículo | Sí | Desconocidos | D2 |
| `/es/blog-evento-corporativo-aire-libre-girona.html` | ES | Artículo | Sí | Desconocidos | D2 |
| `/es/blog-fiesta-cumpleanos-restaurante-girona.html` | ES | Artículo | Sí | Desconocidos | D2 |
| `/es/blog-fiesta-empresa-barcelona-dj-sonido-iluminacion.html` | ES | Artículo | Sí | Desconocidos | D2 |
| `/es/blog-iluminacion-pista-baile-boda-costa-brava.html` | ES | Artículo | Sí | Desconocidos | D2 |
| `/es/blog-musica-aniversarios-inauguraciones-costa-brava.html` | ES | Artículo | Sí | Desconocidos | D2 |
| `/es/blog-presentacion-producto-barcelona-sonido-iluminacion.html` | ES | Artículo | Sí | Desconocidos | D2 |
| `/es/blog-sonido-cena-larga-masia-costa-brava.html` | ES | Artículo | Sí | Desconocidos | D2 |
| `/es/blog-sonido-conferencias-mesas-redondas-girona.html` | ES | Artículo | Sí | Desconocidos | D2 |
| `/es/blog-sonido-iluminacion-eventos-privados-girona.html` | ES | Artículo | Sí | Desconocidos | D2 |
| `/es/decoracion-eventos-costa-brava.html` | ES | Servicio | Sí | Desconocidos | D1 |
| `/es/guias-locales.html` | ES | Guía local | Sí | Desconocidos | D3 |
| `/es/sonido-iluminacion-fiestas-mayores.html` | ES | Servicio | Sí | Desconocidos | D1 |

## URLs rastreadas sin indexar (18)

`C1` prioriza servicios ya rastreados: revisar intención, canonical elegida y enlaces desde páginas del mismo idioma. `C2` revisa diferenciación y enlaces contextuales de artículos. Para contacto, confirmar la intención de indexación antes de pedir cambios. `V1` es una variante de idioma resuelta por redirección, no una página que deba indexarse.

| Ruta | Idioma | Tipo | En sitemap | Último rastreo GSC | Inlinks GSC | Siguiente acción |
|---|---|---|---|---|---|---|
| `/es/blog-musica-directo-ceremonia-coctel-boda-costa-brava.html` | ES | Artículo | Sí | 17/11/2026 | Desconocidos | C2 |
| `/ca/sonido-iluminacion-fiestas-mayores.html` | CA | Servicio | Sí | 16/11/2026 | Desconocidos | C1 |
| `/en/blog-wedding-dj-cost-costa-brava.html` | EN | Artículo | Sí | 08/10/2026 | Desconocidos | C2 |
| `/en/blog-wedding-dj-costa-brava.html` | EN | Artículo | Sí | 08/10/2026 | Desconocidos | C2 |
| `/en/musica-en-vivo-bodas-girona.html` | EN | Servicio | Sí | 29/09/2026 | Desconocidos | C1 |
| `/es/dj-fiestas-privadas-costa-brava.html` | ES | Servicio | Sí | 26/09/2026 | Desconocidos | C1 |
| `/en/blog-dj-or-live-music-for-wedding.html` | EN | Artículo | Sí | 24/09/2026 | Desconocidos | C2 |
| `/es/iluminacion-ambiental-bodas-costa-brava.html` | ES | Servicio | Sí | 22/09/2026 | Desconocidos | C1 |
| `/en/blog-ambient-lighting-masia-costa-brava.html` | EN | Artículo | Sí | 05/09/2026 | Desconocidos | C2 |
| `/en/blog-wedding-dance-floor-lighting-costa-brava.html` | EN | Artículo | Sí | 01/08/2026 | Desconocidos | C2 |
| `/es/produccion-eventos-girona.html` | ES | Servicio | Sí | 18/07/2026 | Desconocidos | C1 |
| `/es/blog-musica-fiesta-privada-costa-brava.html` | ES | Artículo | Sí | 12/07/2026 | Desconocidos | C2 |
| `/en/event-production-girona.html` | EN | Servicio | Sí | 11/07/2026 | Desconocidos | C1 |
| `/es/blog-iluminacion-ambiental-masia-costa-brava.html` | ES | Artículo | Sí | 10/07/2026 | Desconocidos | C2 |
| `/es/blog-produccion-eventos-corporativos-girona.html` | ES | Artículo | Sí | 07/07/2026 | Desconocidos | C2 |
| `/contact.html` | Común | Contacto | Sí | 05/07/2026 | Desconocidos | Confirmar canonical e intención; no reindexar por defecto |
| `/en/blog-technical-rider-external-dj-costa-brava.html` | EN | Artículo | Sí | 25/06/2026 | Desconocidos | C2 |
| `/?lang=en` | EN | Variante de idioma | No | 14/05/2026 | Desconocidos | V1 |

## Exclusiones intencionadas y variantes relacionadas con #26

| URL reportada | Estado GSC | Comprobación en producción | Decisión |
|---|---|---|---|
| `/es/` | 1 con `noindex`, primera detección 10/11 y rastreo 09/12 | Al abrirla el 14/12 termina en `/`; la portada española declara canonical raíz | Alias español intencionado. No añadir `/es/` al sitemap ni pedir indexación. La categoría de GSC parece anterior al estado servido actual. |
| `/index.html` | 1 página alternativa con canonical adecuada; último rastreo 25/11 | Sirve la portada española; el `index.html` de `main` declara canonical `https://costabravamusicevents.com/` | Variante intencionada. Mantener la raíz como canonical y no pedir indexación de `/index.html`. |
| `/?lang=ca` | Incluida entre las 4 páginas con redirección | Resuelve a `/ca/` | Variante intencionada; mantener enlaces internos a `/ca/`. |
| `/?lang=en` | Una de las 18 rastreadas sin indexar; fuera del sitemap | Resuelve a `/en/` | Variante intencionada; mantener enlaces internos a `/en/`. |
| `http://costabravamusicevents.com/` | Página con redirección | Search Console la clasifica como redirección | Mantener solo HTTPS raíz en enlaces y sitemap. |
| `http://www.costabravamusicevents.com/` | Página con redirección | Search Console la clasifica como redirección | Mantener solo HTTPS raíz en enlaces y sitemap. |
| `https://www.costabravamusicevents.com/` | Página con redirección | Search Console la clasifica como redirección | Mantener solo HTTPS raíz en enlaces y sitemap. |

Las cuatro redirecciones son variantes del destino canónico y no justifican indexación. No se recomienda una solicitud masiva de indexación ni eliminar páginas de servicio por aparecer excluidas.

## Enlaces internos observados por Search Console

El informe muestra 130 enlaces internos y estas ocho páginas de destino:

| Página de destino | Enlaces internos |
|---|---:|
| `/` | 46 |
| `/ca/` | 19 |
| `/ca/dj-bodas-costa-brava.html` | 16 |
| `/en/` | 16 |
| `/es/blog.html` | 14 |
| `/es/dj-bodas-costa-brava.html` | 12 |
| `/es/musica-en-vivo-bodas-girona.html` | 4 |
| `/es/bandas-en-vivo-aniversarios-inauguraciones.html` | 3 |

Las URLs afectadas no aparecen entre esas ocho páginas. Search Console no expone aquí el número individual ni la página de origen para el resto; esos campos quedan desconocidos. La portada española vista en producción enlaza directamente a algunas páginas de servicio, por lo que la exportación no debe leerse como un recuento completo en tiempo real.

## Cambios propuestos por URL y orden de trabajo

1. **Primero, las cuatro páginas de servicio descubiertas** (`/ca/iluminacion-ambiental-bodas-costa-brava.html`, `/ca/musica-eventos-privados-girona.html`, `/es/decoracion-eventos-costa-brava.html`, `/es/sonido-iluminacion-fiestas-mayores.html`): confirmar respuesta y canonical en producción; añadir enlaces contextuales desde la portada y los hubs de servicios de su idioma; después observar nuevo rastreo y decidir si pedir indexación individual.
2. **Después, los seis servicios rastreados** de la tabla: revisar la canonical y la intención de búsqueda por idioma; añadir enlaces desde la portada, la página de servicio relacionada y artículos pertinentes; volver a solicitar indexación solo si la página es distinta y está lista.
3. **Artículos (27 descubiertos y 10 rastreados):** comprobar utilidad actual y solapamiento de intención entre idiomas; enlazar los artículos valiosos desde el hub del blog y las páginas de servicio relacionadas. No crear enlaces masivos ni enviar los 37 artículos a indexación en bloque.
4. **Guías locales:** asegurar el enlace desde el hub/menú de guías y enlazar las guías útiles desde páginas locales relevantes.
5. **Contacto:** mantener su acceso desde el pie; confirmar canonical e intención de búsqueda antes de cambiar su estado.
6. **Variantes de #26:** conservar las exclusiones canónicas descritas arriba y corregir cualquier enlace interno que aún use `www`, HTTP, `/es/`, `/index.html` o `?lang=`.

## Siguiente comprobación

El dato pendiente para cerrar el análisis técnico es una comparación de enlaces internos por URL en el sitio desplegado. El checkout local presenta 100 entradas de sitemap frente a las 124 leídas en producción y cambios sin commitear; primero hay que sincronizar una copia limpia con la versión publicada. Hasta entonces, este documento no autoriza cambios ni despliegues en producción.


## Verificación de servicios con inspección de URL (14/12/2026, 20:05 CET)

Estas observaciones se obtuvieron en Inspección de URLs de Search Console y en las pruebas de URL publicada. Son una actualización por URL; **no sustituyen ni recalculan** las exportaciones del informe de Páginas (actualizadas el 11/12).

### Servicios que la exportación clasificaba como descubiertos

| URL | Estado del índice en inspección | Sitemap/referencias reportadas por inspección | Prueba publicada | Canonical y robots del HTML probado |
|---|---|---|---|---|
| `/ca/iluminacion-ambiental-bodas-costa-brava.html` | Google no reconoce la URL; no hay rastreo | No se detectaron sitemap ni página de referencia | Disponible para Google | Canonical propia; `index,follow`; hreflang CA/ES/EN/x-default |
| `/ca/musica-eventos-privados-girona.html` | Google no reconoce la URL; no hay rastreo | No se detectaron sitemap ni página de referencia | Disponible para Google | Canonical propia; `index,follow`; hreflang CA/ES/EN/x-default |
| `/es/decoracion-eventos-costa-brava.html` | Google no reconoce la URL; no hay rastreo | No se detectaron sitemap ni página de referencia | Disponible para Google | Canonical propia; `index,follow`; hreflang ES/CA/EN/x-default |
| `/es/sonido-iluminacion-fiestas-mayores.html` | Descubierta: actualmente sin indexar | Inspección encontró `sitemap.xml`; no detectó página de referencia | Disponible para Google | Canonical propia; `index,follow`; hreflang ES/CA/EN/x-default |

Las cuatro páginas responden y permiten indexación en la prueba en vivo. Hay una diferencia entre la inclusión en el sitemap comprobada en la exportación/archivo público y lo que la inspección de URL detecta para las tres primeras; conservar ambos datos separados evita afirmar que Google las ha procesado. La prueba en vivo confirma accesibilidad y señales técnicas, pero **no confirma indexación ni calidad/diferenciación de contenido**.

### Servicios que la exportación clasificaba como rastreados sin indexar

| URL | Estado de índice consultado | Rastreo/referencias en Search Console | Canonical observada |
|---|---|---|---|
| `/ca/sonido-iluminacion-fiestas-mayores.html` | Rastreada: actualmente sin indexar | Último rastreo 16/11; sitemap y referencia a la versión ES | Declarada propia; Google eligió la URL inspeccionada |
| `/en/musica-en-vivo-bodas-girona.html` | Rastreada: actualmente sin indexar | Último rastreo 29/09; sitemap; referencias desde `/en/blog-live-music-ceremony-cocktail-wedding-costa-brava.html` y `/en/local-guides.html` | Declarada propia; Google eligió la URL inspeccionada |
| `/es/dj-fiestas-privadas-costa-brava.html` | **Ahora indexada en Google** | Último rastreo 14/12 a las 14:47; detectada en sitemap | Declarada propia; Google eligió la URL inspeccionada |
| `/es/iluminacion-ambiental-bodas-costa-brava.html` | Rastreada: actualmente sin indexar | Último rastreo 22/09; el sitemap dio un error temporal; referencias desde la versión CA y `/es/guias-locales.html` | Declarada propia; Google eligió la URL inspeccionada |
| `/es/produccion-eventos-girona.html` | Rastreada: actualmente sin indexar | Último rastreo 18/07; referencia desde `/es/blog-boda-destino-costa-brava-musica-produccio.html` | En el registro de índice no disponible; la prueba en vivo sí mostró canonical propia y `index,follow` |
| `/en/event-production-girona.html` | Rastreada: actualmente sin indexar | Último rastreo 11/07; sitemap y referencias desde páginas EN, CA y ES | En el registro de índice no disponible; la prueba en vivo sí mostró canonical propia y `index,follow` |

La exportación es una instantánea: no debe seguir presentándose `/es/dj-fiestas-privadas-costa-brava.html` como excluida sin revisar la siguiente exportación. Cinco de los seis servicios siguen excluidos en el registro consultado. Para `/es/produccion-eventos-girona.html` y `/en/event-production-girona.html`, la prueba publicada del 14/12 las encontró disponibles y con canonical propia; eso no cambia por sí solo el estado del índice.

### Resultado y trabajo pendiente de #99

- No se solicitó indexación para ninguna URL ni se envió una petición masiva.
- Se verificaron en vivo las cuatro páginas de servicio descubiertas y dos páginas de producción marcadas como rastreadas sin indexar.
- Los recuentos de inlinks por URL siguen **desconocidos**: las páginas de referencia visibles en Inspección de URLs son pistas puntuales y no equivalen a un recuento completo.
- Falta contrastar intención y contenido entre las versiones por idioma y comparar enlaces internos de las 10 páginas de servicio en una copia sincronizada con producción. El checkout local contiene cambios ajenos y no se usa como referencia.
- Mantener #99 abierto hasta completar esas dos comprobaciones; después priorizar enlaces contextuales concretos y revisar el estado con una exportación posterior.

## Inventario estático del 15/12/2026

GitHub Pages confirmó `built` para `302e9a9747a74e09a4e31f70069caab3bbe22daf` a las 09:06 UTC. Se cruzaron los HTML de esa revisión con las 51 filas de la exportación mediante `python3 scripts/audit_indexing_links.py`. El resultado está en [el CSV](issue-99-static-links-2026-12-15.csv). Se cuentan páginas distintas del sitemap con enlaces HTML directos a la ruta HTTPS, sin consultas ni enlaces a sí mismas. No se incluyen enlaces generados por JavaScript ni se equipara el recuento al de Search Console.

Las 50 rutas canónicas del sitemap tienen al menos un enlace estático desde otra página del sitemap y canonical propia declarada. La variante `/?lang=en` queda fuera del recuento y del sitemap. Google puede haber rastreado una versión distinta.

| Servicio | Páginas con enlace | Intención indicada por título y H1 |
| --- | ---: | --- |
| Iluminación ambiental de bodas CA / ES | 8 / 8 | Iluminación de bodas, en cada idioma |
| Música para eventos privados CA | 15 | Música para eventos privados en Girona |
| Decoración de eventos ES | 6 | Decoración de eventos en Costa Brava |
| Sonido e iluminación de fiestas mayores ES / CA | 3 / 3 | Producción técnica de fiestas mayores |
| Música en directo para bodas EN | 11 | Música en directo y DJ para bodas en Girona |
| DJ para fiestas privadas ES | 10 | DJ para fiestas privadas; la inspección anterior ya la mostraba indexada |
| Producción de eventos ES / EN | 16 / 16 | Música y producción corporativa en Girona |

Las parejas CA/ES y ES/EN indicadas comparten intención entre idiomas. Música privada CA y música de bodas EN cubren usos distintos según sus títulos. Conviene revisar el contenido y la utilidad comercial antes de modificar estas páginas. La existencia de enlaces evita añadirlos en masa. Quedan pendientes una exportación posterior de GSC y la validación de la canónica elegida por Google donde la inspección no la informó.

La revisión de descripciones y secciones confirma que iluminación de bodas trata cena, exteriores y pista en CA/ES, y que fiestas mayores trata planificación técnica en ES/CA. Producción corporativa ES/EN cubre coordinación de música, sonido e iluminación. La página CA de eventos privados incluye aniversarios, inauguraciones y empresa, mientras que la EN de bodas organiza ceremonia, cóctel y fiesta. Son intenciones distintas y no deben tratarse como traducciones equivalentes. Las canónicas elegidas por Google que no constan en la inspección siguen sin determinarse.
