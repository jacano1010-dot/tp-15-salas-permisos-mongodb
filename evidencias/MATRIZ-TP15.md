# Matriz de comprobaciones — TP 15

**Trabajo práctico 15 — Reservas con permisos y formularios protegidos**

Esta matriz complementa la tabla resumida del README con las dos columnas que
la devolución docente pidió de forma expresa: **resultado observado** y
**verificación posterior**. No reemplaza el registro narrativo de
`evidencias/REGISTRO-TP15.md`; lo hace trazable caso por caso.

## 1. Cómo se obtuvo

- Fecha de la corrida: 11/12/2026.
- Base: `reservas_salas_u15` configurada en el `.env` privado (MongoDB local en esta corrida). No se usó ninguna base anterior.
- Datos: las dos cuentas ficticias y las siete reservas de la sección 6 del README
  (cuatro permanentes, dos descartables y una histórica sin propietario).
- Servidor: `PORT=3100 node --env-file=.env src/index.js` (se usó 3100 para no
  chocar con otro proceso que ocupaba el 3000 durante la revisión).
- Comando: `BASE=http://localhost:3100 bash scripts/pruebas-matriz-tp15.sh`.
- Resultado: **89 de 89 comprobaciones con el resultado esperado**.
- La salida no imprime tokens, cookies, contraseñas, hashes ni la URI de Atlas.

### Reproducción

```bash
# 1) Restaurar los datos de práctica (idempotente)
node --env-file=.env scripts/crear-datos-practica.js

# 2) Levantar el servidor en otra terminal
node --env-file=.env src/index.js

# 3) Ejecutar la matriz. Las claves ficticias se pasan por entorno,
#    no se versionan ni se imprimen en la salida.
#    Reemplazá `...` por las claves de práctica.
ANA_CLAVE='...' BRUNO_CLAVE='...' bash scripts/pruebas-matriz-tp15.sh
```

Si el puerto 3000 está ocupado, usar `PORT=3100` y `BASE=http://localhost:3100`.
La matriz crea y borra sus propias reservas descartables; al terminar, la
descartable de Bruno queda eliminada, así que para repetirla hay que volver a
ejecutar el paso 1.

## 2. Datos de práctica

| Estudiante | Cuenta creadora | Sala | Fecha | Turno | Personas | Uso |
| --- | --- | --- | --- | --- | --- | --- |
| Ana Alba | `ana15@example.com` | Sala Norte | 2026-12-15 | Mañana | 2 | Permanente; permisos y CSRF |
| Ana Berta | `ana15@example.com` | Sala Sur | 2026-12-15 | Tarde | 3 | Permanente |
| Ana Descartable | `ana15@example.com` | Sala Multimedia | 2026-12-16 | Noche | 1 | Se conserva para la muestra |
| Bruno Ejemplo | `bruno15@example.com` | Sala Norte | 2026-12-15 | Mañana | 4 | Permanente; segunda cuenta |
| Bruno Segundo | `bruno15@example.com` | Sala Sur | 2026-12-15 | Noche | 2 | Permanente |
| Bruno Descartable | `bruno15@example.com` | Sala Multimedia | 2026-12-16 | Tarde | 1 | Se elimina en la matriz |
| Reserva Histórica | *(sin propietario)* | Sala Multimedia | 2026-12-10 | Mañana | 2 | Registro heredado |

Las contraseñas son ficticias y no se publican. El script de datos no escribe
contraseñas ni crea usuarios con credenciales dentro del repositorio.

## 3. Entregables verificados

Las primeras 16 comprobaciones no usan HTTP: verifican que los archivos
declarados estén realmente en el repositorio y que el `.env` privado no esté
versionado. En particular:

- `.env.example` está en la raíz del repositorio y solo contiene marcadores
  (`USUARIO:CLAVE@HOST`) y `SESSION_SECRET=` vacío.
- `.env` no aparece en `git ls-files`.
- Están incluidos `package.json`, `package-lock.json`, `eslint.config.js`,
  `src/`, `views/`, `public/css/estilos.css`, `scripts/` y `evidencias/`.

## 4. Matriz completa

Cada fila es una comprobación ejecutada por `scripts/pruebas-matriz-tp15.sh`.
La columna **Verificación posterior** indica la lectura, el `404`, el dato
intacto o la comprobación siguiente que confirma el efecto de la operación.

