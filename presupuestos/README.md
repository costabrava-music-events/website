# Sistema de pressupostos CBME

Accede al editor desde el sitio publicado. El acceso se realiza con Google y
solo permite la cuenta administradora configurada en Firebase.

- `data.js`: catàleg de preus, plantilles, IVA, paga i senyal i dades de l'empresa.
- `index.html`: editor i vista previa.
- `styles.css`: disseny de pantalla i impressio.
- `app.js`: editor, borrador local y guardado del histórico en Firestore.
- `../firestore.rules`: acceso privado y validación de los presupuestos.
- **Consultar artistas colaboradores** permite buscar fichas privadas, revisarlas y añadir una partida con un precio confirmado para el evento. La importación desde el registro se explica en `../docs/artist-network.md`.

## Borrador local e histórico

El panel de presupuestos guardados empieza plegado. Su control permite abrirlo y cerrarlo sin cambiar el presupuesto en curso.

- El borrador local se carga después de confirmar el usuario de Google y se guarda en una clave separada por su UID.
- Cada borrador local caduca tras 30 días sin volver a guardarlo o abrirlo. El histórico de Firestore conserva sus propias reglas y no se elimina al descartar el borrador local.
- Si existe un borrador antiguo en `localStorage` con la clave `cbme-quote`, la herramienta espera a que el usuario autenticado elija importarlo a su cuenta o descartarlo. Si ya hay otro borrador de esa cuenta, lo conserva como copia intercambiable antes de importar.
- El formato antiguo no guardaba fecha de creación; por eso se mantiene hasta que el usuario lo importa o lo descarta, en vez de eliminarlo automáticamente sin poder saber su antigüedad.
- `Descartar borrador local` requiere confirmación y solo reinicia el borrador del dispositivo. No borra presupuestos del histórico.

Flux recomanat:

1. Tria una plantilla.
2. Omple dades de client i event.
3. Afegeix, edita o elimina partides.
4. Revisa condicións.
5. Pulsa `Guardar` para crear una versión en el histórico.
6. Abre cualquier presupuesto guardado para editarlo; cada guardado conserva
   una versión anterior.
7. Pulsa `Imprimir / PDF` y guarda el documento como PDF.

Els preus inicials venen dels pressupostos de referencia aportats i s'han deixat com a base editable.
