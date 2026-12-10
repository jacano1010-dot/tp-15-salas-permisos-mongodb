# Registro de verificaciones - TP 13

Fecha: 25/11/2026. Ejecutado con la base real `reservas_salas_u13`, colección `reservas`.

Actualizado 28/11/2026: se agregan las secciones 7 y 8 con las mejoras indicadas en la devolución del docente (`limite` arbitrario válido y consulta tras reiniciar el servidor) y se actualizan los IDs a los reales de la base vigente.

## 1. Preparación

Se copió el TP 12 corregido como `tp-13-salas-consultas-web-mongodb`, sin `.git`, `node_modules` ni `.env` en la entrega. Se actualizaron `package.json`, `.env.example` y el `.env` privado para apuntar a `reservas_salas_u13`.

```text
npm ci        -> dependencias instaladas
npm run check -> All matched files use Prettier code style!
                eslint src scripts (sin errores)
```

Al principio `node --env-file=.env scripts/comprobar-conexion.js` informó `MongooseServerSelectionError`: el cluster rechazaba la IP. Se autorizó la IP `143.105.97.185` en Atlas → *Network Access* y se repitió. El 28/11 la IP vigente pasó a ser `138.84.63.0/24`, cargada en el mismo proyecto del cluster `cluster0`:

```text
Conexión a MongoDB Atlas establecida correctamente.
Prueba de conexión completada correctamente.
```

El servidor se inició con `node --env-file=.env src/index.js` y respondió en `http://localhost:3000`. El endpoint `/estado` informó `{"servicio":"activo","reservas":6}`.

## 2. Datos de práctica cargados

Se ejecutó `node --env-file=.env scripts/crear-datos-practica.js`:

```text
Creada: Ana Alba
Creada: Ana Berta
Creada: Ana Clara
Creada: Ana Diana
Creada: Bruno Ejemplo
Creada: Carla (A+B)

Reservas creadas ahora: 6
Reservas que ya existían: 0
Total en la colección: 6
```

Al ejecutarlo por segunda vez: `Reservas creadas ahora: 0`, `Reservas que ya existían: 6`, `Total en la colección: 6`. No duplica ni vacía la colección.

IDs reales de las seis reservas:

- `6b0b847d0f2ce11c0c5811d1` — Ana Alba, ana.alba@example.com, Sala Norte, 1 persona.
- `6b0b847d0f2ce11c0c5811d2` — Ana Berta, ana.berta@example.com, Sala Norte, 2 personas.
- `6b0b847d0f2ce11c0c5811d3` — Ana Clara, ana.clara@example.com, Sala Norte, 3 personas.
- `6b0b847d0f2ce11c0c5811d4` — Ana Diana, ana.diana@example.com, Sala Sur, 4 personas.
- `6b0b847d0f2ce11c0c5811d5` — Bruno Ejemplo, bruno@example.com, Sala Norte, 2 personas.
- `6b0b847d0f2ce11c0c5811d6` — Carla (A+B), carla@example.com, Sala Sur, 1 persona.

Todas con fecha `2026-11-18`, turno `Mañana` y estado `pendiente`.

## 3. API `GET /api/reservas/consulta` en Postman

Solicitud **GET**, Body `none`, parámetros en **Params**, uno por fila.

1. Sin Params → **200**, `total: 6`, `paginas: 3`, `pagina: 1`, `limite: 2`, dos datos: Ana Alba y Ana Berta.
2. `q=ana` → `total: 4`.
3. `q=ana` + `sala=Sala Norte` → `total: 3`.
4. Agregado `orden=personas-asc`, `pagina=1`, `limite=2` → personas **1 y 2** (Ana Alba y Ana Berta).
5. `pagina=2` → **Ana Clara, 3 personas**, `total: 3`, `paginas: 2`.
6. `limite=2` explícito → sin cambios, porque 2 es el valor predeterminado.
7. `q=A%2BB` → **Carla (A+B)**, `total: 1`, `paginas: 1`.
8. `q=%5B` (`[`) → `datos: []`, `total: 0`, `paginas: 0`, **200**.
9. `q=.*` → `datos: []`, `total: 0`, `paginas: 0`, **200**.
10. `q=ZZZsincoincidencias` → `datos: []`, `total: 0`, `paginas: 0`, **200**.
11. `q=ana`, `sala=Sala Norte`, `pagina=3`, `limite=2` → `datos: []`, `pagina: 3`, `total: 3`, `paginas: 2`, **200** (no 404).

