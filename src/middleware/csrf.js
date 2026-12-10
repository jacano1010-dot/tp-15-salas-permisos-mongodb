const { Buffer } = require("node:buffer");
const { randomBytes, timingSafeEqual } = require("node:crypto");

const patronToken = /^[a-f0-9]{64}$/;

function crearTokenCsrf() {
  return randomBytes(32).toString("hex");
}

function esApi(req) {
  return req.originalUrl.startsWith("/api/");
}

// Prepara el token de la sesión actual y lo deja disponible en las vistas.
// Se ejecuta en todas las solicitudes que ya tienen sesión.
function prepararCsrf(req, res, next) {
  if (!req.session.csrfToken) {
    req.session.csrfToken = crearTokenCsrf();
  }

  res.locals.csrfToken = req.session.csrfToken;

  return next();
}

function compararTokens(recibido, esperado) {
  if (
    typeof recibido !== "string" ||
    typeof esperado !== "string" ||
    !patronToken.test(recibido) ||
    !patronToken.test(esperado)
  ) {
    return false;
  }

  return timingSafeEqual(
    Buffer.from(recibido, "hex"),
    Buffer.from(esperado, "hex")
  );
}

// Web: campo oculto _csrf. API: encabezado X-CSRF-Token.
// Se coloca después de exigirSesion y antes de los validadores del recurso.
function verificarCsrf(req, res, next) {
  const recibido = esApi(req) ? req.get("X-CSRF-Token") : req.body?._csrf;

  if (!compararTokens(recibido, req.session.csrfToken)) {
    const mensaje =
      "La verificación del formulario venció o no es válida. Volvé a abrirlo.";

    if (esApi(req)) {
      return res.status(403).json({ error: mensaje });
    }

    return res.status(403).render("sin-permiso", {
      titulo: "Solicitud rechazada",
      mensaje,
    });
  }

  // Los validadores del recurso no deben recibir un campo de seguridad.
  if (!esApi(req) && req.body) {
    delete req.body._csrf;
  }

  return next();
}

module.exports = {
  crearTokenCsrf,
  prepararCsrf,
  verificarCsrf,
};
