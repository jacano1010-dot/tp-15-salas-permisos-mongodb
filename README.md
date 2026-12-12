# TP 15 - Reservas con permisos y formularios protegidos

**Módulo 3 - Desarrollo Back-end con Node.js**

Continuación del TP 14 terminado. Se conserva la entidad *Reserva*, el CRUD web y de API, la búsqueda por estudiante, el filtro por sala, el orden, la paginación, las cuentas y las sesiones en MongoDB. Se agrega la propiedad de cada reserva, la lectura privada de la cuenta creadora, el token CSRF en las dos interfaces, un límite compartido de intentos de login y cabeceras de seguridad con Helmet.

Las consultas siguen siendo públicas. Escribir, editar o eliminar una reserva requiere sesión y, además, ser la cuenta que la creó.

## 1. Preparación

```bash
npm ci
npm run check
node --env-file=.env scripts/comprobar-conexion.js
node --env-file=.env scripts/crear-datos-practica.js
node --env-file=.env src/index.js
```

Resultado esperado: `Conexión a MongoDB Atlas establecida correctamente.` y `Servidor ejecutándose en http://localhost:3000`.

- Base: `reservas_salas_u15`, colecciones `reservas`, `usuarios` y `sesiones`. No se borra ni se modifica ninguna base anterior.
- Dependencia nueva, fijada exacta: `helmet@9.0.0`. Se conservan `bcryptjs@3.0.3`, `express-session@1.18.2`, `connect-mongo@5.1.0`, `mongoose`, `express` y el resto de TP 14.
- El límite de intentos no usa una biblioteca extra: está en `src/middleware/limite-ingreso.js` para poder compartir el mismo contador entre el login web y el de la API.
- `.env.example` tiene marcadores y `SESSION_SECRET=` vacío. El `.env` es privado y no se entrega.
- `SESSION_SECRET` es aleatorio, de al menos 32 caracteres, y se mantiene estable entre reinicios. Sin él el servidor no arranca.
- `NODE_ENV=development` en local: la cookie viaja por HTTP, sin el atributo `Secure`, y Helmet no fuerza HTTPS. En producción `secure` pasa a `true` y Helmet activa HSTS.
- El almacén de sesiones sigue usando `mongoose.connection.getClient()`, la conexión ya abierta por `src/index.js`. No hay `MemoryStore` ni una segunda conexión.
- Se agregó `Reserva.init()` junto a `Usuario.init()` para que el índice de `propietario` quede creado antes de atender solicitudes.

### Contenido verificable de `.env.example`

Este es el contenido exacto del archivo incluido en el repositorio. Solo tiene marcadores, sin secretos reales:

```dotenv
PORT=3000
NODE_ENV=development
MONGODB_URI=mongodb+srv://USUARIO:CLAVE@HOST/reservas_salas_u15?retryWrites=true&w=majority
SESSION_SECRET=
```

`PORT` y `NODE_ENV` son valores de desarrollo. `MONGODB_URI` usa marcadores para usuario, clave y host. `SESSION_SECRET` queda vacío a propósito: cada persona genera el suyo en su `.env` privado.

Si Atlas responde *Could not connect to any servers*, revisá la IP autorizada en *Network Access*. Se conservan los resolutores DNS de clase (`8.8.8.8` y `1.1.1.1`) en `src/config/base-datos.js`.

## 2. Regla de propiedad

El modelo `Reserva` incorpora:

```js
propietario: {
  type: mongoose.Schema.Types.ObjectId,
  ref: "Usuario",
  required: true,
  index: true,
}
```

