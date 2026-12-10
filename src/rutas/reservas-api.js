const express = require("express");

const { exigirSesion } = require("../middleware/autenticacion");
const { verificarCsrf } = require("../middleware/csrf");

const {
  validarReservaApi,
  validarReemplazoApi,
  validarParcialApi,
} = require("../middleware/reservas");

function crearRouterReservasApi(controlador) {
  const router = express.Router();

  // Lecturas públicas.
  router.get("/", controlador.listar);

  // GET - Buscar y consultar reservas con criterios compartidos (Unidad 13).
  // Se declara antes de /:id para que "consulta" no se lea como identificador.
  router.get("/consulta", controlador.consultar);

  // Lectura privada de la cuenta creadora (Unidad 15).
  router.get("/:id/autor", exigirSesion, controlador.autor);

  // GET - Consultar una reserva por ID
  router.get("/:id", controlador.detalle);

  // Escrituras protegidas: sesión y token antes de validar el cuerpo.
  router.post(
    "/",
    exigirSesion,
    verificarCsrf,
    validarReservaApi,
    controlador.crear
  );

  router.put(
    "/:id",
    exigirSesion,
    verificarCsrf,
    validarReemplazoApi,
    controlador.reemplazar
  );

  router.patch(
    "/:id",
    exigirSesion,
    verificarCsrf,
    validarParcialApi,
    controlador.modificarParcialmente
  );

  router.delete("/:id", exigirSesion, verificarCsrf, controlador.eliminar);

  return router;
}

module.exports = crearRouterReservasApi;
