const mongoose = require("mongoose");
const Reserva = require("../modelos/reserva");

const salasPermitidas = ["Sala Norte", "Sala Sur", "Sala Multimedia"];

const turnosPermitidos = ["Mañana", "Tarde", "Noche"];

const estadosPermitidos = ["pendiente", "confirmada"];

const camposPublicos =
  "propietario estudiante email sala fecha turno personas estado";

function idPropietario(valor) {
  if (!valor) {
    return null;
  }

  if (typeof valor === "object" && valor._id) {
    return valor._id.toString();
  }

  return valor.toString();
}

function convertirReserva(documento) {
  return {
    id: documento._id.toString(),
    propietario: idPropietario(documento.propietario),
    estudiante: documento.estudiante,
    email: documento.email,
    sala: documento.sala,
    fecha: documento.fecha,
    turno: documento.turno,
    personas: documento.personas,
    estado: documento.estado,
  };
}

function validarId(id) {
  if (!mongoose.isObjectIdOrHexString(id)) {
    const error = new Error("El identificador de la reserva no es válido.");
    error.status = 400;
    throw error;
  }
}

function crearErrorPropiedad(mensaje, estadoPermiso) {
  const error = new Error(mensaje);
  error.estadoPermiso = estadoPermiso;
  throw error;
}

async function comprobarPropiedad(id, usuarioId) {
  validarId(id);

  if (!mongoose.isObjectIdOrHexString(usuarioId)) {
    crearErrorPropiedad("Iniciá sesión para continuar.", 401);
  }

  const documento = await Reserva.findById(id).select("propietario").lean();

  if (!documento) {
    crearErrorPropiedad("La reserva solicitada no existe.", 404);
  }

  if (idPropietario(documento.propietario) !== usuarioId) {
    crearErrorPropiedad(
      "Solo la cuenta creadora puede realizar esta acción.",
      403
    );
  }

  return documento;
}

