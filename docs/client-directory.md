# Directorio privado de clientes

El editor de presupuestos consulta la colección privada `clientContacts` de la base Firestore `cbme-quotes`. Las fichas se vinculan a presupuestos mediante `clientId` para el cliente principal y `clientIds` para los contactos vinculados. Los identificadores de correo y teléfono normalizados se guardan en `clientIdentityKeys` para resolver coincidencias sin duplicar fichas. Un teléfono compartido o dos identificadores que apuntan a fichas diferentes requieren revisión.

## Presupuestos

Al guardar un presupuesto, el editor busca la ficha por correo o teléfono y la vincula o crea una nueva. Si solo hay nombre y existen coincidencias, se debe elegir la ficha correcta para evitar unir homónimos. Una ficha puede guardarse con solo nombre. Las versiones del presupuesto conservan el vínculo. Si faltan identificadores, el presupuesto puede guardarse sin ficha y el editor lo indica. La consulta de clientes permite seleccionar una ficha, editar sus datos y revisar sus presupuestos anteriores. Se pueden añadir contactos internos adicionales al presupuesto. Sus datos no aparecen en la vista previa ni en el PDF.

El estado comercial y los permisos para marketing se gestionan por separado. Guardar o enviar un presupuesto no concede permiso para campañas. Las exportaciones se limitan a contactos con autorización documentada y sin baja.

## Consultas recibidas por correo

La tarea local de CBME revisa Gmail periódicamente junto con la tarea de artistas. La revisión de clientes es independiente y utiliza un punto de control propio. La integración de Gmail identifica solicitudes reales de clientes, incluidos mensajes de formularios con datos de contacto explícitos. Las propuestas de proveedores, publicidad y conversaciones ambiguas no se convierten en clientes automáticamente.

Para cada solicitud clara, el asistente envía los datos mínimos al programa de entrada. Este resuelve o crea la ficha en Firestore y registra una referencia al mensaje. Los conflictos quedan pendientes de revisión. No copia el cuerpo completo ni envía correos. Los reintentos del mismo mensaje son idempotentes. El punto de control solo avanza cuando se han procesado todas las páginas y los errores se han resuelto.

La ejecución necesita el equipo local disponible, acceso de Gmail y una cuenta de Google Cloud con permisos sobre la base. El programa utiliza la sesión existente de `gcloud` y nunca guarda tokens. Una sesión caducada o un error de acceso debe notificarse y reintentarse sin avanzar el punto de control. La cuenta se configura con `CBME_GCLOUD_ACCOUNT` o en `config.json` dentro del directorio privado del punto de control. El archivo debe pertenecer al usuario y tener permisos 0600. Solo contiene el identificador de cuenta en la clave `gcloudAccount`, sin credenciales.

## Privacidad y operación

Las reglas de Firestore restringen el acceso a administradores verificados. Los datos personales y las exportaciones deben permanecer privados. Una consulta o un presupuesto no constituye por sí solo autorización para marketing. Registra el origen y la fecha de cualquier autorización o baja. No incluyas datos reales en pruebas o en Git.

La importación histórica se revisa antes de aplicar cambios. La opción de simulación no escribe datos. Las reglas y la interfaz requieren su publicación autorizada para estar disponibles en el sitio. El acceso del programa mediante Google Cloud IAM se controla por separado.

## Comandos de operación

Desde la raíz del proyecto, la simulación del histórico se ejecuta con:

```sh
python3 scripts/client_directory/intake.py import-quotes
```

El resultado incluye los identificadores de los presupuestos que requieren revisión. Para limitar la simulación, añade `--quote-id ID`. Tras revisar el resultado y autorizar la importación, `import-quotes --apply` crea los vínculos y una nueva versión de cada presupuesto. La operación es repetible y conserva las versiones anteriores.

El punto de control local se consulta con `python3 scripts/client_directory/intake.py checkpoint`. La tarea diaria lo avanza al terminar una revisión completa. Los conflictos se pueden consultar en la bandeja del directorio o mediante `python3 scripts/client_directory/intake.py list-reviews`. La resolución explícita vincula el mensaje a una ficha existente, sin cambiar sus datos de contacto ni sus permisos:

```sh
printf '%s' '{"messageId":"ID_GMAIL","clientId":"ID_FICHA"}' | python3 scripts/client_directory/intake.py resolve-review
```

Consulta los datos y selecciona la ficha correcta antes de resolver. El comando requiere acceso autorizado a la base y su salida contiene información personal. El editor y las reglas de Firestore necesitan publicarse para que la bandeja esté disponible en el sitio.

## Verificación local

Con Node 22, Python 3 y las dependencias del proyecto instaladas, ejecuta `~/.codex/bin/engstack verify --root "$PWD" --execute` o las comprobaciones individuales de `.engstack/project.json`. Las pruebas de navegador requieren Chromium de Playwright y utilizan datos simulados.

Para las pruebas de reglas e integración, inicia el emulador de Firestore en bucle local con el proyecto de prueba `demo-cbme` y `firestore.rules`. Con el emulador en el puerto 18763, ejecuta desde la raíz:

```sh
FIRESTORE_EMULATOR_HOST=127.0.0.1:18763 node --test scripts/client_directory/client-directory.rules.test.mjs presupuestos/artist-catalog.rules.test.mjs
FIRESTORE_EMULATOR_HOST=127.0.0.1:18763 python3 -m unittest discover -s scripts/client_directory -p 'test_*.py'
```

Estas pruebas crean datos sintéticos en el emulador. Sin esa variable, la prueba de integración con Firestore se omite. Detén el emulador al terminar.
