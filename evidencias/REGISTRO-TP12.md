# Registro de evidencias - TP 12

Ejecución real del **23/11/2026** contra la base `reservas_salas_u12`, colección `reservas`, servidor iniciado con `node --env-file=.env src/index.js` en `http://localhost:3000`. Sin credenciales ni URIs privadas. Los resultados fueron obtenidos con peticiones HTTP al servidor (equivalentes a las solicitudes manuales de Postman).

## Entorno y datos

| Concepto | Valor |
| -------- | ----- |
| `npm ci` | Ejecutado correctamente (avisos de `npm audit` de dependencias heredadas, sin error de instalación) |
| `npm run check` | `All matched files use Prettier code style!` y ESLint sin errores |
| `node --env-file=.env scripts/comprobar-conexion.js` | `Conexión a MongoDB Atlas establecida correctamente.` / `Prueba de conexión completada correctamente.` |
| Arrancar servidor | `Conexión a MongoDB Atlas establecida correctamente.` / `Servidor ejecutándose en http://localhost:3000` |
| `ID_ANA` | `6b036b2874ab2747f3dbfd7e` (ana, ana@example.com, Sala Norte, 2026-11-04, Mañana, 5) |
| `ID_BRUNO` | `6b036b5574ab2747f3dbfd7f` (Bruno Ejemplo, Sala Sur, 2026-11-04, Tarde, 3) |
| `ID_AUSENTE` | `000000000000000000000000` |
| Registro descartable | `6b04bb6bcad96c65aa0cf78d` (Carla Descartable TP12, creada por formulario y borrada por DELETE API) |

No se duplicaron documentos: la base ya tenía 4 reservas. Se usaron registros existentes y se creó solo un registro ficticio descartable para el DELETE de API. Estado final: **3 reservas**; Ana con `personas: 5` y `estado: pendiente`; Bruno y el descartable ausentes.

## 1. Cambio parcial API (PATCH)

| Caso | Solicitud | Resultado obtenido |
| ---- | --------- | ------------------ |
| Lectura previa | `GET /api/reservas/ID_ANA` | **200**, mismo ID, 5 personas, Sala Norte, Mañana |
| PATCH válido | `PATCH /api/reservas/ID_ANA` con `{"estado":"confirmada"}` | **200**, mismo ID; los seis campos restantes intactos |
| PATCH vacío | `{}` | **400**, `{"error":"Datos de reserva inválidos.","detalles":["PATCH requiere al menos un campo."]}` |
| PATCH inventado | `{"estado":"inventado"}` | **400**, `{"error":"Datos de reserva inválidos.","detalles":["El estado debe ser pendiente o confirmada."]}` |
| Sin escritura en rechazos | `GET /api/reservas/ID_ANA` posterior | Mismo ID, 5 personas, Sala Norte, Mañana; estado sin cambios |

## 2. Cambio parcial web

| Caso | Solicitud | Resultado obtenido |
| ---- | --------- | ------------------ |
| Abrir pantalla | `GET /reservas/ID_ANA/estado` | **200**, `select` con el estado actual |
| Guardar válido | `POST /reservas/ID_ANA/estado` con `estado=pendiente` | **303 See Other**, `Location: /reservas/ID_ANA`; API posterior: 5 / pendiente, Sala Norte y Mañana intactos |
| Valor inventado | `estado=inventado` | **400** HTML de `reservas/estado`, con el ID, el valor recibido y la explicación |
| Cuerpo vacío | POST sin filas | **400**, documento intacto |
| Campo extra | `estado=pendiente&personas=5` | **400**, documento intacto |
| Campo repetido | `estado=pendiente&estado=confirmada` | **400**, texto *El campo estado no puede repetirse.*, documento intacto |
| Conservación en el HTML | Rechazo con `estado=inventado` | ID `#6b036b2874ab2747f3dbfd7e` OK, `value="inventado"` OK, mensaje *No se pudo cambiar el estado* OK |

## 3. Cancelar y eliminar con confirmación

| Caso | Solicitud | Resultado obtenido |
| ---- | --------- | ------------------ |
| Abrir confirmación | `GET /reservas/ID_BRUNO/eliminar` | **200**; muestra Bruno Ejemplo, Sala Sur, fecha, turno, ID y el aviso *Esta acción es permanente*; enlace de cancelación al detalle |
| Sin borrado al abrir | `GET /api/reservas/ID_BRUNO` con el formulario abierto | **200** |
| Body vacío | `POST /reservas/ID_BRUNO/eliminar` | **400**, documento intacto |
| `confirmar=no` | POST con esa fila | **400**, documento intacto |
| Campo extra | `confirmar=si&personas=5` | **400**, documento intacto |
| Campo repetido | `confirmar=si&confirmar=si` | **400**, documento intacto |
| API intacta tras rechazos | `GET /api/reservas/ID_BRUNO` | **200** |
| Eliminación válida | `POST` solo con `confirmar=si` | **303 See Other**, `Location: /reservas` |
| API posterior | `GET /api/reservas/ID_BRUNO` | **404** |
| Repetir eliminación | `POST` otra vez con `confirmar=si` | **404**, no se recreó |
| Otra reserva | `GET /api/reservas/ID_ANA` | **200**, Ana sigue existiendo |
| `/estado` | `GET /estado` | De **4** reservas a **3** después de borrar Bruno |

