const { URLSearchParams } = require("node:url");

const { leerCriterios } = require("../servicios/criterios-reservas");

function crearControladorReservas(servicio) {
  function inicio(req, res) {
    res.render("inicio", {
      titulo: "Reservas de salas de estudio",
    });
  }

  async function estado(req, res) {
    const cantidad = await servicio.contar();

    return res.json({
      servicio: "activo",
      reservas: cantidad,
      solicitudId: res.locals.solicitudId,
    });
  }

  async function listar(req, res) {
    const criterios = leerCriterios(req.query);

    const resultado = await servicio.buscar(criterios);

    function enlacePagina(pagina) {
      const parametros = new URLSearchParams({
        q: criterios.q,
        sala: criterios.sala,
        orden: criterios.orden,
        limite: String(criterios.limite),
        pagina: String(pagina),
      });

      return `/reservas?${parametros.toString()}`;
    }

    return res.render("reservas/lista", {
      titulo: "Reservas registradas",
      reservas: resultado.datos,
      criterios,
      resultado,
      enlacePagina,
      salasPermitidas: servicio.obtenerSalasPermitidas(),
    });
  }

  function nueva(req, res) {
    return res.render("reservas/nueva", {
      titulo: "Nueva reserva",
      errores: [],
      valores: {},
      salasPermitidas: servicio.obtenerSalasPermitidas(),
      turnosPermitidos: servicio.obtenerTurnosPermitidos(),
    });
  }

  async function detalle(req, res) {
    const id = req.params.id;

    if (!/^[a-fA-F0-9]{24}$/.test(id)) {
      return res.status(400).render("no-encontrado", {
        titulo: "Identificador inválido",
        mensaje: "El identificador de la reserva no es válido.",
      });
    }

    const reserva = await servicio.buscarPorId(id);

    if (!reserva) {
      return res.status(404).render("no-encontrado", {
        titulo: "Reserva no encontrada",
        mensaje: "La reserva solicitada no existe.",
      });
    }

    return res.render("reservas/detalle", {
      titulo: "Detalle de la reserva",
      reserva,
    });
  }

  async function crear(req, res) {
    await servicio.crear(req.reservaValidada, req.session.usuario.id);

    return res.redirect(302, "/reservas");
  }

  function valoresDesdeReserva(reserva) {
    return {
      estudiante: String(reserva.estudiante ?? ""),
      email: String(reserva.email ?? ""),
      sala: String(reserva.sala ?? ""),
      fecha: String(reserva.fecha ?? ""),
      turno: String(reserva.turno ?? ""),
      personas: String(reserva.personas ?? ""),
      estado: String(reserva.estado ?? ""),
    };
  }

  function datosEdicion(id, errores, valores) {
    return {
      titulo: "Editar reserva",
      id,
      errores,
      valores,
      salasPermitidas: servicio.obtenerSalasPermitidas(),
      turnosPermitidos: servicio.obtenerTurnosPermitidos(),
      estadosPermitidos: servicio.obtenerEstadosPermitidos(),
    };
  }

  async function editar(req, res) {
    const id = req.params.id;

    // La comprobación vive en el servicio común y se repite en cada
    // escritura con el filtro _id + propietario.
    await servicio.comprobarPropiedad(id, req.session.usuario.id);

    const reserva = await servicio.buscarPorId(id);

    if (!reserva) {
      return res.status(404).render("error", {
        titulo: "Reserva no encontrada",
        mensaje: "La reserva solicitada no existe.",
        estado: 404,
      });
    }

    const valores = valoresDesdeReserva(reserva);

    // Contexto disponible para el manejador central si el servicio falla.
    res.locals.edicion = {
      id,
      errores: [],
      valores,
      salasPermitidas: servicio.obtenerSalasPermitidas(),
      turnosPermitidos: servicio.obtenerTurnosPermitidos(),
      estadosPermitidos: servicio.obtenerEstadosPermitidos(),
    };

    return res.render("reservas/editar", datosEdicion(id, [], valores));
  }

  async function guardarEdicion(req, res) {
    const id = req.params.id;
    const validada = req.reservaValidada;

    // Se construyen solamente los siete campos editables. El id viene de la
    // ruta y nunca se toma del cuerpo del formulario.
    const datos = {
      estudiante: validada.estudiante,
      email: validada.email,
      sala: validada.sala,
      fecha: validada.fecha,
      turno: validada.turno,
      personas: validada.personas,
      estado: validada.estado,
    };

    if (!res.locals.edicion) {
      res.locals.edicion = {
        id,
        errores: [],
        valores: valoresDesdeReserva(datos),
        salasPermitidas: servicio.obtenerSalasPermitidas(),
        turnosPermitidos: servicio.obtenerTurnosPermitidos(),
        estadosPermitidos: servicio.obtenerEstadosPermitidos(),
      };
    }

    const reserva = await servicio.reemplazar(
      id,
      datos,
      req.session.usuario.id
    );

    if (!reserva) {
      return res.status(404).render("error", {
        titulo: "Reserva no encontrada",
        mensaje: "La reserva solicitada no existe.",
        estado: 404,
      });
    }

    // Destino elegido y documentado: el detalle de la misma reserva.
    return res.redirect(303, `/reservas/${reserva.id}`);
  }

  function responderNoEncontrado(res, mensaje) {
    return res.status(404).render("error", {
      titulo: "Reserva no encontrada",
      mensaje,
      estado: 404,
    });
  }

  // Prepara el contexto del cambio parcial antes de validar el cuerpo.
  async function prepararCambioEstado(req, res, next) {
    const id = req.params.id;

    await servicio.comprobarPropiedad(id, req.session.usuario.id);

    const reserva = await servicio.buscarPorId(id);

    if (!reserva) {
      return responderNoEncontrado(res, "La reserva solicitada no existe.");
    }

    // Contexto para el manejador central si el modelo rechaza el cambio.
    res.locals.estadoForm = {
      id,
      estadoActual: reserva.estado,
      errores: [],
      valores: { estado: reserva.estado },
      estadosPermitidos: servicio.obtenerEstadosPermitidos(),
    };

    return next();
  }

  function mostrarEstado(req, res) {
    return res.render("reservas/estado", {
      titulo: "Cambiar estado de la reserva",
      ...res.locals.estadoForm,
    });
  }

  async function guardarEstado(req, res) {
    const id = req.params.id;
    const cambios = { estado: req.estadoValidado.estado };

    const reserva = await servicio.modificarParcialmente(
      id,
      cambios,
      req.session.usuario.id
    );

    if (!reserva) {
      return responderNoEncontrado(
        res,
        "La reserva ya no existe; no se creó un reemplazo."
      );
    }

    // Destino elegido y documentado: el detalle de la misma reserva.
    return res.redirect(303, `/reservas/${reserva.id}`);
  }

  // Prepara el contexto de confirmación antes de validar el cuerpo.
  async function prepararEliminacion(req, res, next) {
    const id = req.params.id;

    await servicio.comprobarPropiedad(id, req.session.usuario.id);

    const reserva = await servicio.buscarPorId(id);

    if (!reserva) {
      return responderNoEncontrado(
        res,
        "La reserva ya no existe. No se eliminó ni se recreó nada."
      );
    }

    res.locals.eliminar = {
      id,
      reserva,
      errores: [],
    };

    return next();
  }

  function mostrarEliminar(req, res) {
    return res.render("reservas/eliminar", {
      titulo: "Eliminar reserva",
      ...res.locals.eliminar,
    });
  }

  async function confirmarEliminacion(req, res) {
    const id = req.params.id;
    const eliminada = await servicio.eliminar(id, req.session.usuario.id);

    if (!eliminada) {
      return responderNoEncontrado(
        res,
        "La reserva ya no existe. No se eliminó ni se recreó nada."
      );
    }

    // El detalle dejó de existir: el destino es el listado.
    return res.redirect(303, "/reservas");
  }

  async function mostrarAutor(req, res) {
    const autor = await servicio.obtenerAutor(
      req.params.id,
      req.session.usuario.id
    );

    return res.render("reservas/autor", {
      titulo: "Cuenta creadora",
      id: req.params.id,
      autor,
    });
  }

  return {
    inicio,
    estado,
    listar,
    nueva,
    detalle,
    crear,
    editar,
    guardarEdicion,
    prepararCambioEstado,
    mostrarEstado,
    guardarEstado,
    prepararEliminacion,
    mostrarEliminar,
    confirmarEliminacion,
    mostrarAutor,
  };
}

module.exports = crearControladorReservas;
