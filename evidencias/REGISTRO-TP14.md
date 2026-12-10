# Registro de verificaciones - TP 14

Fecha: 30/11/2026. Base real `reservas_salas_u14`. Cliente ficticio: `estudiante@example.com` con la clave de práctica del enunciado. No se muestran cookies, hashes ni secretos.

## 1. Preparación

1. Se copió `tp-13-salas-consultas-web-mongodb` a `tp-14-salas-sesiones-mongodb`, sin `.env`, `.git`, `node_modules` ni `.qodo`.
2. Se actualizaron `package.json`, `.env.example` y el `.env` privado: base `reservas_salas_u14`, `NODE_ENV=development`, `SESSION_SECRET` aleatorio estable.
3. Se instalaron con versión exacta: `bcryptjs@3.0.3`, `express-session@1.18.2`, `connect-mongo@5.1.0`.
4. `npm run format` y `npm run check` terminaron sin errores.
5. Arranque real:

```text
Conexión a MongoDB Atlas establecida correctamente.
Servidor ejecutándose en http://localhost:3000
GET /estado -> {"servicio":"activo","reservas":0,"solicitudId":"BIB-0001"}
GET /api/auth/sesion sin cookie -> 401 {"error":"Iniciá sesión."}
```

La base del TP 13 no se tocó.

## 2. Registro en API

Solicitudes `POST http://localhost:3000/api/auth/registro`, Body → raw → JSON, Authorization → No Auth.

```text
Alta nueva            -> 201 {"usuario":{"id":"6b0d85ea79a32d5b8667b5a0","email":"estudiante@example.com"}}
Mismo email repetido  -> 409 {"error":"No se pudo registrar ese email. Usá otro o iniciá sesión."}
Clave de 5 caracteres -> 400 {"error":"La contraseña debe tener al menos 12 caracteres y no superar 72 bytes."}
Email sin formato     -> 400 {"error":"Revisá el formato del email."}
```

Después del registro correcto, el archivo de cookies quedó sin `reservas.sid`: registrar no inicia sesión. La respuesta no incluyó `clave` ni `claveHash`.

## 3. Login y estado de sesión

```text
Clave incorrecta (formato válido) -> 401 {"error":"Email o contraseña incorrectos."}
Clave corta                       -> 400 {"error":"La contraseña debe tener al menos 12 caracteres y no superar 72 bytes."}
Login correcto                    -> 200 {"usuario":{"id":"6b0d85ea79a32d5b8667b5a0","email":"estudiante@example.com"}}
Cookie recibida                   -> reservas.sid
GET /api/auth/sesion con cookie   -> 200 con el mismo id y email
GET /api/auth/sesion sin cookie   -> 401 {"error":"Iniciá sesión."}
```

## 4. Protección sin sesión

API, con un cuerpo válido para demostrar que la sesión se exige antes de validar:

```text
POST   /api/reservas                  -> 401 {"error":"Iniciá sesión para modificar datos."}
PUT    /api/reservas/000000000000000000000000 -> 401
PATCH  /api/reservas/000000000000000000000000 -> 401
DELETE /api/reservas/000000000000000000000000 -> 401
GET    /api/reservas?limite=20        -> 200, total: 0 (nada se modificó)
```

Web, sin seguir redirecciones automáticas:

```text
GET  /reservas/nueva                              -> 303 Location: /auth/login
GET  /reservas/000000000000000000000000/editar    -> 303 Location: /auth/login
GET  /reservas/000000000000000000000000/estado    -> 303 Location: /auth/login
GET  /reservas/000000000000000000000000/eliminar  -> 303 Location: /auth/login
POST /reservas (cuerpo válido)                     -> 303 Location: /auth/login
GET  /reservas                                    -> 200 (consulta pública)
Total de reservas después de los intentos         -> 0
```

Además, `/reservas` sin sesión no mostró ningún enlace de *Nueva reserva*, *Editar*, *Cambiar estado* ni *Eliminar*. La respuesta web incluyó `Cache-Control: no-store`.

## 5. Escrituras con sesión y continuidad del CRUD

Con la cookie del login:

```text
POST   /api/reservas                    -> 201, ID 6b0d899379a32d5b8667b5a2
PATCH  /api/reservas/ID                 -> 200, estado confirmada, personas 2 sin cambios
GET    /reservas/ID                     -> 200 HTML con "Confirmada" y "Sesión: estudiante@example.com"
DELETE /api/reservas/ID                 -> 204
GET    /api/reservas/ID                 -> 404
```

La reserva descartable se creó y se eliminó; no quedó en la base.

Dos reservas ficticias creadas por formulario web (`POST /reservas`, con sesión):

