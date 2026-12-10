const usuarios = require("../servicios/usuarios");
const { nombreCookie, opcionesCookie } = require("../config/sesion");
const { crearTokenCsrf } = require("../middleware/csrf");
const {
  estadoIngreso,
  registrarFallo,
  limpiarIntentos,
} = require("../middleware/limite-ingreso");

function esApi(req) {
  return req.baseUrl === "/api/auth";
}

function mostrarRegistro(req, res) {
  return res.render("auth/registro", {
    titulo: "Crear cuenta",
    error: "",
    email: "",
  });
}

async function registrar(req, res) {
  const usuario = await usuarios.registrar(req.body);

  if (esApi(req)) {
    return res.status(201).json({ usuario });
  }

  return res.status(201).render("auth/registrado", {
    titulo: "Cuenta creada",
    email: usuario.email,
  });
}

function mostrarLogin(req, res) {
  return res.render("auth/login", {
    titulo: "Iniciar sesión",
    error: "",
    email: "",
  });
}

function errorLimiteIngreso(segundos) {
  const error = new Error(
    "Demasiados intentos fallidos. Esperá unos minutos antes de volver a probar."
  );

  error.estadoAuth = 429;
  error.retryAfter = segundos;

  return error;
}

async function ingresar(req, res, next) {
  const estado = estadoIngreso(req.ip);

  if (estado.bloqueado) {
    return next(errorLimiteIngreso(estado.retryAfter));
  }

  let usuario;

  try {
    usuario = await usuarios.autenticar(req.body);
  } catch (error) {
    // Solo los fallos de credenciales cuentan para el límite compartido.
    if (error.estadoAuth === 401) {
      registrarFallo(req.ip);
    }

    return next(error);
  }

  limpiarIntentos(req.ip);

  req.session.regenerate((error) => {
    if (error) {
      return next(error);
    }

    req.session.usuario = usuario;
    // La sesión regenerada invalida el token anterior. El cliente web lo
    // recibe al abrir la página siguiente; Postman debe pedir uno nuevo.
    req.session.csrfToken = crearTokenCsrf();

    req.session.save((fallo) => {
      if (fallo) {
        return next(fallo);
      }

      if (esApi(req)) {
        return res.json({ usuario });
      }

      return res.redirect(303, "/reservas");
    });
  });
}

function verSesion(req, res) {
  if (!req.session.usuario) {
    return res.status(401).json({ error: "Iniciá sesión." });
  }

  return res.json({ usuario: req.session.usuario });
}

function salir(req, res, next) {
  req.session.destroy((error) => {
    if (error) {
      return next(error);
    }

    res.clearCookie(nombreCookie, opcionesCookie);

    if (esApi(req)) {
      return res.sendStatus(204);
    }

    return res.redirect(303, "/auth/login");
  });
}

function manejarErrorAuth(error, req, res, next) {
  if (!error.estadoAuth) {
    return next(error);
  }

  if (error.retryAfter) {
    res.set("Retry-After", String(error.retryAfter));
  }

  if (esApi(req)) {
    return res.status(error.estadoAuth).json({ error: error.message });
  }

  const email = typeof req.body?.email === "string" ? req.body.email : "";
  const esLogin = req.path === "/login";

  return res
    .status(error.estadoAuth)
    .render(esLogin ? "auth/login" : "auth/registro", {
      titulo: esLogin ? "Iniciar sesión" : "Crear cuenta",
      error: error.message,
      email,
    });
}

module.exports = {
  mostrarRegistro,
  registrar,
  mostrarLogin,
  ingresar,
  verSesion,
  salir,
  manejarErrorAuth,
};
