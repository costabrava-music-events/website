# Candidatos de peso móvil para favicon y tarjetas

Medición del 14/12/2026 sobre los archivos locales de la rama de trabajo. Los valores son bytes de los archivos fuente, no una captura de transferencia HTTP ni una medición de Core Web Vitals.

| Recurso | Archivo anterior | Candidato nuevo | Reducción del cuerpo del archivo |
| --- | ---: | ---: | ---: |
| Favicon | `logo-transparente.png`: 1,499,637 B | `favicon.png`: 2,379 B | 99.84% |
| Alb3rt / One Day DJs, variante móvil | `onedaydj.jpg`: 538,588 B | `onedaydj-400.webp`: 24,048 B | 95.54% |
| Barcelona Flamenco, variante móvil | `flamenco.jpg`: 462,559 B | `flamenco-400.webp`: 28,088 B | 93.93% |

La suma de las dos imágenes originales es 1,001,147 B; las dos variantes WebP de 400 píxeles suman 52,136 B. La reducción del tamaño de esos archivos es 94.79%. Las páginas usan `picture`, `srcset` y `sizes`, con JPEG de respaldo y candidatos de 400/800 px. El icono de Apple es un PNG independiente de 180 × 180 px y pesa 19,643 B. La imagen grande sigue como Open Graph/Twitter y logo estructurado; no se usa como favicon.

Las páginas conservan `srcset` de la portada y `preload="none"` en los cuatro vídeos. Los vídeos ya no se reproducen solos y muestran controles nativos.

## Datos aún no medidos

No se capturó la transferencia efectiva en una red móvil ni el LCP antes/después. El tamaño del archivo no incluye cabeceras, negociación del CDN, caché ni compresión de transporte. La imagen LCP de portada no se ha cambiado, así que no se atribuye una mejora de LCP a estos cambios.

Para cerrar esa parte, medir la misma URL desplegada antes y después en Chromium con viewport móvil, caché vacía y perfil de red fijo; registrar `transferSize`, `encodedBodySize`, LCP y la revisión desplegada. No se afirma que la transferencia observada vaya a coincidir con los bytes de la tabla.

## Medición de laboratorio del 15/12/2026

Se comparó `d7d9e3b` con el árbol de trabajo basado en `302e9a9` mediante `node scripts/measure-mobile-media.cjs BASELINE_ROOT CANDIDATE_ROOT`. Se usaron dos servidores locales, Chromium móvil de 390 × 844, caché fría, movimiento reducido, 150 ms de latencia y 200 000 B/s. Se bloquearon las solicitudes externas. Cada variante tuvo tres ejecuciones.

| Mediana | Anterior | Actual |
| --- | ---: | ---: |
| LCP observado a los 10 s | 3280 ms | 2812 ms |
| Transferencia de recursos terminados a los 10 s | 669 083 B | 829 849 B |
| Transferencia de las dos tarjetas tras forzar su carga | 1 001 747 B | 52 736 B |
| Cuerpo de las dos tarjetas | 1 001 147 B | 52 136 B |

La captura a los 10 s excluye recursos aún pendientes y no representa el total de la página. Los resultados incluyen las cabeceras que expone Chromium. El laboratorio no reproduce el CDN ni los scripts externos y no permite atribuir la diferencia de LCP a las tarjetas. Queda pendiente contrastar la URL desplegada con el mismo perfil de red.