- **Alta:** el servicio `crear` recibe `usuarioId` desde `req.session.usuario.id`. El validador nunca copia un campo `propietario` enviado por el cliente, así que un valor inyectado en el JSON o en el formulario se descarta. La identidad siempre sale de la sesión.
- **Autorización común:** `comprobarPropiedad(id, usuarioId)` vive en `src/servicios/reservas.js` y la usan la web y la API. Distingue `401` sin sesión, `404` si la reserva no existe y `403` si existe pero es de otra cuenta.
- **PUT:** conserva `propietario`; el reemplazo se ejecuta con `findOneAndReplace({ _id, propietario }, ...)`.
- **PATCH:** los campos editables son solo `personas` y `estado`. `propietario` no está permitido y el filtro vuelve a incluir `{ _id, propietario }`.
- **DELETE:** `deleteOne({ _id, propietario })`. Si la reserva ya no existe, responde `404`.
- **Formularios web:** los GET de edición, estado y eliminación, y todos sus POST, exigen sesión y después comprueban propiedad. Entrar por URL directa a la edición de otra cuenta devuelve la página `403`, aunque el botón no se muestre.
- **Vistas:** los enlaces de escritura se muestran solo con `usuario && usuario.id === reserva.propietario`. El listado público y el detalle sin sesión no muestran acciones.

### Reservas antiguas sin propietario

Si una base conserva documentos creados antes de esta unidad, `propietario` puede faltar. Esos registros:

- se siguen listando y consultando (`propietario` se devuelve como `null`);
- muestran un aviso en el detalle;
- no se asignan automáticamente a la cuenta activa;
- no se pueden editar ni eliminar: la comprobación responde `403`.

`scripts/crear-datos-practica.js` crea un registro histórico ficticio sin `propietario` para poder demostrar este caso. Lo inserta directo en la colección para omitir la validación `required`, sin tocar ninguna base anterior.

## 3. Lectura privada de la cuenta creadora

Rutas nuevas, siempre con sesión:

| Función | Web | API |
| ------- | --- | --- |
| Cuenta creadora | GET `/reservas/:id/autor` | GET `/api/reservas/:id/autor` |

El servicio `obtenerAutor` primero comprueba propiedad y después consulta con:

```js
Reserva.findOne({ _id: id, propietario: usuarioId })
  .populate("propietario", "email")
  .lean();
```

`populate` reemplaza el ObjectId guardado en `propietario` por el documento de `usuarios` relacionado, pero **solo trae el campo `email`**. El `claveHash` no se selecciona. Si la cuenta relacionada ya no existe, `populate` deja `propietario` en `null`: el servicio devuelve `null` y la vista muestra “Cuenta no disponible”, sin romper la plantilla.

El email de la cuenta aparece **solo** en esta lectura privada del propietario. Ni el listado web, ni el listado de la API, ni el detalle público muestran el email de la cuenta ni el hash. El campo `email` de cada reserva es el contacto del estudiante cargado en TP 13, no el email de la cuenta.

## 4. Cookie y token CSRF, paso a paso

El token es un texto aleatorio de 32 bytes (64 caracteres hexadecimales) guardado en la sesión. Se compara con `timingSafeEqual`. En web viaja en un campo oculto `_csrf`; en API viaja en el encabezado `X-CSRF-Token`.

Secuencia de una escritura en API:

1. `GET /api/auth/csrf` crea la sesión si no existe, guarda el token y devuelve `{ "csrfToken": "..." }`. El cliente conserva la cookie.
2. `POST /api/auth/registro` o `POST /api/auth/login` envían el token en `X-CSRF-Token`. Sin token o con uno anterior responden `403`.
3. El login exitoso regenera la sesión (`req.session.regenerate`), guarda el usuario y **crea un token nuevo**. El token anterior deja de servir.
4. El cliente vuelve a pedir `GET /api/auth/csrf` y guarda el token de la sesión nueva.
5. Las escrituras (`POST`, `PUT`, `PATCH`, `DELETE`) envían cookie + `X-CSRF-Token`. La cookie ubica la sesión; el token demuestra que el formulario fue preparado por el servidor.
6. El logout destruye la sesión y borra la cookie. Para volver a escribir hay que pedir otro token; el anterior ya no existe.

Secuencia en web:

1. Cada GET que renderiza un formulario recibe `res.locals.csrfToken` desde `prepararCsrf`.
2. El formulario incluye `<input type="hidden" name="_csrf" value="...">`.
3. `verificarCsrf` compara el campo con el token de la sesión **antes** de los validadores del recurso y elimina `_csrf` del cuerpo para que no llegue a ellos.
4. El login y el logout renuevan o destruyen la sesión; la página siguiente entrega el token correspondiente.

El token no se registra en logs ni se incluye en las evidencias.