```text
Ana Alba   -> 302 Location: /reservas, ID 6b0d899979a32d5b8667b5a3
Ana Berta  -> 302 Location: /reservas, ID 6b0d899979a32d5b8667b5a4

GET /api/reservas?limite=20       -> 200, total: 2
GET /api/reservas/consulta?q=ana  -> 200, total: 2
GET /reservas/6b0d899979a32d5b8667b5a3 sin sesión -> 200 (detalle público)
GET /reservas?pagina=0            -> 400 HTML "El parámetro pagina debe ser un entero entre 1 y 1000."
GET /no-existe                    -> 404
```

## 6. Persistencia y salida

1. Se detuvo Node, se inició de nuevo con el mismo `.env`.
2. `GET /api/auth/sesion` con la cookie anterior → `200` con el usuario. La sesión se recuperó de MongoDB, no de la memoria del proceso.
3. `POST /api/auth/salir` → `204`, sin cuerpo.
4. `GET /api/auth/sesion` con esa misma cookie → `401`.
5. Repetir `POST /api/auth/salir` sin sesión → `204`.
6. La cuenta `estudiante@example.com` sigue existiendo; no se borró al salir.
7. Con el servidor ya reiniciado se repitieron, sin cookie y sin volver a cargar datos, las mismas consultas de reservas:

   - `GET /api/reservas/6b0d899979a32d5b8667b5a3` → **200**, Ana Alba, Sala Norte, 1 persona, pendiente.
   - `GET /api/reservas/consulta?q=ana&sala=Sala%20Norte&orden=personas-asc&pagina=1&limite=2` → **200**, `total: 2`, `paginas: 1`, Ana Alba (1) y Ana Berta (2).
   - `GET /api/reservas?limite=20` → **200**, `total: 2`.
   - `GET /reservas?q=ana&sala=Sala%20Norte&orden=personas-asc&limite=2` → **200**, Página 1 de 1, Ana Alba y Ana Berta.

8. El log del segundo arranque no registró errores internos.

## 7. Páginas

```text
GET /                                  -> 200
GET /auth/registro                     -> 200
GET /auth/login                        -> 200
GET /reservas                          -> 200
GET /reservas/6b0d899979a32d5b8667b5a3 -> 200
```

El log del servidor no registró errores internos.

## 8. Autenticación en la web

```text
POST /auth/registro con email ya existente -> 409 HTML con el mensaje; campo clave sin value
POST /auth/login con datos correctos       -> 303 Location: /reservas, cookie reservas.sid
GET  /reservas con esa cookie              -> encabezado con "Sesión: estudiante@example.com",
                                              "Cerrar sesión" y "Nueva reserva"
POST /auth/salir                           -> 303 Location: /auth/login
GET  /reservas con la cookie ya inválida   -> enlaces "Crear cuenta" e "Iniciar sesión"
```

La clave nunca volvió a escribirse en el HTML.

## 9. Revisión final del estudiante

El estudiante repitió la matriz del README en su Postman y en su navegador, sobre la misma base real. Resultados observados:

1. Registro API con `ana14@example.com`: **201** con `id` y `email`; repetido: **409**; clave corta: **400**.
2. Login API: **200** con `usuario` y cookie `reservas.sid`; la cookie apareció como HttpOnly y sin Secure (desarrollo).
3. `GET /api/auth/sesion` con cookie: **200**; sin cookie: **401**.
4. Escrituras sin cookie (usando `127.0.0.1` para que Postman no enviara la cookie de `localhost`): POST, PUT, PATCH y DELETE dieron **401** con el mensaje de sesión requerida.
5. Consultas sin sesión: listado y `/consulta?q=ana&sala=Sala%20Norte&orden=personas-asc&pagina=1&limite=2` dieron **200** con `total: 2`; la web mostró a Ana Alba y Ana Berta sin enlaces de escritura.
6. `GET /reservas/nueva` sin sesión: **303 See Other** a `/auth/login`.
7. Login web: aparecieron el email, *Cerrar sesión* y *Nueva reserva*.
8. Alta web de una reserva descartable: ID `6b0dac273f53e7b087423455`.
9. Edición a `Prueba TP14 Editada` y 3 personas: mismo ID. Cambio de estado a `confirmada`: verificado desde la API con **200**.
10. Primer intento de borrado sin sesión en el navegador: no eliminó nada (la reserva siguió con **200** y el listado con `total: 3`). Repetido con sesión: **404** y `total: 2`.
11. Logout web: volvió a `/auth/login`. Logout API: **204**; luego `GET /api/auth/sesion` y un POST de escritura dieron **401**.
12. Con sesión nueva: POST con `personas: 9` dio **400** con el detalle del rango 1–6; `GET /api/reservas/000000000000000000000000` dio **404**.
13. Reinicio real: se detuvo Node y se inició con `npm start`. Sin volver a hacer login, `GET /api/auth/sesion` dio **200** con el mismo usuario; `GET /api/reservas/6b0d899979a32d5b8667b5a3` dio **200** con Ana Alba; la consulta con los mismos criterios dio **200** y `total: 2`.

El intento de borrado sin sesión (punto 10) confirmó en la práctica que la protección no depende de ocultar el botón: la operación no se ejecutó.
