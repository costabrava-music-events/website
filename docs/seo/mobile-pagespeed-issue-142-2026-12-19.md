# Issue #142: medición móvil de la portada

## URL y contexto

La captura de #142 no incluye URL, fecha ni identificador de ejecución. Se usó como candidata la portada canónica en español: `https://costabravamusicevents.com/` (`GET /`). Al comenzar, GitHub Pages servía la revisión `8efa779` desde `main`; la API de Pages la marcaba como `built` el 19/12/2026. La ruta `/es/` es otra página y ya incluía el nombre de marca en su título.

El intento de PSI móvil para `https://costabravamusicevents.com/` devolvió HTTP 429: la cuota diaria de `pagespeedonline.googleapis.com` en este entorno está configurada a 0. No se obtuvo Lighthouse de PSI ni un objeto de resultados CrUX; no se puede afirmar un valor de campo ni confirmar la cifra de la captura.

## Línea base y resultado de laboratorio

Comparación local del árbol desplegado `8efa779` con esta rama, representando la misma URL pública. El servidor local comprime HTML, CSS y JavaScript con gzip como GitHub Pages; en la respuesta pública actual, `/` tenía `Content-Encoding: gzip` y `Content-Length: 11458` frente a 72730 bytes del HTML del repositorio.

Comando, desde la raíz del sitio:

```bash
git worktree add --detach /tmp/cbme-issue-142-baseline 8efa779
CBME_PERF_RUNS=5 CBME_GZIP_STATIC=1 CBME_ALLOW_EXTERNAL_STYLES=1 \
  CBME_PERF_PUBLIC_URL='https://costabravamusicevents.com/' \
  CBME_CHROME_EXECUTABLE='/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' \
  node scripts/measure-mobile-media.cjs /tmp/cbme-issue-142-baseline .
```

Contexto: Chrome 159.0.8154.110; viewport 390×844, DPR 1 y movimiento reducido; caché fría; latencia simulada 150 ms y descarga 200000 B/s; sin limitación de CPU. Se permitieron estilos y fuentes de terceros; las demás solicitudes externas se bloquearon. El script observó LCP y transferencia de su recurso y esperó 10 s para contar las imágenes de tarjetas.

| Medida | Base `8efa779` | Candidata | Cambio |
| --- | ---: | ---: | ---: |
| LCP por ejecución | 4072, 4000, 4056, 4060, 4072 ms | 2128, 2112, 2104, 2116, 2156 ms | — |
| Mediana LCP | 4060 ms | 2116 ms | −1944 ms (−47,9 %) |
| Transferencia del recurso LCP | 107262 B | 43818 B | −63444 B (−59,2 %) |

El elemento LCP en ambas versiones es el logo del hero. Antes era PNG de 512 px; ahora, en este perfil DPR 1, se descubre a los 181–189 ms y se descarga como `logo-hero-white-text-400.webp`. El navegador registró exactamente una solicitud de ese WebP por carga. Los cinco resultados candidatos quedan 344–396 ms por debajo del umbral de 2500 ms; esta comparación de laboratorio no es un resultado PSI y no demuestra el mismo LCP en producción.

## Cambios y límites restantes

- Las hojas de Google Fonts, Swiper y AOS ya no bloquean el primer render. Conservan fallback `<noscript>`; los CSS locales continúan como estilos aplicados antes de pintar.
- Las portadas `/`, `/ca/`, `/en/`, `/fr/` y `/de/` incluyen `Costa Brava Music Events` en el título. ES/CA/EN mantienen el título cuando `main.js` aplica sus traducciones. `/es/` no necesitaba el cambio.
- El logo tiene una variante WebP 400 px calidad 98 y una 512 px lossless para densidades mayores; ambas conservan el canal alpha y el PNG original sigue como fallback. La variante móvil se revisó a tamaño de render y mantiene legible el wordmark.
- La caché corta sí se reproduce: GitHub Pages devolvió `Cache-Control: max-age=600` para CSS e imágenes estáticas. Este repositorio publica desde Pages legacy y no expone configuración de cabeceras; no se cambió la plataforma ni se afirma corregido ese hallazgo.
- #103 ya cubrió favicon, Apple touch icon y tarjetas de artistas. La carga móvil de las dos tarjetas continúa usando los WebP de 400 px (52136 B de cuerpo en conjunto); no se repitió ese trabajo.

El umbral de 2,5 s de la captura se conserva como referencia. El resultado informado aquí es solamente el del harness local, con compresión gzip y el perfil descrito; CrUX y PSI permanecen sin medir.