**Hallazgo de codificación:** al escribir `A+B` directamente en Params, Postman envió el `+` sin codificar y se interpretó como espacio: coincidió **Ana Berta** (contiene “a B”). Al enviar `q=A%2BB` se buscó el signo literal y coincidió **Carla (A+B)**. El servidor escapa correctamente los signos; la diferencia está en la codificación de la URL.

### Errores de entrada (todos 400 JSON con `error` y `detalles`)

```text
?pagina=0          -> "El parámetro pagina debe ser un entero entre 1 y 1000."
?pagina=1.5        -> "El parámetro pagina debe ser un entero entre 1 y 1000."
?limite=21         -> "El parámetro limite debe ser un entero entre 1 y 20."
?orden=inventado   -> "El orden solicitado no es válido."
?q=a&q=b           -> "El parámetro q debe enviarse una sola vez y como texto."
?extra=1           -> "El parámetro extra no está permitido."
```

Recuperación: `?q=ana` → **200**, `total: 4`, `paginas: 2`.

## 4. Recorrido web en el navegador

1. `/reservas?q=ana&sala=Sala%20Norte&orden=personas-asc&limite=2` → **Página 1 de 2**, Ana Alba y Ana Berta, botón **Siguiente**.
2. Clic en **Siguiente** → **Página 2 de 2**, Ana Clara, botón **Anterior**. La URL conservó `q`, `sala`, `orden`, `limite` y `pagina=2`.
3. Desde la página 2 se cambió el campo *Buscar por estudiante* a `Bruno` y se hizo clic en **Buscar** → volvió a la **Página 1** y mostró **Bruno Ejemplo**. El formulario no envía `pagina`.
4. Clic en **Limpiar** → campos vacíos, **Página 1 de 3**, Ana Alba y Ana Berta.
5. `/reservas?q=ZZZsincoincidencias` → cartel **No hay coincidencias** y el criterio visible en el formulario.
6. `/reservas?q=ana&sala=Sala%20Norte&pagina=3&limite=2` → cartel **Página fuera de resultados** con el enlace *Ir a la primera página*; al usarlo volvió a la página 1 conservando `q` y `sala`.
7. `/reservas?pagina=0` → **400 HTML** con `Solicitud inválida`, el mensaje del parámetro y `Código de estado: 400`.
8. `/reservas?q=ana&limite=3` → el desplegable *Resultados por página* mostró **3** seleccionado (opciones 1, 2, 3, 5, 10 y 20), **Página 1 de 2** con Ana Alba, Ana Berta y Ana Clara. El enlace *Siguiente* conservó `limite=3` y llevó a Ana Diana en la página 2. Al hacer clic en *Buscar* desde esa página volvió a la **Página 1** con el mismo `limite=3`, sin cambiarlo a 1.

## 5. Continuidad del CRUD (TP11/TP12)

1. `GET /api/reservas?limite=20` → **200**, objeto paginado con `total: 6`.
2. `GET /api/reservas/6b0b847d0f2ce11c0c5811d1` → **200**, Ana Alba con sus ocho campos.
3. Alta web en `/reservas/nueva`: `Prueba TP13`, `prueba.tp13@example.com`, Sala Multimedia, 2026-11-18, Mañana, 2 personas → detalle con ID **`6b06ff4a965159cd043e716e`**.
4. Edición completa en `/reservas/ID/editar` → mismo ID, estudiante `Prueba TP13 Editada` y `personas: 3` (**303** al detalle).
5. Cambio parcial en `/reservas/ID/estado` → `Estado: Confirmada`, `personas: 3` sin cambios (**303** al detalle).
6. Eliminación en `/reservas/ID/eliminar` con **Sí, eliminar definitivamente** → vuelta al listado (**303**).
7. `GET /api/reservas/6b06ff4a965159cd043e716e` → **404**.
8. `GET /api/reservas?limite=20` → `total: 6` (solo las seis originales).
9. `GET /api/reservas/consulta?q=ana` → **200**, `total: 4`.

La reserva descartable mostró fecha `2027-11-18` en el detalle; se registró para no ocultar el dato, sin incidencia en las comprobaciones. El ID `6b06ff4a965159cd043e716e` pertenece a esa prueba y ya no existe: por eso devuelve **404** también en la base vigente.

## 6. Verificación previa sin base

Antes de autorizar la IP se ejecutó un arnés temporal fuera del proyecto con los seis documentos del enunciado en memoria, el modelo simulado y los controladores reales de Express. Confirmó los mismos totales (6, 4, 3, 1, 0), la paginación, los errores 400 y las rutas heredadas. Sirvió para validar la lógica mientras Atlas rechazaba el acceso; las secciones anteriores son las pruebas definitivas contra la base real.

