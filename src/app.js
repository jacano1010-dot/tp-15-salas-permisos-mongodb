const path = require("node:path");
const { cwd } = require("node:process");
const express = require("express");
const helmet = require("helmet");
const morgan = require("morgan");
const expressLayouts = require("express-ejs-layouts");

const {
  identificarSolicitud,
  medirDuracion,
} = require("./middleware/solicitudes");
const { prepararCsrf } = require("./middleware/csrf");

const crearRouterReservas = require("./rutas/reservas");
const crearRouterReservasApi = require("./rutas/reservas-api");
const { crearRouterAuth, crearRouterAuthApi } = require("./rutas/auth");
const { crearSesion, compartirUsuario } = require("./config/sesion");

function crearApp({
  controladorReservas,
  controladorReservasApi,
  formatoMorgan,
}) {
  const app = express();

  app.locals.usuario = null;
  app.locals.csrfToken = "";

  // Cabeceras de seguridad. En desarrollo se desactiva solo la actualización
  // forzada a HTTPS para que localhost siga funcionando por HTTP.
  app.use(
    helmet({
      contentSecurityPolicy: {
        directives: {
          "upgrade-insecure-requests":
            process.env.NODE_ENV === "production" ? [] : null,
        },
      },
      strictTransportSecurity: process.env.NODE_ENV === "production",
    })
  );

  // Middleware general
  app.use(morgan(formatoMorgan));
  app.use(identificarSolicitud);
  app.use(medirDuracion);

  // Archivos estáticos y formularios
  app.use(expressLayouts);
  app.use(express.static(path.join(cwd(), "public")));
  app.use(express.urlencoded({ extended: true }));
  app.use(express.json());

  // Sesiones persistidas en MongoDB y usuario disponible en las vistas
  app.use(crearSesion());
  app.use(compartirUsuario);
  app.use(prepararCsrf);

  // Configuración de EJS
  app.set("view engine", "ejs");
  app.set("views", path.join(cwd(), "views"));
  app.set("layout", "layouts/main");

  // Autenticación (web y API)
  app.use("/auth", crearRouterAuth());
  app.use("/api/auth", crearRouterAuthApi());

  // Rutas principales
  app.get("/", controladorReservas.inicio);
  app.get("/estado", controladorReservas.estado);

  // Router HTML
  const reservasRouter = crearRouterReservas(controladorReservas);
  app.use("/reservas", reservasRouter);

  // Router API JSON
  const reservasApiRouter = crearRouterReservasApi(controladorReservasApi);
  app.use("/api/reservas", reservasApiRouter);

  // API: ruta inexistente
  app.use("/api", (req, res) => {
    return res.status(404).json({
      error: "El endpoint solicitado no existe.",
    });
  });

  // HTML: ruta inexistente
  app.use((req, res) => {
    return res.status(404).render("error", {
      titulo: "Página no encontrada",
      mensaje: "La dirección solicitada no existe.",
      estado: 404,
    });
  });

  // Middleware centralizado de errores
  app.use((error, req, res, next) => {
    if (res.headersSent) {
      return next(error);
    }

    const esApi = req.path === "/api" || req.path.startsWith("/api/");

    // Errores de sesión, propiedad o registro inexistente. La API responde
    // JSON con el estado exacto; la web muestra 403/404 o vuelve al login.
    if (error.estadoPermiso) {
      const estadoPermiso = error.estadoPermiso;

      if (esApi) {
        return res.status(estadoPermiso).json({ error: error.message });
      }

      if (estadoPermiso === 401) {
        return res.redirect(303, "/auth/login");
      }

      if (estadoPermiso === 403) {
        return res.status(403).render("sin-permiso", {
          titulo: "Sin permiso",
          mensaje: error.message,
        });
      }

      return res.status(estadoPermiso).render("error", {
        titulo:
          estadoPermiso === 404
            ? "Reserva no encontrada"
            : "Solicitud rechazada",
        mensaje: error.message,
        estado: estadoPermiso,
      });
    }

    const esJsonInvalido =
      error instanceof SyntaxError &&
      error.status === 400 &&
      error.type === "entity.parse.failed";

    const esValidacionMongoose =
      error.name === "ValidationError" || error.name === "CastError";

    const estado =
      esJsonInvalido || esValidacionMongoose || error.status === 400
        ? 400
        : 500;

    // Criterios de búsqueda inválidos: mensaje claro en JSON y en HTML,
    // sin mostrar lo que escribió el usuario dentro del formulario.
    if (error.codigo === "ENTRADA_INVALIDA") {
      if (esApi) {
        return res.status(400).json({
          error: error.message,
          detalles: error.detalles ?? [],
        });
      }

      return res.status(400).render("error", {
        titulo: "Solicitud inválida",
        mensaje: error.message,
        estado: 400,
      });
    }

    if (estado === 500) {
      console.error("Error interno al procesar una solicitud.");
    }

    if (esApi) {
      return res.status(estado).json({
        error:
          estado === 400
            ? "La solicitud contiene datos inválidos."
            : "Error interno del servidor.",
      });
    }

    // Formulario parcial de estado: un ValidationError del esquema también
    // debe volver a esta pantalla y no a una genérica.
    if (res.locals.estadoForm) {
      const estadoForm = res.locals.estadoForm;

      return res.status(estado).render("reservas/estado", {
        titulo: "Cambiar estado de la reserva",
        ...estadoForm,
        errores:
          estadoForm.errores && estadoForm.errores.length > 0
            ? estadoForm.errores
            : [
                estado === 400
                  ? "No se pudo guardar el estado con los datos recibidos."
                  : "Ocurrió un error inesperado al guardar el estado.",
              ],
      });
    }

    // Confirmación de eliminación: se conserva el contexto leído en el GET.
    if (res.locals.eliminar) {
      const eliminar = res.locals.eliminar;

      return res.status(estado).render("reservas/eliminar", {
        titulo: "Eliminar reserva",
        ...eliminar,
        errores:
          eliminar.errores && eliminar.errores.length > 0
            ? eliminar.errores
            : [
                estado === 400
                  ? "No se pudo procesar la confirmación recibida."
                  : "Ocurrió un error inesperado al eliminar la reserva.",
              ],
      });
    }

    // La edición web se evalúa antes que cualquier otra rama HTML (incluida
    // la de creación): un rechazo del guardado vuelve al mismo formulario.
    if (res.locals.edicion) {
      const edicion = res.locals.edicion;
      const erroresGuardado =
        estado === 400
          ? "No se pudo guardar el reemplazo con los datos recibidos."
          : "Ocurrió un error inesperado al guardar la reserva.";

      return res.status(estado).render("reservas/editar", {
        titulo: "Editar reserva",
        id: edicion.id,
        errores:
          edicion.errores && edicion.errores.length > 0
            ? edicion.errores
            : [erroresGuardado],
        valores: edicion.valores ?? {},
        salasPermitidas: edicion.salasPermitidas ?? [],
        turnosPermitidos: edicion.turnosPermitidos ?? [],
        estadosPermitidos: edicion.estadosPermitidos ?? [],
      });
    }

    // Un Content-Type heredado de la API (por ejemplo application/json con un
    // cuerpo de formulario) produce un 400 antes de llegar a las rutas web.
    // Se explica la corrección para que la pantalla no sea engañosa.
    if (esJsonInvalido) {
      return res.status(400).render("error", {
        titulo: "Solicitud inválida",
        mensaje:
          "El cuerpo no se pudo leer. En Postman borrá el Header Content-Type y usá Body > x-www-form-urlencoded.",
        estado: 400,
      });
    }

    // Vista compartida del manejador central: genérica para 400, 404 y 500.
    return res.status(estado).render("error", {
      titulo: estado === 400 ? "Solicitud inválida" : "Error del servidor",
      mensaje:
        estado === 400
          ? "No se pudo procesar la solicitud."
          : "Ocurrió un error inesperado.",
      estado,
    });
  });

  return app;
}

module.exports = crearApp;
