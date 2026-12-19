# Google Business Profile — issue #61

Auditoría del perfil propietario: 19 de diciembre de 2026. No se han cambiado datos ni publicado contenido en Google.

## Estado comprobado

- El perfil de **Costa Brava Music Events** está bajo control de la cuenta propietaria.
- Es un negocio de área de servicio y no muestra una dirección para atender al público.
- El nombre, los teléfonos y la oferta general coinciden con la web.
- Categoría principal: **Empresa de organización de eventos**. Categoría adicional: **DJ**.
- La descripción ya presenta DJ, música en directo, sonido, iluminación, tipos de evento y experiencia.
- El perfil anuncia disponibilidad **24 horas todos los días**. Hay que confirmar si son horas reales de atención al cliente o si el negocio trabaja solo con reserva/eventos antes de cambiarlo.
- Áreas actuales: Girona, Barcelona, Cataluña y Costa Brava (Girona). Hay que confirmar cuáles se atienden realmente y concretar las zonas para evitar mantener una región demasiado amplia.
- La categoría principal solo muestra el servicio «Eventos corporativos». La categoría DJ ya reúne servicios de bodas, eventos privados, música en directo, sonido, iluminación y producción técnica.
- El perfil no tiene reseñas. Enlace directo: <https://g.page/r/CcF4XFpjm3xkEBM/review>.
- La publicación más reciente visible es del 25 de agosto de 2026. Google indica que la última foto se añadió hace 285 días.
- La URL configurada en el perfil usa `www`; redirige a la URL canónica sin `www` y responde correctamente.

## Páginas de destino existentes

Las tres líneas prioritarias ya tienen páginas comerciales en español, catalán e inglés. Las rutas están localizadas y enlazadas mediante `hreflang`.

| Línea | Español | Català | English |
| --- | --- | --- | --- |
| Bodas | `/es/dj-bodas-costa-brava.html` | `/ca/dj-bodas-costa-brava.html` | `/en/dj-bodas-costa-brava.html` |
| Eventos privados | `/es/dj-fiestas-privadas-costa-brava.html` | `/ca/dj-fiestas-privadas-costa-brava.html` | `/en/dj-fiestas-privadas-costa-brava.html` |
| Producción de eventos | `/es/produccion-eventos-girona.html` | `/ca/produccio-esdeveniments-girona.html` | `/en/event-production-girona.html` |

Las tres páginas en español respondieron HTTP 200 al comprobarlas el 19 de diciembre de 2026.

## Etiquetado UTM

Usar estas convenciones para separar las visitas del perfil y de cada publicación en GA4:

- `utm_source=google`
- `utm_medium=organic`
- `utm_campaign=google_business_profile`
- `utm_content` identifica la ubicación o publicación, por ejemplo `profile_website`, `update_weddings`, `update_private_events`, `update_corporate` o `update_destination_weddings`.

Ejemplos listos para usar:

- Perfil: <https://costabravamusicevents.com/?utm_source=google&utm_medium=organic&utm_campaign=google_business_profile&utm_content=profile_website>
- Bodas: <https://costabravamusicevents.com/es/dj-bodas-costa-brava.html?utm_source=google&utm_medium=organic&utm_campaign=google_business_profile&utm_content=update_weddings>
- Eventos privados: <https://costabravamusicevents.com/es/dj-fiestas-privadas-costa-brava.html?utm_source=google&utm_medium=organic&utm_campaign=google_business_profile&utm_content=update_private_events>
- Empresas: <https://costabravamusicevents.com/es/produccion-eventos-girona.html?utm_source=google&utm_medium=organic&utm_campaign=google_business_profile&utm_content=update_corporate>

Para publicaciones en inglés, apuntar a la página inglesa equivalente y conservar los mismos valores de origen, medio y campaña.

## Flujo de solicitud y respuesta de reseñas

1. Al terminar cada evento, enviar la misma invitación neutral a todos los clientes, sin filtrar por satisfacción.
2. No ofrecer descuentos, regalos ni otra compensación por una reseña.
3. Enviar el enlace directo de Google por el canal habitual de seguimiento y registrar el envío en el espacio privado de clientes.
4. Leer y responder cada reseña de forma personal. Agradecer el comentario concreto y no revelar datos del evento o del cliente.

Plantilla de solicitud:

> Gracias por contar con Costa Brava Music Events para vuestro evento. Si te apetece compartir tu experiencia, puedes dejar una reseña en Google aquí: https://g.page/r/CcF4XFpjm3xkEBM/review. Leemos todas las opiniones para seguir mejorando. ¡Gracias!

## Borrador de publicación

**Título:** Música y producción para eventos en Girona y la Costa Brava

**Texto:** DJ, música en directo, sonido e iluminación para bodas, eventos privados y celebraciones. Coordinamos cada propuesta según el espacio, el horario y el estilo del evento. Cuéntanos la fecha y el lugar para preparar una propuesta a medida.

**Enlace:** usar la URL de producción de eventos de la tabla UTM, con `utm_content=update_corporate` para esta publicación general. Pendiente de aprobación antes de publicar.

## Pendiente antes de completar la optimización

- Confirmar el horario real de atención al cliente o que el negocio funciona solo con reserva.
- Confirmar las localidades que se atienden habitualmente y reducir o concretar las áreas actuales si procede.
- Confirmar si la actividad principal que se quiere priorizar en Google es organización de eventos o DJ. Mantener las categorías actuales mientras tanto.
- Seleccionar fotos y vídeos propios con permiso de uso para el perfil.
- Aprobar y publicar el borrador, y sustituir la URL de la web del perfil por la versión canónica con UTM.
- Guardar una línea base mes a mes de visualizaciones, búsquedas, llamadas, mensajes, clics web y leads. La instantánea actual cubre julio-diciembre de 2026; las métricas privadas no se incluyen en este repositorio.
- Reconciliar los eventos de GA4 del formulario con el trabajo pendiente de medición de #81 antes de atribuir leads a Google Business Profile.
- Medir la presencia local en Girona, Costa Brava y Cataluña, y comprobar por separado las búsquedas en inglés de bodas de destino. La posición cambia según ubicación y dispositivo; registrar consulta, localidad, fecha y dispositivo en cada comparación.

## Fuentes

- [Directrices para representar una empresa en Google](https://support.google.com/business/answer/3038177?hl=es): exactitud del perfil, categorías, horarios y contenido.
- [Gestionar áreas de servicio](https://support.google.com/business/answer/9157481?hl=es): hasta 20 zonas y recomendación de especificarlas con precisión dentro de un radio de servicio razonable.
- [Crear un enlace o código QR para solicitar reseñas](https://support.google.com/business/answer/16816815?hl=es): enlace de reseña y prohibición de incentivos.
- [Política de contenido y reseñas](https://support.google.com/contributionpolicy/answer/7400114?hl=es): no seleccionar solo a clientes satisfechos ni desalentar reseñas negativas.
- [Consejos para conseguir y responder reseñas](https://support.google.com/business/answer/3474122?hl=es): pedir opiniones auténticas y responder de forma breve, profesional y personalizada.
- [Editar un Perfil de Empresa](https://support.google.com/business/answer/3039617?hl=es): categorías, horario, descripción y datos del perfil.