| N.º | Comprobación | Esperado | Observado | Resultado | Verificación posterior |
| --- | --- | --- | --- | --- | --- |
| 1 | Entregable .env.example | `presente` | `presente` | OK | Archivo presente en el repositorio; sin cambios. |
| 2 | Entregable .gitignore | `presente` | `presente` | OK | Archivo presente en el repositorio; sin cambios. |
| 3 | Entregable package.json | `presente` | `presente` | OK | Archivo presente en el repositorio; sin cambios. |
| 4 | Entregable package-lock.json | `presente` | `presente` | OK | Archivo presente en el repositorio; sin cambios. |
| 5 | Entregable eslint.config.js | `presente` | `presente` | OK | Archivo presente en el repositorio; sin cambios. |
| 6 | Entregable src/app.js | `presente` | `presente` | OK | Archivo presente en el repositorio; sin cambios. |
| 7 | Entregable src/index.js | `presente` | `presente` | OK | Archivo presente en el repositorio; sin cambios. |
| 8 | Entregable views/layouts/main.ejs | `presente` | `presente` | OK | Archivo presente en el repositorio; sin cambios. |
| 9 | Entregable views/reservas/lista.ejs | `presente` | `presente` | OK | Archivo presente en el repositorio; sin cambios. |
| 10 | Entregable public/css/estilos.css | `presente` | `presente` | OK | Archivo presente en el repositorio; sin cambios. |
| 11 | Entregable scripts/crear-datos-practica.js | `presente` | `presente` | OK | Archivo presente en el repositorio; sin cambios. |
| 12 | Entregable scripts/pruebas-matriz-tp15.sh | `presente` | `presente` | OK | Archivo presente en el repositorio; sin cambios. |
| 13 | Entregable evidencias/REGISTRO-TP15.md | `presente` | `presente` | OK | Archivo presente en el repositorio; sin cambios. |
| 14 | Entregable evidencias/MATRIZ-TP15.md | `presente` | `presente` | OK | Archivo presente en el repositorio; sin cambios. |
| 15 | Archivo .env fuera de Git | `ausente` | `ausente` | OK | `git ls-files` no lo lista. |
| 16 | Plantilla .env.example sin credenciales | `limpia` | `limpia` | OK | Solo marcadores; sin host, usuario ni clave reales. |
| 17 | API GET /api/auth/csrf | `200` | `200` | OK | Cookie de sesión emitida y token de 64 caracteres. |
| 18 | API POST /api/reservas sin sesión | `401` | `401` | OK | Sin escritura; [21] crea la primera reserva de prueba. |
| 19 | API POST /api/auth/login con token anónimo | `200` | `200` | OK | Sesión de Ana iniciada; [20] confirma token nuevo. |
| 20 | API token renovado tras el login | `distinto` | `distinto` | OK | Un GET posterior a `/api/auth/csrf` devolvió otro token. |
| 21 | API POST /api/reservas con propietario inyectado | `201` | `201` | OK | Ver [22]: el dueño guardado es el de la sesión, no el inyectado. |
| 22 | API alta guarda el dueño de la sesión | `6b1b290512218f47b3f9941b` | `6b1b290512218f47b3f9941b` | OK | Propietario comparado con el `usuario.id` de la sesión. |
| 23 | API GET reserva recién creada | `200` | `200` | OK | Lectura posterior al alta. |
| 24 | API PUT propia | `200` | `200` | OK | Ver [25]: el propietario se conserva. |
| 25 | API PUT conserva el propietario | `6b1b290512218f47b3f9941b` | `6b1b290512218f47b3f9941b` | OK | Propietario releído después del reemplazo. |
| 26 | API PATCH propia | `200` | `200` | OK | Ver [27]. |
| 27 | API PATCH cambia solo personas | `4` | `4` | OK | La lectura posterior [41] confirma que el resto sigue igual. |
| 28 | API GET autor propio | `200` | `200` | OK | Lectura privada con la sesión de Ana. |
| 29 | API autor propio devuelve email | `ana15@example.com` | `ana15@example.com` | OK | Solo email; no se devuelve hash. |
| 30 | API PATCH sin X-CSRF-Token | `403` | `403` | OK | Sin escritura; [41] verifica los datos intactos. |
| 31 | API PATCH con token anterior al login | `403` | `403` | OK | Sin escritura; [41] verifica los datos intactos. |
| 32 | API DELETE propia | `204` | `204` | OK | Ver [33]. |
| 33 | API GET reserva borrada | `404` | `404` | OK | 404 después del DELETE. |
| 34 | API POST /api/auth/salir | `204` | `204` | OK | Ver [35]. |
| 35 | API GET /api/auth/sesion tras salir | `401` | `401` | OK | Sesión cerrada: 401. |
| 36 | API token renovado tras el logout | `distinto` | `distinto` | OK | El token posterior es distinto del anterior. |
| 37 | API login de Bruno | `200` | `200` | OK | Segunda cuenta; [43] comprueba su autor propio. |
| 38 | API PUT sobre reserva de Ana | `403` | `403` | OK | Rechazo; [41] verifica que no hubo cambios. |
| 39 | API PATCH sobre reserva de Ana | `403` | `403` | OK | Rechazo; [41] verifica que no hubo cambios. |
| 40 | API DELETE sobre reserva de Ana | `403` | `403` | OK | Rechazo; [41] verifica que no hubo cambios. |
| 41 | API datos intactos tras los 403 | `Ana Alba|2|pendiente|6b1b290512218f47b3f9941b` | `Ana Alba|2|pendiente|6b1b290512218f47b3f9941b` | OK | Mismos estudiante, personas, estado y propietario. |
| 42 | API autor ajeno | `403` | `403` | OK | 403 sin email de la cuenta creadora. |
| 43 | API autor propio de Bruno | `200` | `200` | OK | 200 con la sesión de Bruno; [44] lee el email. |
| 44 | API autor de Bruno devuelve su email | `bruno15@example.com` | `bruno15@example.com` | OK | Solo el email de Bruno. |
| 45 | API DELETE descartable propia | `204` | `204` | OK | Ver [46]. |
| 46 | API DELETE repetido | `404` | `404` | OK | 404; confirma que el borrado anterior se aplicó. |
| 47 | API PUT con cuerpo incompleto | `400` | `400` | OK | 400; [41] verifica que la reserva sigue igual. |
| 48 | API PATCH con ID válido inexistente | `404` | `404` | OK | 404 sin escritura. |
| 49 | API PATCH con ID mal formado | `400` | `400` | OK | 400 sin escritura. |
| 50 | API GET reserva histórica | `200` | `200` | OK | 200; [51] confirma propietario nulo. |
| 51 | API histórica sin propietario | `null` | `null` | OK | No se asigna automáticamente a la cuenta activa. |
| 52 | API PATCH a reserva histórica | `403` | `403` | OK | 403; el registro sigue sin dueño. |
| 53 | API consulta pública | `200` | `200` | OK | 200 con la proyección pública. |
| 54 | API listado sin hash ni email de cuentas | `limpio` | `limpio` | OK | Sin `claveHash` ni emails de las cuentas. |
| 55 | Web GET /reservas/nueva sin sesión | `303` | `303` | OK | 303 a `/auth/login`; sin acceso al formulario. |
| 56 | Web GET editar sin sesión | `303` | `303` | OK | 303 a `/auth/login`; sin acceso. |
| 57 | Web GET autor sin sesión | `303` | `303` | OK | 303 a `/auth/login`; sin acceso. |
| 58 | Web GET /auth/login | `200` | `200` | OK | 200; formulario con campo `_csrf`. |
| 59 | Web POST login sin _csrf | `403` | `403` | OK | 403; la sesión no se inicia. |
| 60 | Web POST login con _csrf | `303` | `303` | OK | 303; cookie de sesión creada. |
| 61 | Web GET /reservas/nueva con sesión | `200` | `200` | OK | 200; formulario con `_csrf`. |
| 62 | Web formulario incluye _csrf | `presente` | `presente` | OK | Campo oculto presente en el HTML. |
| 63 | Web GET editar reserva ajena | `403` | `403` | OK | 403; no se muestra el formulario ajeno. |
| 64 | Web GET autor ajeno | `403` | `403` | OK | 403; no se muestra el email de Ana. |
| 65 | Web POST editar propia sin _csrf | `403` | `403` | OK | 403; [66] verifica que no hubo escritura. |
| 66 | Web sin _csrf no modifica datos | `Ana Alba` | `Ana Alba` | OK | El estudiante sigue siendo Ana Alba. |
| 67 | Web POST editar propia con _csrf | `303` | `303` | OK | 303; [69] comprueba el estado posterior. |
| 68 | Web POST estado propia | `303` | `303` | OK | 303; [69] confirma el cambio. |
| 69 | Web estado aplicado | `confirmada` | `confirmada` | OK | `confirmada` releído desde la API. |
| 70 | Web listado con Ana: enlaces de edición | `3` | `3` | OK | 3 enlaces, solo en las reservas de Ana. |
| 71 | Web listado sin sesión: enlaces de edición | `0` | `0` | OK | 0 enlaces de escritura. |
| 72 | Web histórica muestra aviso | `presente` | `presente` | OK | Aviso visible en el detalle. |
| 73 | Web editar histórica | `403` | `403` | OK | 403; sigue sin dueño. |
| 74 | Web POST alta propia | `302` | `302` | OK | 302; el alta aparece en [75] y se borra en [76]. |
| 75 | Web POST eliminar propia | `303` | `303` | OK | 303; [76] confirma el borrado. |
| 76 | Web alta eliminada | `404` | `404` | OK | 404 tras el POST de eliminación. |
| 77 | Web GET /css/estilos.css | `200` | `200` | OK | 200; hoja de estilos servida. |
| 78 | Cabecera Content-Security-Policy | `presente` | `presente` | OK | Presente en la respuesta de `/`. |
| 79 | HSTS ausente en desarrollo | `ausente` | `ausente` | OK | Sin HSTS en local, como corresponde a HTTP. |
| 80 | Web y API comparten total | `1` | `1` | OK | Mismo total que la API para el mismo filtro. |
| 81 | Web muestra los mismos resultados | `1` | `1` | OK | Mismas tarjetas que elementos en `datos`. |
| 82 | API login con clave incorrecta (1) | `401` | `401` | OK | 401; el contador de fallos aumenta. |
| 83 | API login con clave incorrecta (2) | `401` | `401` | OK | 401; el contador de fallos aumenta. |
| 84 | API login con clave incorrecta (3) | `401` | `401` | OK | 401; el contador de fallos aumenta. |
| 85 | API login con clave incorrecta (4) | `401` | `401` | OK | 401; el contador de fallos aumenta. |
| 86 | API login con clave incorrecta (5) | `401` | `401` | OK | 401; el contador de fallos aumenta. |
| 87 | API sexto intento | `429` | `429` | OK | 429; el límite se activa en el sexto fallo. |
| 88 | API cabecera Retry-After | `presente` | `presente` | OK | Cabecera presente en la respuesta 429. |
| 89 | Web login bloqueado por el mismo contador | `429` | `429` | OK | 429 en el POST web; el contador es compartido por IP. |

