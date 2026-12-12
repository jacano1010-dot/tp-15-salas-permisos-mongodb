# Registro de verificaciones - TP 15

Fecha: 10/12/2026. Base real `reservas_salas_u15`. Datos ficticios. No se muestran contraseñas, cookies, tokens, hashes ni la URI privada de Atlas.

## 1. Preparación

1. Se copió `tp-14-salas-sesiones-mongodb` a `tp-15-salas-permisos-mongodb`, sin `.env`, `.git`, `node_modules` ni `.qodo`.
2. Se actualizaron `package.json`, `package-lock.json`, `.env.example` y el `.env` privado: base `reservas_salas_u15`, `NODE_ENV=development` y un `SESSION_SECRET` nuevo.
3. Se instaló con versión exacta `helmet@9.0.0`. No se agregó `express-rate-limit`: el límite compartido vive en `src/middleware/limite-ingreso.js` para que web y API usen el mismo contador.
4. `npm run format` y `npm run check` terminaron sin errores.
5. Arranque real:

```text
Conexión a MongoDB Atlas establecida correctamente.
Servidor ejecutándose en http://localhost:3000
```

La base del TP 14 y las anteriores no se tocaron.

## 2. Modelo y propiedad

- `Reserva` tiene `propietario` obligatorio, `ref: "Usuario"` e índice.
- `scripts/crear-datos-practica.js` cargó cuatro reservas permanentes, dos por cuenta, dos descartables y un registro histórico sin propietario.
- Total final de la colección: **7** documentos.
- En el alta de Ana se envió a propósito `"propietario": "<id de Bruno>"`. La respuesta `201` guardó como propietario el id de **Ana**, el de la sesión. El campo enviado por el cliente fue descartado.

## 3. Token CSRF en API

```text
GET  /api/auth/csrf                         -> 200, token de 64 caracteres y cookie
POST /api/auth/registro sin token           -> 403, sin cuenta creada
POST /api/auth/registro con token (Ana)     -> 201, solo id y email
POST /api/auth/registro con token (Bruno)   -> 201, solo id y email
POST /api/auth/registro repetido            -> 409
POST /api/auth/login sin token              -> 403
POST /api/auth/login con clave incorrecta   -> 401
POST /api/auth/login correcto               -> 200, usuario y cookie
GET  /api/auth/csrf tras el login           -> token distinto del anterior
GET  /api/auth/sesion con cookie            -> 200
GET  /api/auth/sesion sin cookie            -> 401
POST /api/auth/salir con token              -> 204
GET  /api/auth/sesion tras salir            -> 401
GET  /api/auth/csrf tras salir              -> token distinto del anterior
```

## 4. Operaciones propias y ajenas en API

Con Bruno autenticado y una reserva real de Ana:

```text
PUT    /api/reservas/ID_DE_ANA -> 403
PATCH  /api/reservas/ID_DE_ANA -> 403
DELETE /api/reservas/ID_DE_ANA -> 403
GET    /api/reservas/ID_DE_ANA -> 200 y datos intactos:
         Ana Alba, 2 personas, pendiente, propietario de Ana
GET    /api/reservas/ID_DE_ANA/autor -> 403
```

Con Bruno sobre su propia reserva:

```text
PUT    /api/reservas/ID_DE_BRUNO -> 200, propietario conservado
PATCH  /api/reservas/ID_DE_BRUNO -> 200, personas 5, propietario conservado
DELETE /api/reservas/DESCARTABLE_DE_BRUNO -> 204
DELETE repetido                            -> 404
GET    /api/reservas/ID_DE_BRUNO/autor     -> 200 con el email de la cuenta
```

Token ausente y token viejo:

```text
PATCH propio sin X-CSRF-Token                  -> 403
PATCH propio con el token anterior al login    -> 403
```

Escrituras anónimas con token de una sesión anónima:

```text
POST   /api/reservas -> 401
DELETE /api/reservas/ID_DE_BRUNO -> 401
```

Entrada inválida y registro inexistente:

```text
PUT   propio con cuerpo incompleto          -> 400
PATCH con ID válido inexistente             -> 404
```

## 5. Listados y lectura privada

```text
GET /api/reservas/consulta?limite=20 -> 200, total 7
Contiene claveHash                   -> no
Contiene email de las cuentas        -> no
GET /reservas pública                -> 0 enlaces de edición
GET /reservas con sesión de Ana      -> 3 enlaces de edición: sus 3 reservas
Email de Bruno en la página de Ana   -> no
```