## 7. Conservación de cualquier `limite` válido en la web

La observación señalaba que la API acepta `limite` entre 1 y 20, pero el desplegable de `views/reservas/lista.ejs` sólo ofrecía 1, 2, 5, 10 y 20. Con `limite=3` ninguna opción quedaba seleccionada y un nuevo envío podía cambiarlo a 1.

Se ajustó sólo la vista: se mantiene la lista base `[1, 2, 5, 10, 20]` y, si el `limite` recibido no está en ella, se agrega ordenadamente y se marca como `selected`. La validación sigue siendo la de `leerEntero("limite", …, 1, 20)` en `src/servicios/criterios-reservas.js`; no se modificó el servidor ni el contrato de la API.

```text
/reservas?q=ana&limite=3            -> opciones 1, 2, 3, 5, 10, 20; "3" seleccionado
                                        Página 1 de 2; Ana Alba, Ana Berta, Ana Clara
Siguiente                           -> /reservas?q=ana&limite=3&pagina=2; Ana Diana
Buscar desde la página 2            -> /reservas?q=ana&limite=3; Página 1 de 2
```

## 8. Persistencia después de detener y reiniciar el servidor

Se detuvo el proceso con **Ctrl + C** y se inició uno nuevo con `node --env-file=.env src/index.js`, sin volver a ejecutar `scripts/crear-datos-practica.js`. Se repitieron el mismo ID del detalle y los mismos criterios de la sección 3:

```text
Cerrando servidor por SIGINT...
Servidor cerrado correctamente.

Conexión a MongoDB Atlas establecida correctamente.
Servidor ejecutándose en http://localhost:3000
```

| Solicitud | Resultado tras el reinicio |
| --------- | -------------------------- |
| `GET /estado` | **200**, `{"servicio":"activo","reservas":6}`. |
| `GET /api/reservas/6b0b847d0f2ce11c0c5811d1` | **200**, Ana Alba, ana.alba@example.com, Sala Norte, fecha 2026-11-18, turno Mañana, 1 persona, pendiente. El mismo ID que en la sección 5. |
| `GET /api/reservas/consulta?q=ana&sala=Sala%20Norte&orden=personas-asc&pagina=1&limite=2` | **200**, `total: 3`, `paginas: 2`, `pagina: 1`, `limite: 2`; datos Ana Alba (1 persona) y Ana Berta (2 personas). |
| `GET /reservas?q=ana&sala=Sala%20Norte&orden=personas-asc&pagina=1&limite=2` | **200 HTML**, *Página 1 de 2* con las mismas dos tarjetas y los criterios visibles en el formulario. |
| `GET /api/reservas/6b06ff4a965159cd043e716e` | **404**: la reserva descartable eliminada en la sección 5 no reapareció. |

Por lo tanto la consulta y el detalle dependen de los datos guardados en Atlas y no del proceso que estaba activo durante las pruebas anteriores. La base sigue con **6 reservas** y sin duplicados.

El cierre se ajustó en `src/index.js`: verifica `servidor.listening` antes de llamar a `close()` e ignora `ERR_SERVER_NOT_RUNNING`. Así, aunque el proceso HTTP ya no estuviera escuchando, igual desconecta de MongoDB y termina con `Servidor cerrado correctamente.` y código de salida 0.

## 9. Estado final

La colección quedó con **6 reservas**, sin duplicados. Las consultas, la paginación, los errores y la continuidad del CRUD fueron verificados por el estudiante en Postman y en el navegador. El ZIP de entrega se regeneró sin `.env`, `.git`, `node_modules` ni `.qodo`.

## 10. Ajuste visual posterior en los formularios

Se marcó como `selected` la opción vacía de **Sala** y **Turno** cuando `valores.sala` / `valores.turno` están vacíos, en `views/reservas/nueva.ejs` y `views/reservas/editar.ejs`, con el mismo criterio usado en el TP12 para el estado. La opción sigue siendo visible como ítem del desplegable.

Se renderizaron ambas plantillas con los tres casos y se comprobó con el servidor en vivo:

```text
valores vacíos  -> Seleccionar sala / Seleccionar turno (seleccionadas)
valores válidos -> Sala Norte / Mañana (seleccionadas)
valores inválidos -> "Inventada (valor recibido)" / "Inventado (valor recibido)" (seleccionadas)
```

No cambia ninguna validación ni respuesta HTTP.