## 4. DELETE de API y formulario abierto

| Caso | Solicitud | Resultado obtenido |
| ---- | --------- | ------------------ |
| Alta descartable | `POST /reservas` con 6 campos del formulario | **302 Found**, `Location: /reservas`; ID localizado por API: `6b04bb6bcad96c65aa0cf78d` |
| Verificar alta | `GET /api/reservas/ID` | **200** |
| Formulario abierto | `GET /reservas/ID/estado` | **200** |
| DELETE API | `DELETE /api/reservas/ID` | **204**, sin cuerpo |
| Enviar formulario abierto | `POST /reservas/ID/estado` con `estado=confirmada` | **404**, sin recrear el documento |
| Verificar borrado | `GET /api/reservas/ID` | **404** |
| Repetir DELETE | `DELETE /api/reservas/ID` | **404** |
| DELETE ID inválido | `DELETE /api/reservas/abc` | **400** |
| DELETE ID ausente | `DELETE /api/reservas/ID_AUSENTE` | **404** |

## 5. IDs inválidos y ausentes en las pantallas nuevas

| Solicitud | Resultado obtenido |
| --------- | ------------------ |
| `GET /reservas/abc/estado` | **400** HTML |
| `GET /reservas/ID_AUSENTE/estado` | **404** HTML |
| `GET /reservas/abc/eliminar` | **400** HTML |
| `GET /reservas/ID_AUSENTE/eliminar` | **404** HTML |

## 6. Persistencia tras reiniciar

| Paso | Acción | Resultado obtenido |
| ---- | ------ | ------------------ |
| 1 | Último cambio de Ana por web (`confirmada` → `pendiente`) | **303**, `Location: /reservas/ID_ANA` |
| 2 | `GET /api/reservas/ID_ANA` antes de reiniciar | **200**, `6b036b2874ab2747f3dbfd7e`, Sala Norte, 2026-11-04, Mañana, personas 5, pendiente |
| 3 | `GET /estado` antes | **3** reservas |
| 4 | Detener servidor y volver a iniciar con la misma base | Puerto liberado; arranque correcto, misma base |
| 5 | `GET /api/reservas/ID_ANA` después | **200**, mismos ID y siete valores, `personas: 5`, `pendiente` |
| 6 | `GET /estado` después | **3** reservas; sin altas repetidas |
| 7 | Bruno y descartable tras el reinicio | **404** en ambos; no reaparecieron |

## 7. Continuidad con el TP11

| Caso | Resultado obtenido |
| ---- | ------------------ |
| `GET /reservas`, `GET /reservas/nueva`, `GET /` | **200** en los tres |
| Enlaces nuevos en el listado | *Cambiar estado* y *Eliminar* presentes |
| `PUT /api/reservas/ID_ANA` con siete campos | **200**, mismo ID |
| `GET /reservas/ID_ANA/editar` tras el PUT | `value="5"` y `value="pendiente"` presentes |
| `POST /reservas/ID_ANA/editar` con los siete campos | **303**, `Location: /reservas/ID_ANA` |
| Alta web de prueba tras el reinicio | **302**, `Location: /reservas`; luego borrada por DELETE API (**204**) para no dejar datos de prueba |
| `GET /api/reservas?sala=Sala%20Norte&orden=personas-asc&pagina=1&limite=2` | **200** |
| `GET /api/reservas?pagina=0` | **400** |
| `GET /estado` final | **3** reservas |

## 8. Cierre ordenado verificado

El 23/11/2026 se inició el servidor, se envió `SIGINT` (equivalente a `Ctrl + C`) y se comprobó que el proceso termina y libera el puerto:

```text
Cerrando servidor por SIGINT...
Servidor cerrado correctamente.
```

Después del cierre no quedaron procesos `node` escuchando y `GET http://localhost:3000/estado` dejó de responder. Se corrigió `src/index.js` para que, luego de cerrar Express y desconectar MongoDB, se termine explícitamente el proceso; antes el cierre ordenado dejaba el proceso vivo y un segundo servidor en el mismo puerto hacía que el cierre mostrara *Error durante el cierre del servidor*.

## 9. Ajuste de la opción vacía tras la corrección (25/11/2026)

La corrección docente indicó: *“marcá seleccionada la opción vacía cuando `valores.estado` esté vacío”*. Se modificó `views/reservas/estado.ejs`:

```ejs
<option value="" disabled <%= valores.estado ? "" : "selected" %>>
  Seleccionar estado (no seleccionable)
</option>
```

Se renderizó la plantilla con el motor `ejs` del propio proyecto, sin depender de la base de datos, y se verificaron los tres estados del `select`:

| Contexto renderizado | Opción vacía | Opción seleccionada |
| -------------------- | ------------ | ------------------- |
| `valores.estado = ""` (rechazo por vacío) | `disabled selected` | la vacía, con el texto *Seleccionar estado (no seleccionable)* |
| `valores.estado = "inventado"` (rechazo) | `disabled`, sin `selected` | `inventado (valor recibido)` |
| `valores.estado = "pendiente"` (alta del formulario) | `disabled`, sin `selected` | `pendiente` |

La opción vacía sigue sin poder elegirse, pero ahora refleja fielmente el valor rechazado cuando no se envió ninguno. No cambia ninguna validación ni respuesta HTTP.