La lectura privada del autor devolvió `200` solo para el propietario y mostró el email de la cuenta en la página EJS. El listado y el detalle nunca mostraron ese email ni el hash.

## 6. Formularios web y CSRF

```text
GET  /auth/login sin token en el POST  -> 403
GET  /auth/login con token             -> 303 a /reservas
GET  /reservas/nueva con sesión        -> 200, campo _csrf presente
POST /reservas con _csrf (Ana)         -> 302 a /reservas, dueño Ana
GET  /reservas/ID_DE_ANA con sesión    -> acciones visibles solo para Ana
GET  /reservas/ID_DE_ANA sin sesión    -> sin acciones
GET  /reservas/ID_DE_ANA/autor con Ana -> 200 con el email de la cuenta
GET  /reservas/ID_DE_ANA/autor sin sesión -> 303 a /auth/login
```

Con Bruno autenticado, sobre la reserva de Ana:

```text
GET  /reservas/ID_DE_ANA/editar   -> 403
GET  /reservas/ID_DE_ANA/estado   -> 403
GET  /reservas/ID_DE_ANA/eliminar -> 403
GET  /reservas/ID_DE_ANA/autor    -> 403
POST /reservas/ID_DE_ANA/editar   -> 403 y datos intactos
POST /reservas propio sin _csrf   -> 403 y datos intactos
```

Con Ana sobre su propia reserva:

```text
POST /reservas/ID_DE_ANA/editar -> 303, cambios visibles
POST /reservas/ID_DE_ANA/estado -> 303, estado visible
POST /reservas/ID_DE_ANA/eliminar sin _csrf -> 403, la reserva sigue existiendo
POST /reservas/ID_DE_ANA/eliminar con _csrf -> 303
Repetir el POST de eliminación            -> 404
```

## 7. Límite compartido de intentos

Cinco fallos consecutivos de login por API desde la misma IP:

```text
Intento 1 -> 401
Intento 2 -> 401
Intento 3 -> 401
Intento 4 -> 401
Intento 5 -> 401
Intento 6 -> 429
Retry-After: 899
```

En el sexto intento el cuerpo JSON fue `{"error":"Demasiados intentos fallidos. Esperá unos minutos antes de volver a probar."}`. Un login web correcto desde la misma IP también respondió `429` con `Retry-After`: el contador es compartido por las dos entradas.

El contador está en memoria y se reinicia con el proceso. Las sesiones, en cambio, siguen en MongoDB.

## 8. Helmet

Respuesta de `GET /` en desarrollo:

```text
Content-Security-Policy: default-src 'self'; base-uri 'self'; font-src 'self' https: data:;
  form-action 'self'; frame-ancestors 'self'; img-src 'self' data:; object-src 'none';
  script-src 'self'; script-src-attr 'none'; style-src 'self' https: 'unsafe-inline'
Referrer-Policy: no-referrer
X-Content-Type-Options: nosniff
X-Frame-Options: SAMEORIGIN
```

No apareció `Strict-Transport-Security` en desarrollo y la CSP no incluye `upgrade-insecure-requests`. `GET /css/estilos.css` devolvió `200 text/css`, y los formularios web siguieron funcionando con los POST ya existentes.

## 9. Reserva histórica sin propietario

El script insertó un documento sin `propietario` para representar una reserva anterior a la regla:

```text
GET /api/reservas/ID_HISTORICA -> 200, propietario: null
GET /reservas/ID_HISTORICA     -> 200, aviso "anterior a la regla de propiedad"
GET /reservas/ID_HISTORICA/editar con sesión -> 403
PATCH  /api/reservas/ID_HISTORICA con sesión -> 403
DELETE /api/reservas/ID_HISTORICA con sesión -> 403
```

La reserva sigue consultable y no se asignó a la cuenta activa.

## 10. Consultas heredadas

Sin sesión se mantuvieron el listado, la búsqueda, el filtro, el orden y la paginación del TP 14. La API pública y el listado web devolvieron `200` y no mostraron enlaces de escritura ni datos de cuentas. Los parámetros inválidos siguieron respondiendo `400` y los registros inexistentes `404`.

## 11. `npm audit`

Resultado sin aplicar cambios incompatibles:

```text
5 vulnerabilidades en dependencias de producción:
  mongodb      crítica  (driver; avisos SRV y de timeout)
  mongoose     crítica  (depende del driver y de sanitizeFilter/sanitizeProjection)
  connect-mongo crítica (depende del driver)
  body-parser  alta     (transitiva de Express)
  qs           moderada (transitiva de Express)
```

