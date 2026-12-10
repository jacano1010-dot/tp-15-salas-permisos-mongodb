const salasPermitidas = ["Sala Norte", "Sala Sur", "Sala Multimedia"];

const turnosPermitidos = ["Mañana", "Tarde", "Noche"];

const estadosPermitidos = ["pendiente", "confirmada"];

const camposCreacion = [
  "estudiante",
  "email",
  "sala",
  "fecha",
  "turno",
  "personas",
];

const camposReemplazo = [...camposCreacion, "estado"];

const camposParciales = ["personas", "estado"];

const idValido = /^[a-fA-F0-9]{24}$/;

function validarIdRuta(req, res, next) {
  if (!idValido.test(req.params.id)) {
    return res.status(400).render("error", {
      titulo: "Identificador inválido",
      mensaje: "El identificador de la reserva no es válido.",
      estado: 400,
    });
  }

  return next();
}

function valoresComoTexto(campos, datos) {
  const valores = {};

  for (const campo of campos) {
    const valor = datos[campo];

    valores[campo] =
      typeof valor === "string" || typeof valor === "number"
        ? String(valor)
        : "";
  }

  return valores;
}

function prepararAreaReservas(req, res, next) {
  res.locals.seccion = "Reservas de salas de estudio";
  next();
}

function esObjetoPlano(valor) {
  return (
    valor !== null &&
    typeof valor === "object" &&
    !Array.isArray(valor) &&
    Object.getPrototypeOf(valor) === Object.prototype
  );
}

function convertirPersonas(valor) {
  if (typeof valor === "number") {
    return valor;
  }

  if (
    typeof valor === "string" &&
    valor.trim() !== "" &&
    /^[0-9]+$/.test(valor.trim())
  ) {
    return Number(valor.trim());
  }

  return NaN;
}

function validarDatosReserva(datos, modo = "crear") {
  const errores = [];

  if (!esObjetoPlano(datos)) {
    return {
      errores: ["El cuerpo debe ser un objeto JSON válido."],
      reserva: {},
    };
  }

  const camposPermitidos =
    modo === "reemplazar"
      ? camposReemplazo
      : modo === "parcial"
        ? camposParciales
        : camposCreacion;

  const camposPresentes = Object.keys(datos);

  // En PUT y PATCH no se permiten campos desconocidos.
  if (modo !== "crear") {
    for (const campo of camposPresentes) {
      if (!camposPermitidos.includes(campo)) {
        errores.push(`El campo ${campo} no está permitido.`);
      }
    }
  }

  if (modo === "parcial" && camposPresentes.length === 0) {
    errores.push("PATCH requiere al menos un campo.");
  }

  const reserva = {};

  function validarTexto(campo, etiqueta) {
    const valor = datos[campo];

    if (typeof valor !== "string" || valor.trim() === "") {
      errores.push(`${etiqueta} debe ser un texto obligatorio.`);
      return;
    }

    reserva[campo] = valor.trim();
  }

  if (modo !== "parcial") {
    validarTexto("estudiante", "El estudiante");
    validarTexto("email", "El correo electrónico");
    validarTexto("sala", "La sala");
    validarTexto("fecha", "La fecha");
    validarTexto("turno", "El turno");

    if (reserva.email && !reserva.email.includes("@")) {
      errores.push("El correo electrónico debe contener @.");
    }

    if (reserva.sala && !salasPermitidas.includes(reserva.sala)) {
      errores.push("La sala seleccionada no es válida.");
    }

    if (reserva.turno && !turnosPermitidos.includes(reserva.turno)) {
      errores.push("El turno seleccionado no es válido.");
    }
  }

  // Personas es obligatorio en POST/PUT.
  // En PATCH se valida solamente si está presente.
  if (
    modo !== "parcial" ||
    Object.prototype.hasOwnProperty.call(datos, "personas")
  ) {
    const personas = convertirPersonas(datos.personas);

    if (!Number.isInteger(personas) || personas < 1 || personas > 6) {
      errores.push(
        "La cantidad de personas debe ser un número entero entre 1 y 6."
      );
    } else {
      reserva.personas = personas;
    }
  }

  // Estado es obligatorio en PUT y opcional en PATCH.
  // POST no permite que el cliente asigne estado.
  if (
    modo === "reemplazar" ||
    (modo === "parcial" &&
      Object.prototype.hasOwnProperty.call(datos, "estado"))
  ) {
    if (
      typeof datos.estado !== "string" ||
      !estadosPermitidos.includes(datos.estado)
    ) {
      errores.push("El estado debe ser pendiente o confirmada.");
    } else {
      reserva.estado = datos.estado;
    }
  }

  return {
    errores,
    reserva,
  };
}

function validarReserva(req, res, next) {
  const resultado = validarDatosReserva(req.body, "crear");

  if (resultado.errores.length > 0) {
    const valores = esObjetoPlano(req.body) ? req.body : {};

    const valoresFormulario = {};

    for (const campo of camposCreacion) {
      const valor = valores[campo];

      valoresFormulario[campo] =
        typeof valor === "string" || typeof valor === "number"
          ? String(valor)
          : "";
    }

    return res.status(400).render("reservas/nueva", {
      titulo: "Nueva reserva",
      errores: resultado.errores,
      valores: valoresFormulario,
      salasPermitidas,
      turnosPermitidos,
    });
  }

  req.reservaValidada = resultado.reserva;

  return next();
}

