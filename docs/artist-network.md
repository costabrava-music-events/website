# Red privada de artistas de CBME

El registro local guarda propuestas recibidas por Gmail y permite preparar ofertas para clientes tras una revisión humana. Los datos personales se guardan fuera del repositorio en `~/Library/Application Support/CBME/artist-network/registry.sqlite3`. No se publican perfiles ni se envían correos automáticamente.

## Flujo

1. La revisión periódica consulta Gmail desde el último punto de control con un margen de 48 horas. Recorre todas las páginas y conserva los identificadores de los mensajes procesados.
2. Se distinguen las propuestas espontáneas de las respuestas a solicitudes de fecha concreta, las conversaciones con clientes y la publicidad. Los casos dudosos quedan para revisión.
3. Las propuestas se registran por correo electrónico normalizado. Se revisan los mensajes enviados y borradores del hilo antes de crear un borrador de respuesta. Un reintento recupera el borrador existente.
4. El usuario revisa y envía los borradores en Gmail. La aprobación de un artista para presupuestos es independiente del envío.
5. Antes de ofrecerlo, el usuario confirma formatos, zona, condiciones y descripción para clientes. La disponibilidad y el precio de cada evento se confirman por separado.

## Uso local

Desde la raíz del proyecto, ejecutar `python3 scripts/artist_network/registry.py` seguido de uno de estos comandos.

| Comando | Resultado |
| --- | --- |
| `list` | Lista privada de artistas y estado |
| `show correo` | Ficha y referencias a los mensajes |
| `update correo` | Actualiza campos desde un objeto JSON por entrada estándar |
| `review correo approve` | Aprueba la ficha tras revisión humana |
| `review correo decline` | Descarta la ficha |
| `review correo reopen` | Reabre la revisión |
| `catalog` | Exporta las fichas aprobadas para uso interno |
| `offer correo` | Prepara descripción y precio para cliente de una ficha aprobada |
| `permission correo granted --evidence referencia` | Registra un permiso de publicación confirmado |
| `permission correo denied --evidence referencia` | Registra una negativa |
| `profile-draft correo` | Genera título, descripción y ruta sugerida de un perfil sin publicar |
| `referral add correo incoming referencia received` | Registra una recomendación recibida |
| `referral add correo outgoing referencia received` | Registra una recomendación enviada |
| `referral list` | Lista las recomendaciones y sus estados |
| `referral stage id won` | Marca una reserva confirmada. También admite `in_progress` y `lost` |

Para aprobar se requieren nombre, formatos, zona, condiciones de precio y descripción para clientes. `client_price` es opcional y debe incluir solo un precio autorizado para comunicar. Cambiar una ficha aprobada devuelve su estado a revisión. El texto de `offer` se puede incorporar a un presupuesto tras confirmar la disponibilidad.

## Consulta desde presupuestos

Ejecutar `python3 scripts/artist_network/registry.py export-file` para crear el archivo privado `catalog-import.json` junto a la base. Si ya existe, usar `export-file --replace` para sustituir esa exportación. No incluir el archivo en Git.

En el editor autenticado, abrir **Consultar artistas colaboradores**, seleccionar el archivo en **Importar fichas del registro privado** y pulsar **Importar fichas nuevas**. Las fichas importadas quedan pendientes de revisión. Para incorporar cambios del registro local a fichas ya existentes, activar expresamente la opción de actualizar datos privados. Los cambios devuelven la ficha a revisión y conservan la descripción y el precio para cliente. Las modificaciones manuales de datos privados en el editor pueden ser reemplazadas al actualizar desde el registro.

Revisar cada ficha, completar los datos necesarios y guardar el estado aprobado. Después, introducir el precio de venta del evento y añadir la partida. El precio orientativo es informativo. La partida no incluye el contacto ni las notas privadas. La disponibilidad se confirma para cada evento.

La revisión diaria actualiza el archivo privado de exportación. La importación requiere acceso administrativo a Firestore y las reglas de `firestore.rules` desplegadas en la base `cbme-quotes`. La actualización desde el registro al editor es manual. Las ediciones del editor no se devuelven al registro local.

Los comandos `ingest`, `resolve`, `seen`, `mark` y `checkpoint` mantienen el registro de procesamiento. `resolve` acepta por entrada estándar una decisión final para un mensaje previamente marcado como dudoso. La revisión humana debe decidir su clasificación. `mark` registra identificadores de borradores o envíos comprobados en Gmail.

El registro contiene datos privados. Mantener sus copias fuera del repositorio y limitar su acceso al usuario de macOS. El programa restringe los permisos del archivo a ese usuario.

Las referencias pueden ser identificadores internos de evento o de hilo de Gmail. Evitar nombres y datos de clientes. Registrar permisos de publicación solo cuando exista evidencia explícita. El permiso guardado no publica ninguna página. Para valorar el SEO, preparar perfiles originales con autorización y enlaces pertinentes para lectores. Medir visitas y consultas atribuibles a cada perfil.

Para generar un perfil, la ficha debe estar aprobada, tener permiso de publicación y contener `public_description` revisada. El resultado se revisa antes de incorporarlo manualmente al sitio. La ruta sugerida requiere comprobar que no exista ya.

## Verificación

Con Python 3.9 o posterior, ejecutar `sh scripts/artist_network/verify.sh`. El script es el contrato de verificación del registro. Las pruebas usan bases temporales y datos ficticios. Cubren deduplicación, reclasificación, permisos, cambios de ficha, recomendaciones y aprobación. La conexión con Gmail se verifica por separado mediante la lectura del hilo y la comprobación del borrador.
