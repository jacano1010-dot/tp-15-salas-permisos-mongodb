const express = require("express");

const { exigirSesion } = require("../middleware/autenticacion");
const { verificarCsrf } = require("../middleware/csrf");

const {
  prepararAreaReservas,
  validarIdRuta,
  validarReserva,
  validarReemplazoWeb,
  validarCambioEstadoWeb,
  validarEliminacionWeb,
} = require("../middleware/reservas");

function crearRouterReservas(controlador) {
  const router = express.Router();

  router.use(prepararAreaReservas);

  // Lecturas públicas: listado, búsqueda y detalle.
  router.get("/", controlador.listar);

  // Formularios de escritura: requieren sesión.
  router.get("/nueva", exigirSesion, controlador.nueva);

  // Edición por reemplazo completo (Unidad 11). Se declara antes de /:id.
  // La propiedad se comprueba en el controlador, con el servicio común.
  router.get("/:id/editar", exigirSesion, validarIdRuta, controlador.editar);

  router.post(
    "/:id/editar",
    exigirSesion,
    verificarCsrf,
    validarIdRuta,
    validarReemplazoWeb,
    controlador.guardarEdicion
  );

  // Cambio parcial de estado (Unidad 11 y 12). Se declara antes de /:id.
  router.get(
    "/:id/estado",
    exigirSesion,
    validarIdRuta,
    controlador.prepararCambioEstado,
    controlador.mostrarEstado
  );

  router.post(
    "/:id/estado",
    exigirSesion,
    verificarCsrf,
    validarIdRuta,
    controlador.prepararCambioEstado,
    validarCambioEstadoWeb,
    controlador.guardarEstado
  );

  // Eliminación con confirmación (Unidad 12). Se declara antes de /:id.
  router.get(
    "/:id/eliminar",
    exigirSesion,
    validarIdRuta,
    controlador.prepararEliminacion,
    controlador.mostrarEliminar
  );

  router.post(
    "/:id/eliminar",
    exigirSesion,
    verificarCsrf,
    validarIdRuta,
    controlador.prepararEliminacion,
    validarEliminacionWeb,
    controlador.confirmarEliminacion
  );

  // Lectura privada de la cuenta creadora (Unidad 15).
  router.get("/:id/autor", exigirSesion, controlador.mostrarAutor);

  router.get("/:id", controlador.detalle);

  router.post(
    "/",
    exigirSesion,
    verificarCsrf,
    validarReserva,
    controlador.crear
  );

  return router;
}

module.exports = crearRouterReservas;