## 5. Lectura de los resultados

- **Permisos y propiedad:** las escrituras propias responden `200`/`204` y las
  ajenas `403`; después de los rechazos, la lectura de la reserva de Ana
  conserva estudiante, personas, estado y propietario ([41]).
- **CSRF:** sin token o con el token anterior al login la respuesta es `403` y
  los datos no cambian ([30], [31], [65], [66]). El login y el logout renuevan
  el token ([20], [36]).
- **Lectura privada:** el autor propio devuelve solo el email de la cuenta
  ([13], [28], [44]); el autor ajeno responde `403` sin email ([26], [42], [64]).
- **Límite compartido:** cinco fallos dan `401`, el sexto `429` con
  `Retry-After` ([82]–[88]) y el formulario web también queda bloqueado por el
  mismo contador ([89]).
- **Web y API:** el mismo filtro produce el mismo total y la misma cantidad de
  tarjetas en la web y en la API ([80], [81]).
- **Entregables:** los 14 archivos declarados están presentes ([1]–[14]), el
  `.env` no está versionado ([15]) y la plantilla no tiene credenciales ([16]).

## 6. Alcance y límites

La devolución docente se basó en análisis estático y no ejecutó el proyecto.
Esta matriz es la contraparte reproducible: se ejecutó sobre la base de
práctica y deja el comando exacto para repetirla. No se incluyen capturas de
pantalla porque cada caso queda registrado con su código HTTP y su verificación
posterior; las capturas no aportarían un dato distinto y sí podrían exponer
cookies o sesiones. Los datos personales son ficticios.
