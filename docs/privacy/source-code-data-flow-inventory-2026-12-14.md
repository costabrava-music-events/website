# Inventario técnico de datos y terceros

Revisión estática del código del sitio (14/12/2026). Este documento registra lo que se observa en el repositorio; no sustituye la configuración de los proveedores ni es texto legal.

## Flujos que aparecen en el código

| Servicio | Uso observable | Datos o recursos implicados |
| --- | --- | --- |
| Google Analytics 4 (`G-3LVTS738CB`) | `assets/js/analytics.js` carga `gtag.js` al abrir las páginas | `page_path`, idioma, clics de contacto/CTA, categoría de evento, tramo de invitados, indicadores booleanos de campos, atribución UTM y ruta de origen. El código pone `anonymize_ip: true` y `allow_google_signals: true`. |
| Formspree (`xaqdrwdp`) | Envío de los cuatro formularios de contacto | Los campos del formulario, incluidos nombre, email y mensaje, se envían a Formspree para entregar la consulta. El código no los incluye en los eventos GA4. |
| Google Fonts | Hojas CSS y fuentes de `fonts.googleapis.com` / `fonts.gstatic.com` | Solicitudes de tipografía desde las páginas que las enlazan. |
| unpkg / jsDelivr | Alpine.js, AOS y Swiper desde páginas públicas | Solicitudes de scripts y estilos externos para las interacciones y el diseño. |
| Firebase Authentication / Firestore | Herramienta interna `presupuestos/` | Inicio de sesión Google y presupuestos del histórico. El borrador local del editor se mantiene en `localStorage` por UID después de confirmar la cuenta; no es el histórico de Firestore. |

`analytics.js` guarda en `sessionStorage` la atribución UTM de la sesión (`source`, `medium`, `campaign` y `content`; no reenvía `utm_term`) y el contexto de la CTA (ruta y ubicación). Los eventos del formulario usan categorías y valores booleanos; no leen nombre, email, teléfono ni texto libre del mensaje para GA4. La configuración de Google Analytics también puede recoger información que no está declarada explícitamente en estos parámetros, incluida la URL inicial; no se han verificado estos ajustes en la consola de GA4.

## Preferencias y cuestiones externas

- No se encontró un enlace a información de privacidad ni un control de preferencias junto a los formularios.
- El código carga Google Analytics sin comprobar una preferencia previa.
- No se pudieron verificar desde el repositorio la configuración de medición mejorada, retención, Consent Mode, ajustes de Google Signals en la propiedad, cookies efectivas ni condiciones de retención de Formspree/Firebase.
- No se introduce una capa de consentimiento ni se redacta una política nueva en esta revisión: falta validar la información que se debe mostrar y las opciones de preferencia con los ajustes reales de los proveedores.

Para cerrar el ticket hay que revisar las consolas de GA4, Formspree y Firebase, confirmar qué terceros reciben datos en producción y validar el texto ES/CA/EN. Después se podrá aplicar una preferencia de analítica sin bloquear el formulario de contacto.