El arreglo de las críticas requiere `connect-mongo@6` y una versión mayor de Mongoose. No se ejecutó `npm audit fix --force` porque es un cambio incompatible. Queda documentado en el README.

## 12. Revisión final del estudiante

El 10/12/2026 el estudiante repitió la matriz en su equipo con las dos cuentas ficticias. Para llegar a `localhost` sin instalar el agente de Postman Web usó `curl` en la Terminal y el navegador para la parte web. Resultados observados:

### API

```text
GET    /api/auth/csrf                        200, token de 64 caracteres
POST   /api/auth/login (Ana)                 200
GET    /api/auth/csrf tras el login          200, token distinto del anterior
POST   /api/reservas sin propietario         201, dueño = id de la sesión
PUT    /api/reservas/ID_PROPIO               200, propietario conservado
PATCH  /api/reservas/ID_PROPIO               200
DELETE /api/reservas/ID_PROPIO               204
GET    /api/reservas/ID_BORRADO              404
PATCH con el token anterior al login         403
PATCH sin X-CSRF-Token                       403
GET    /api/reservas/ID_PROPIO/autor         200 con el email de la cuenta
POST   /api/auth/salir                       204
GET    /api/auth/sesion tras salir           401
POST   /api/reservas anónimo                 401
POST   /api/auth/login (Bruno)               200
PUT sobre ID_DE_ANA                          403
PATCH sobre ID_DE_ANA                        403
DELETE sobre ID_DE_ANA                       403
GET    /api/reservas/ID_DE_ANA               200, datos intactos
GET    /api/reservas/ID_DE_ANA/autor         403
GET    /api/reservas/ID_DE_BRUNO/autor       200 con el email de la cuenta
DELETE /api/reservas/DESCARTABLE_DE_BRUNO    204
DELETE repetido                              404
PUT con cuerpo incompleto                    400
PATCH con ID válido inexistente              404
PATCH con ID mal formado                     400
GET    /api/reservas/ID_HISTORICA            200, propietario null
PATCH  /api/reservas/ID_HISTORICA            403
GET    /api/reservas/consulta?limite=20      200, sin claveHash ni emails de cuentas
5 fallos de login y 6.º intento              401 ×5 y 429 con Retry-After: 899
```

### Formularios web y CSRF

```text
POST /reservas/ID_DE_ANA/editar sin _csrf -> 403 "La verificación del formulario venció o no es válida."
POST /reservas/ID_DE_ANA/editar con _csrf -> 303
GET  /api/reservas/ID_DE_ANA después      -> 200, datos intactos
```

### Navegador

```text
Sin sesión: /reservas/nueva y /reservas/ID/editar redirigen al login
Con Ana: el listado muestra acciones solo en sus 3 reservas
Edición por URL directa de una reserva de Bruno -> página 403
/autor propio -> email de la cuenta; /autor ajeno -> 403
Alta, edición, cambio de estado y eliminación propias -> funcionan
Cierre de sesión -> el listado queda sin acciones de escritura
Reserva histórica -> aviso visible y edición 403
```

### Observaciones

- El contador de intentos quedó activo después de la prueba de límite y se limpió reiniciando el proceso, como está documentado en el README.
- La descartable de Bruno se elimina a propósito en la prueba de `DELETE`. Se recupera con `node --env-file=.env scripts/crear-datos-practica.js`, que le asigna un `_id` nuevo y no modifica las reservas existentes.
- En lugar de capturas de pantalla, la corrida repetible del 11/12/2026 quedó registrada en `evidencias/MATRIZ-TP15.md`, con resultado observado y verificación posterior para cada caso.
- Al terminar, el servidor de prueba se detuvo y el puerto 3000 quedó libre.

### Corrida reproducible del 11/12/2026

Se ejecutó `bash scripts/pruebas-matriz-tp15.sh` contra `reservas_salas_u15` (servidor en el puerto 3100 para no chocar con otro proceso). La salida completa está en `evidencias/MATRIZ-TP15.md`; el resumen fue **89 de 89 comprobaciones con el resultado esperado**.

La matriz incluye 16 comprobaciones de entregables (archivos presentes, `.env` fuera de Git y `.env.example` sin credenciales) y 73 comprobaciones HTTP de permisos, CSRF, lectura privada, web, API, cabeceras y límite compartido. Los datos de prueba son ficticios.