## 5. Límite de intentos y Helmet

### Límite compartido

`src/middleware/limite-ingreso.js` mantiene un `Map` en memoria con la cantidad de fallos por IP:

- ventana de **15 minutos**;
- **5 fallos** permitidos;
- desde el **sexto** intento responde `429` con `Retry-After` en segundos;
- un login exitoso limpia el contador de esa IP;
- el mismo contador lo usan el login web y el de la API, porque ambos controladores llaman a las mismas funciones.

Aclaraciones que pide el enunciado:

- El contador **está en memoria**. Si el proceso se reinicia, vuelve a cero.
- **No es el almacén de sesiones**: las sesiones siguen en MongoDB y sobreviven al reinicio.
- Varias personas pueden compartir una misma IP (por ejemplo, una red escolar o una salida a Internet compartida), así que el límite es por IP y no por cuenta. Sirve para aprender el control, no es una política completa contra abuso.

### Helmet

Se aplica `helmet()` en `src/app.js` con dos ajustes para desarrollo local:

- `upgrade-insecure-requests` se desactiva en desarrollo para que `http://localhost:3000` no intente saltar a HTTPS;
- `strictTransportSecurity` (HSTS) se activa solo en producción.

La política de contenido (CSP) resultante permite el CSS local, los scripts locales y la hoja de Google Fonts que ya usaba el proyecto (`style-src` y `font-src` con `https:`). No se usan scripts inline, así que `script-src 'self'` no rompe ninguna página. Los formularios siguen funcionando porque `form-action 'self'` permite los POST a la misma aplicación.

Cabeceras observadas en desarrollo: `Content-Security-Policy`, `X-Content-Type-Options: nosniff`, `X-Frame-Options: SAMEORIGIN` y `Referrer-Policy: no-referrer`. En desarrollo no aparece `Strict-Transport-Security`.

## 6. Datos de práctica

Se registraron dos cuentas ficticias y se cargaron cuatro reservas permanentes, dos por cuenta, más dos descartables para las pruebas de eliminación y un registro histórico sin propietario:

| Estudiante | Cuenta creadora | Sala | Fecha | Turno | Personas |
| ---------- | --------------- | ---- | ----- | ----- | -------- |
| Ana Alba | ana15@example.com | Sala Norte | 2026-12-15 | Mañana | 2 |
| Ana Berta | ana15@example.com | Sala Sur | 2026-12-15 | Tarde | 3 |
| Ana Descartable | ana15@example.com | Sala Multimedia | 2026-12-16 | Noche | 1 |
| Bruno Ejemplo | bruno15@example.com | Sala Norte | 2026-12-15 | Mañana | 4 |
| Bruno Segundo | bruno15@example.com | Sala Sur | 2026-12-15 | Noche | 2 |
| Bruno Descartable | bruno15@example.com | Sala Multimedia | 2026-12-16 | Tarde | 1 |
| Reserva Histórica | *(sin propietario)* | Sala Multimedia | 2026-12-10 | Mañana | 2 |

`scripts/crear-datos-practica.js` es idempotente: busca por estudiante, email y propietario, y no borra documentos. Las cuentas deben existir antes; el script no escribe contraseñas ni crea usuarios con credenciales en el repositorio. Las claves usadas en las pruebas son ficticias y no se publican.

Las filas “Descartable” son las que se eliminan al probar `DELETE` y el POST web de eliminación. Si se vuelve a ejecutar el script, se recrean solo si faltan.

## 7. Rutas

| Función | Web | API |
| ------- | --- | --- |
| Registro | GET y POST `/auth/registro` | POST `/api/auth/registro` |
| Login | GET y POST `/auth/login` | POST `/api/auth/login` |
| Token CSRF | Campo oculto en los formularios | GET `/api/auth/csrf` |
| Estado de sesión | Email y acciones en la navegación | GET `/api/auth/sesion` |
| Logout | POST `/auth/salir` | POST `/api/auth/salir` |
| Consultas públicas | GET `/reservas` con criterios | GET `/api/reservas/consulta` con criterios |
| Detalle público | GET `/reservas/:id` | GET `/api/reservas/:id` |
| Lectura privada del autor | GET `/reservas/:id/autor` | GET `/api/reservas/:id/autor` |
| Escrituras | POST de alta, edición, estado y eliminación | POST, PUT, PATCH y DELETE |

