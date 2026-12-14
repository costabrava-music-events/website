# Seguimiento de conversión — 14/12/2026

## CTA de portada

El checkpoint visual de producción a 1280 × 720 px encontró el titular, el texto de apoyo y la prueba social en la primera pantalla, pero los botones de contacto quedaban por debajo del borde visible.

En la rama local, los botones principales `Pedir mi propuesta` y WhatsApp se movieron para quedar justo después del titular, subtítulo y prueba social, antes del texto largo y la lista de servicios. El cambio se aplicó a las portadas española, catalana e inglesa. Conserva los destinos, las etiquetas localizadas y los atributos `data-cta-location` existentes.

No se afirma que los botones queden visibles en todos los móviles: no se pudo abrir la vista previa local en el navegador. Antes de publicar, comprobar la portada a 1280 × 720 px y en móvil; después, comparar clics de CTA y contactos cualificados con la medición disponible.

## Formulario de contacto

El checkpoint de producción encontró un formulario inicial corto y detalles del evento opcionales desplegados bajo demanda. La etiqueta del control ahora indica que esos datos son opcionales y ayudan a ajustar el presupuesto o la propuesta. Se actualizó el texto estático de las tres portadas y su equivalente en el diccionario de idioma. No se cambió qué campos son obligatorios; no se envió ningún formulario ni se comprobó el procesamiento del proveedor.

## Comprobación de GA4

Se revisó la propiedad de CBME en modo de solo lectura el 14/12/2026. La actividad reciente observada era reducida y no permite atribuir resultados ni confirmar una tendencia. Los clics de CTA, email y teléfono están configurados como eventos clave; WhatsApp no. `generate_lead` también está marcado como evento clave, pero Analytics no detectó datos recientes para ese evento.

El código local solo dispara `generate_lead` cuando Formspree responde correctamente y `forms.js` emite `cbme:lead`. El informe no demuestra si faltaron envíos reales o si la versión publicada difiere del checkout local. Por tanto, no se cambió la configuración de conversiones ni se afirma que el formulario esté roto.

Siguiente comprobación: identificar el SHA publicado y, con el proveedor de formulario, contrastar los envíos confirmados con `generate_lead` en GA4. Si el seguimiento funciona, definir entonces si los clics de WhatsApp se deben contabilizar como evento clave; un clic es una intención de contacto, no un lead confirmado.

## Limitaciones

Estos cambios están en la rama local de auditoría y todavía no se han publicado. La comparación visual de producción mostró pequeñas diferencias de texto entre el HTML local y la web servida, por lo que hay que confirmar el SHA desplegado antes de integrar.