function validarReemplazoWeb(req, res, next) {
  const resultado = validarDatosReserva(req.body, "reemplazar");
  const datosRecibidos = esObjetoPlano(req.body) ? req.body : {};

  // El contexto de edición queda disponible para el manejador central de
  // errores antes de invocar al servicio.
  res.locals.edicion = {
    id: req.params.id,
    errores: resultado.errores,
    valores: valoresComoTexto(camposReemplazo, datosRecibidos),
    salasPermitidas,
    turnosPermitidos,
    estadosPermitidos,
  };

  if (resultado.errores.length > 0) {
    return res.status(400).render("reservas/editar", {
      titulo: "Editar reserva",
      id: req.params.id,
      errores: resultado.errores,
      valores: res.locals.edicion.valores,
      salasPermitidas,
      turnosPermitidos,
      estadosPermitidos,
    });
  }

  req.reservaValidada = resultado.reserva;

  return next();
}

function responderErrorApi(res, errores) {
  return res.status(400).json({
    error: "Datos de reserva inválidos.",
    detalles: errores,
  });
}

function validarReservaApi(req, res, next) {
  const resultado = validarDatosReserva(req.body, "crear");

  if (resultado.errores.length > 0) {
    return responderErrorApi(res, resultado.errores);
  }

  req.reservaValidada = resultado.reserva;

  return next();
}

function validarReemplazoApi(req, res, next) {
  const resultado = validarDatosReserva(req.body, "reemplazar");

  if (resultado.errores.length > 0) {
    return responderErrorApi(res, resultado.errores);
  }

  req.reservaValidada = resultado.reserva;

  return next();
}

function validarParcialApi(req, res, next) {
  const resultado = validarDatosReserva(req.body, "parcial");

  if (resultado.errores.length > 0) {
    return responderErrorApi(res, resultado.errores);
  }

  req.reservaValidada = resultado.reserva;

  return next();
}

function valorTextoSeguro(valor) {
  if (Array.isArray(valor)) {
    return valor.map(String).join(", ");
  }

  return typeof valor === "string" || typeof valor === "number"
    ? String(valor)
    : "";
}

// Formulario parcial (Unidad 12): solamente el campo estado.
function validarCambioEstadoWeb(req, res, next) {
  const datosRecibidos = esObjetoPlano(req.body) ? req.body : {};
  const errores = [];

  for (const campo of Object.keys(datosRecibidos)) {
    if (campo !== "estado") {
      errores.push(`El campo ${campo} no está permitido.`);
    }
  }

  if (!Object.prototype.hasOwnProperty.call(datosRecibidos, "estado")) {
    errores.push("Falta el campo estado.");
  } else if (Array.isArray(datosRecibidos.estado)) {
    errores.push("El campo estado no puede repetirse.");
  } else if (
    typeof datosRecibidos.estado !== "string" ||
    !estadosPermitidos.includes(datosRecibidos.estado)
  ) {
    errores.push("El estado debe ser pendiente o confirmada.");
  }

  const contexto = res.locals.estadoForm ?? {
    id: req.params.id,
    estadoActual: "",
  };

  res.locals.estadoForm = {
    ...contexto,
    id: req.params.id,
    errores,
    valores: { estado: valorTextoSeguro(datosRecibidos.estado) },
    estadosPermitidos,
  };

  if (errores.length > 0) {
    return res.status(400).render("reservas/estado", {
      titulo: "Cambiar estado de la reserva",
      ...res.locals.estadoForm,
    });
  }

  req.estadoValidado = { estado: datosRecibidos.estado };

  return next();
}

// Confirmación de borrado (Unidad 12): solamente confirmar=si.
function validarEliminacionWeb(req, res, next) {
  const datosRecibidos = esObjetoPlano(req.body) ? req.body : {};
  const errores = [];

  for (const campo of Object.keys(datosRecibidos)) {
    if (campo !== "confirmar") {
      errores.push(`El campo ${campo} no está permitido.`);
    }
  }

  if (!Object.prototype.hasOwnProperty.call(datosRecibidos, "confirmar")) {
    errores.push("Falta la confirmación para eliminar.");
  } else if (Array.isArray(datosRecibidos.confirmar)) {
    errores.push("La confirmación no puede repetirse.");
  } else if (datosRecibidos.confirmar !== "si") {
    errores.push("La confirmación debe ser exactamente si.");
  }

  const contexto = res.locals.eliminar ?? {
    id: req.params.id,
    reserva: null,
  };

  res.locals.eliminar = {
    ...contexto,
    id: req.params.id,
    errores,
  };

  if (errores.length > 0) {
    return res.status(400).render("reservas/eliminar", {
      titulo: "Eliminar reserva",
      ...res.locals.eliminar,
    });
  }

  return next();
}

module.exports = {
  prepararAreaReservas,
  validarIdRuta,
  validarReserva,
  validarReemplazoWeb,
  validarCambioEstadoWeb,
  validarEliminacionWeb,
  validarReservaApi,
  validarReemplazoApi,
  validarParcialApi,
  validarDatosReserva,
  salasPermitidas,
  turnosPermitidos,
  estadosPermitidos,
};