// El fragmento buscado se trata como texto literal: signos como +, [, .*
// no deben interpretarse como expresión regular ni como operador.
function escaparExpresionRegular(texto) {
  return texto.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function crearServicioReservas() {
  async function listar(sala) {
    const criterio = {};

    if (sala !== undefined) {
      criterio.sala = sala;
    }

    const reservas = await Reserva.find(criterio).select(camposPublicos).lean();

    return reservas.map(convertirReserva);
  }

  async function consultar({
    sala,
    orden = "estudiante",
    pagina = 1,
    limite = 2,
  } = {}) {
    const filtro = {};

    if (sala !== undefined) {
      filtro.sala = sala.trim();
    }

    let criterioOrden = { estudiante: 1, _id: 1 };

    if (orden === "personas-asc") {
      criterioOrden = { personas: 1, _id: 1 };
    }

    if (orden === "personas-desc") {
      criterioOrden = { personas: -1, _id: 1 };
    }

    const salto = (pagina - 1) * limite;

    const total = await Reserva.countDocuments(filtro);

    const reservas = await Reserva.find(filtro)
      .select(camposPublicos)
      .sort(criterioOrden)
      .skip(salto)
      .limit(limite)
      .lean();

    return {
      datos: reservas.map(convertirReserva),
      pagina,
      limite,
      total,
      paginas: Math.ceil(total / limite),
    };
  }

  async function buscar({
    q = "",
    sala = "",
    orden = "estudiante",
    pagina = 1,
    limite = 2,
  } = {}) {
    const filtro = {};

    if (q !== "") {
      filtro.estudiante = new RegExp(escaparExpresionRegular(q), "i");
    }

    if (sala !== "") {
      filtro.sala = sala;
    }

    let criterioOrden = { estudiante: 1, _id: 1 };

    if (orden === "personas-asc") {
      criterioOrden = { personas: 1, _id: 1 };
    }

    if (orden === "personas-desc") {
      criterioOrden = { personas: -1, _id: 1 };
    }

    const salto = (pagina - 1) * limite;

    const total = await Reserva.countDocuments(filtro);

    const reservas = await Reserva.find(filtro)
      .select(camposPublicos)
      .sort(criterioOrden)
      .skip(salto)
      .limit(limite)
      .lean();

    return {
      datos: reservas.map(convertirReserva),
      pagina,
      limite,
      total,
      paginas: Math.ceil(total / limite),
    };
  }

  async function buscarPorId(id) {
    validarId(id);

    const reserva = await Reserva.findById(id).select(camposPublicos).lean();

    return reserva ? convertirReserva(reserva) : null;
  }

  async function obtenerAutor(id, usuarioId) {
    await comprobarPropiedad(id, usuarioId);

    const documento = await Reserva.findOne({
      _id: id,
      propietario: usuarioId,
    })
      .populate("propietario", "email")
      .lean();

    if (!documento?.propietario) {
      return null;
    }

    return {
      id: documento.propietario._id.toString(),
      email: documento.propietario.email,
    };
  }

  async function contar() {
    return Reserva.countDocuments({});
  }

  async function crear(datos, usuarioId) {
    if (!mongoose.isObjectIdOrHexString(usuarioId)) {
      crearErrorPropiedad("Iniciá sesión para continuar.", 401);
    }

    // La identidad sale de la sesión. Si el cliente envía un propietario,
    // el validador no lo copia y el servidor asigna el de la cuenta activa.
    const nuevaReserva = new Reserva({
      propietario: usuarioId,
      estudiante: datos.estudiante,
      email: datos.email,
      sala: datos.sala,
      fecha: datos.fecha,
      turno: datos.turno,
      personas: datos.personas,
    });

    const reservaGuardada = await nuevaReserva.save();

    return convertirReserva(reservaGuardada.toObject());
  }

  async function reemplazar(id, datos, usuarioId) {
    await comprobarPropiedad(id, usuarioId);

    const reemplazo = {
      propietario: usuarioId,
      estudiante: datos.estudiante,
      email: datos.email,
      sala: datos.sala,
      fecha: datos.fecha,
      turno: datos.turno,
      personas: datos.personas,
      estado: datos.estado,
    };

    const reserva = await Reserva.findOneAndReplace(
      { _id: id, propietario: usuarioId },
      reemplazo,
      {
        returnDocument: "after",
        runValidators: true,
        upsert: false,
      }
    ).lean();

    return reserva ? convertirReserva(reserva) : null;
  }

  async function modificarParcialmente(id, datos, usuarioId) {
    await comprobarPropiedad(id, usuarioId);

    const cambios = {};

    if (Object.prototype.hasOwnProperty.call(datos, "personas")) {
      cambios.personas = datos.personas;
    }

    if (Object.prototype.hasOwnProperty.call(datos, "estado")) {
      cambios.estado = datos.estado;
    }

    const reserva = await Reserva.findOneAndUpdate(
      { _id: id, propietario: usuarioId },
      { $set: cambios },
      {
        returnDocument: "after",
        runValidators: true,
        upsert: false,
      }
    ).lean();

    return reserva ? convertirReserva(reserva) : null;
  }

  async function eliminar(id, usuarioId) {
    await comprobarPropiedad(id, usuarioId);

    const resultado = await Reserva.deleteOne({
      _id: id,
      propietario: usuarioId,
    });

    return resultado.deletedCount === 1;
  }

  function obtenerSalasPermitidas() {
    return salasPermitidas;
  }

  function obtenerTurnosPermitidos() {
    return turnosPermitidos;
  }

  function obtenerEstadosPermitidos() {
    return estadosPermitidos;
  }

  return {
    listar,
    consultar,
    buscar,
    buscarPorId,
    comprobarPropiedad,
    obtenerAutor,
    contar,
    crear,
    reemplazar,
    modificarParcialmente,
    eliminar,
    obtenerSalasPermitidas,
    obtenerTurnosPermitidos,
    obtenerEstadosPermitidos,
  };
}

module.exports = crearServicioReservas;
module.exports.escaparExpresionRegular = escaparExpresionRegular;