La API conserva sus verbos. La web conserva los POST de las unidades 11 y 12; no se agregó `method-override` ni se cambió el flujo de formularios.

## 8. Estados y respuestas

| Situación | API | Web |
| --------- | --- | --- |
| Sin sesión | `401` JSON | `303` a `/auth/login` |
| Sesión de otra cuenta | `403` JSON | Página `403` |
| Token ausente, inválido o anterior al login | `403` JSON | Página `403` con el aviso de volver a abrir el formulario |
| Entrada inválida (cuerpo o ID) | `400` JSON | `400` con el formulario y los errores |
| Reserva inexistente | `404` JSON | `404` |
| Demasiados fallos de login | `429` + `Retry-After` | `429` + `Retry-After` |

El alta correcta en API responde `201` y `Location`; en web redirige con `302` al listado, como en TP 12. La edición, el cambio de estado y la eliminación web responden `303` después de completarse.

## 9. Matriz de comprobaciones

En Postman usar `http://localhost:3000`, *Authorization: No Auth*, el administrador de cookies habilitado y un entorno con `baseUrl`, `csrfToken` e `idReserva`. Para ver el `303` original, desactivar *Automatically follow redirects*.

| N.º | Cliente | Acción | Resultado esperado |
| --- | ------- | ------ | ------------------ |
| 1 | API | `GET /api/auth/csrf` | `200` con `csrfToken` y cookie de sesión |
| 2 | API | `POST /api/auth/registro` sin token / con token | `403` / `201` solo con `id` y `email` |
| 3 | API | Repetir el registro del mismo email | `409` |
| 4 | API | `POST /api/auth/login` sin token / con clave incorrecta / correcto | `403` / `401` / `200` con cookie |
| 5 | API | Volver a `GET /api/auth/csrf` después del login | Token distinto del anterior |
| 6 | API | `POST /api/reservas` con token y un `propietario` ajeno inyectado | `201`; el dueño guardado es el de la sesión |
| 7 | API | PUT, PATCH y DELETE propios con token | `200`, `200` y `204` |
| 8 | API | PUT, PATCH y DELETE sobre una reserva de la otra cuenta | `403` en los tres; los datos no cambian |
| 9 | API | PATCH propio sin token / con el token anterior al login | `403` / `403`, sin escritura |
| 10 | API | DELETE repetido sobre la descartable ya borrada | `404` |
| 11 | API | `GET /api/reservas/:id/autor` propio / ajeno | `200` con email / `403` |
| 12 | API | Escrituras sin cookie, usando un token anónimo | `401` antes de mirar el token |
| 13 | API | ID mal formado / ID válido inexistente | `400` / `404` |
| 14 | Web | Visitar `/reservas/nueva`, `/editar`, `/estado`, `/eliminar`, `/autor` sin sesión | `303` a `/auth/login` |
| 15 | Web | Login sin `_csrf` / con `_csrf` | `403` / `303` a `/reservas` |
| 16 | Web | POST de edición, estado o eliminación sobre una reserva ajena | `403`; los datos no cambian |
| 17 | Web | POST propio de alta, edición, estado y eliminación | Redirección y cambio visible |
| 18 | Web | POST propio sin `_csrf` | `403`; la reserva sigue igual |
| 19 | Ambos | Listado y detalle sin sesión | `200`; sin enlaces de escritura ni email de cuenta |
| 20 | Web y API | Reserva histórica sin propietario: consultar y luego editar | `200` consultable; `403` al editar o eliminar |
| 21 | API | Cinco fallos de login y sexto intento | `401` en los cinco; `429` con `Retry-After` en el sexto |
| 22 | Web | Login correcto desde la misma IP después de los fallos | `429` también en la entrada web: el contador es compartido |
| 23 | Ambos | Pedir `/` y `/css/estilos.css` | `200`; cabeceras de Helmet y CSS servido |
| 24 | Ambos | Buscar, filtrar, ordenar y paginar sin sesión | Mismos totales y páginas que TP 14 |

