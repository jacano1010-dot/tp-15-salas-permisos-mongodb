const express = require("express");
const auth = require("../controladores/auth");
const { verificarCsrf } = require("../middleware/csrf");

function crearRouterAuth() {
  const router = express.Router();

  router.get("/registro", auth.mostrarRegistro);
  router.get("/login", auth.mostrarLogin);
  router.post("/registro", verificarCsrf, auth.registrar);
  router.post("/login", verificarCsrf, auth.ingresar);
  router.post("/salir", verificarCsrf, auth.salir);

  router.use(auth.manejarErrorAuth);

  return router;
}

function crearRouterAuthApi() {
  const router = express.Router();

  // Token CSRF de la sesión actual, incluso antes del login.
  router.get("/csrf", (req, res) => {
    return res.json({ csrfToken: req.session.csrfToken });
  });

  router.get("/sesion", auth.verSesion);
  router.post("/registro", verificarCsrf, auth.registrar);
  router.post("/login", verificarCsrf, auth.ingresar);
  router.post("/salir", verificarCsrf, auth.salir);

  router.use(auth.manejarErrorAuth);

  return router;
}

module.exports = { crearRouterAuth, crearRouterAuthApi };
