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


## Verificación de consola de GA4 (14/12/2026)

Revisado en la propiedad de Analytics que recibe tráfico del sitio. Esta sección refleja lo que mostraba la consola; no se modificó ninguna opción.

- El flujo web visible se llama `Costa Brava Music Events`, usa `G-3LVTS738CB` y había recibido tráfico en las últimas 48 horas. La URL configurada en el flujo es `https://www.costabravamusicevents.com`.
- **Consent Mode:** GA4 avisaba de que faltaban señales de consentimiento del EEE; las señales de consentimiento de analítica de comportamiento y de publicidad aparecían inactivas. Esto concuerda con el código actual, que carga `gtag.js` sin un comando `consent default/update`.
- **Google Signals:** la recogida de Google Signals aparecía desactivada. El código contiene `allow_google_signals: true`, que permite esa función si se habilitase en la propiedad; el ajuste de propiedad consultado estaba apagado.
- **Medición mejorada:** activada, incluidos vistas de página, desplazamientos, clics de salida, búsquedas, vídeos, descargas e interacciones con formularios. Estas últimas pueden solaparse con los eventos de formulario manuales de `analytics.js`; debe resolverse antes de interpretar el embudo de leads.
- **Ocultación:** la ocultación de correo estaba activa; la de claves de parámetros de consulta estaba inactiva. No se verificaron todas las URLs ni los valores que llegan en tráfico real.
- **Conservación configurada:** eventos 2 meses; datos de usuario 14 meses; «borrar cuando haya actividad nueva del usuario» activado. La pantalla de GA4 aclara que esta opción no acorta la conservación de la mayoría de informes estándar agregados.

### Consecuencias técnicas

La preferencia de analítica debe persistirse antes de cargar la etiqueta, iniciar con la analítica denegada y actualizarla cuando la persona elija; si se rechaza, no debe descargarse `gtag.js` ni escribirse atribución/contexto en `sessionStorage`. La revocación debe detener eventos futuros y limpiar las claves de analítica propias. El formulario POST debe continuar funcionando con cualquier elección. Si se usa Consent Mode, Google exige enviar el estado predeterminado antes de `config`/`event` y actualizarlo al cambiar la elección; el modo no persiste por sí solo las preferencias.

La primera capa deberá ofrecer aceptar y rechazar con visibilidad equivalente, acceso directo a configurar y una forma permanente de volver a las preferencias. La guía de la AEPD también indica que seguir navegando no equivale a consentir. Referencias oficiales: [Guía de cookies de la AEPD](https://www.aepd.es/guias/guia-cookies.pdf), [configurar Consent Mode con gtag.js](https://developers.google.com/tag-platform/security/guides/consent) y [acerca de Consent Mode](https://support.google.com/analytics/answer/10000067?hl=es).

### Información aún sin validar

La consola de GA4 no valida la configuración de Formspree/Firebase ni su conservación de datos; tampoco se inspeccionó el almacenamiento efectivo del navegador en una sesión limpia. Antes de publicar un aviso legal completo faltan, como mínimo, la identidad y dirección del responsable, el email de privacidad, los plazos aplicables a las consultas recibidas, la información de privacidad/cookies de Formspree y la confirmación de los terceros usados en producción. No se inventan esos datos ni se cambia la configuración de proveedor en esta revisión.

## Cambio técnico del 15/12/2026

El inventario anterior describe el estado revisado el 14/12. El código ahora espera una elección afirmativa antes de cargar GA4 o guardar atribución. La preferencia se conserva en `localStorage` y se puede modificar desde un control junto al formulario. Al revocarla se desactivan los eventos propios y se eliminan las claves de sesión y las cookies de GA accesibles. La configuración de código desactiva Google Signals y la personalización publicitaria.

El formulario conserva su envío independiente. Las pruebas locales simulan las respuestas de red y no validan la recepción en producción. Siguen pendientes los datos del responsable, el aviso completo y la revisión de las consolas y terceros indicados arriba.

Los parámetros de campaña se limitan a identificadores breves y se descartan valores con secuencias numéricas largas. La configuración de GA4 recibe los identificadores aceptados para atribución. La URL de página omite la consulta y el referente externo se limita al origen. Los eventos de contacto dejan de incluir el número o la dirección del enlace.

La implementación sigue los comandos de consentimiento y la desactivación de Analytics descritos en la [documentación de Google](https://developers.google.com/tag-platform/security/guides/consent) y sus [ajustes de privacidad](https://developers.google.com/tag-platform/security/guides/privacy). La verificación con una etiqueta real y la configuración externa sigue pendiente.

## Revisión técnica para el issue #101 (22/12/2026)

- El resumen junto a los formularios indica que se usan los datos enviados para gestionar y responder la consulta, que el envío pasa por Formspree y que la analítica es opcional. No afirma que los datos se usen exclusivamente para responder.
- Cada formulario de contacto tiene un botón de tipo `button` que abre el mismo panel de preferencias de analítica. La opción guardada se puede cambiar después de la primera elección; el botón no pertenece al pie ni participa en el envío.
- La elección denegada deja el envío de Formspree disponible. La telemetría personalizada contiene categorías y marcadores booleanos; no incluye nombre, correo, teléfono, dirección del evento ni texto del mensaje.
- No se ha podido confirmar la configuración actual del flujo de GA4 ni la conservación y borrado del buzón de Formspree. La página pública de [planes de Formspree](https://formspree.io/plans/) distingue el historial visible del plan Free (30 días) de la eliminación de envíos; esos 30 días no se declaran como plazo de borrado de los datos. El plan y la configuración de esta cuenta siguen sin verificar.
- El aviso completo sigue pendiente de la identidad y dirección del responsable, el contacto específico de privacidad, los plazos aplicables a consultas y correos, y la validación externa de terceros. Estos datos no se completan por inferencia.