Las comprobaciones técnicas de esta tabla están registradas en `evidencias/REGISTRO-TP15.md`. La revisión final en navegador y con `curl` la repitió el estudiante el 10/12/2026; los resultados observados están en la sección 12 de ese registro.

### Matriz trazable y reproducible

La tabla anterior es el resumen de casos. La versión completa, con **resultado observado** y **verificación posterior** caso por caso, está en [`evidencias/MATRIZ-TP15.md`](evidencias/MATRIZ-TP15.md). Se genera con un script que no imprime tokens, cookies ni contraseñas:

```bash
node --env-file=.env scripts/crear-datos-practica.js
node --env-file=.env src/index.js          # en otra terminal
ANA_CLAVE='...' BRUNO_CLAVE='...' bash scripts/pruebas-matriz-tp15.sh
```

Las claves de las cuentas ficticias se pasan por entorno y no se versionan; reemplazá `...` por las claves de práctica. La corrida del 11/12/2026 sobre `reservas_salas_u15` dio **89 de 89 comprobaciones con el resultado esperado**. El script también verifica que los entregables declarados estén presentes y que el `.env` privado no esté versionado.

## 10. Dependencias y `npm audit`

`npm audit` informa avisos en dependencias transitivas y directas de la versión de Mongoose/MongoDB que ya usaba el TP 14:

| Paquete | Severidad | Origen |
| ------- | --------- | ------ |
| `mongodb` | crítica | Validador SRV y respuestas de timeout del driver |
| `mongoose` | crítica | Depende del driver y acumula avisos de `sanitizeFilter`/`sanitizeProjection` |
| `connect-mongo` | crítica | Depende del driver |
| `body-parser` | alta | Dependencia transitiva de Express |
| `qs` | moderada | Dependencia transitiva de Express |

El arreglo de los avisos críticos exige `connect-mongo@6` y una versión mayor de Mongoose, es decir, un cambio incompatible. Según el enunciado, **no se aplicaron cambios incompatibles automáticamente**. Queda registrado como deuda técnica para una actualización coordinada, fuera del alcance de esta unidad. No se modificó la conexión a Atlas ni el esquema para “tapar” el aviso.

## 11. Entregables incluidos

Repositorio de GitHub con commits propios. Esta es la lista de lo que está efectivamente versionado, no solo descrito:

| Entregable | Ubicación | Comprobación |
| --- | --- | --- |
| Código del servidor | `src/` (`app.js`, `index.js`, `config/`, `controladores/`, `middleware/`, `modelos/`, `rutas/`, `servicios/`) | Carpetas y archivos presentes |
| Vistas EJS | `views/` (`auth/`, `reservas/`, `layouts/main.ejs`, `error.ejs`, `inicio.ejs`, `no-encontrado.ejs`, `sin-permiso.ejs`) | Archivos presentes |
| Estáticos | `public/css/estilos.css`, `public/img/TorosGym.png` | Archivos presentes |
| Manifiesto y lockfile | `package.json`, `package-lock.json` | Archivos presentes |
| Configuración de ejemplo | `.env.example` en la raíz | Solo marcadores; `SESSION_SECRET=` vacío |
| Scripts | `scripts/comprobar-conexion.js`, `crear-datos-practica.js`, `crear-reserva.js`, `listar-reservas.js`, `pruebas-matriz-tp15.sh` | Archivos presentes |
| Documentación | `README.md` | Este archivo |
| Evidencias | `evidencias/REGISTRO-TP11.md` a `REGISTRO-TP15.md`, `evidencias/MATRIZ-TP15.md`, `evidencias/tp10/*.png` | Archivos presentes |
| Configuración de estilo y Git | `.prettierrc`, `eslint.config.js`, `.gitignore` | Archivos presentes |

El análisis estático de la devolución omitió `.env.example` por considerarlo “archivo sensible”. **No falta**: está en la raíz del repositorio y su contenido exacto, sin secretos, se reproduce en la sección 1. La matriz de comprobaciones también lo verifica ([1]–[16]).

No se incluyen `.env`, `node_modules`, `.git`, credenciales, contraseñas reales, cookies, tokens ni hashes. No se entrega ZIP en lugar del enlace.
