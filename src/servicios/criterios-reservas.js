const permitidos = ["q", "sala", "orden", "pagina", "limite"];

const ordenesPermitidos = ["estudiante", "personas-asc", "personas-desc"];

function crearError(mensaje, detalles = []) {
  const error = new Error(mensaje);

  error.status = 400;
  error.codigo = "ENTRADA_INVALIDA";
  error.detalles = detalles;

  return error;
}

function leerTexto(nombre, valor, maximo) {
  if (typeof valor !== "string") {
    throw crearError(
      `El parámetro ${nombre} debe enviarse una sola vez y como texto.`,
      [`${nombre}: no se aceptan valores repetidos ni objetos.`]
    );
  }

  const texto = valor.trim();

  if (texto.length > maximo) {
    throw crearError(
      `El parámetro ${nombre} no puede superar los ${maximo} caracteres.`,
      [`${nombre}: longitud recibida ${texto.length}.`]
    );
  }

  return texto;
}

function leerEntero(nombre, valor, minimo, maximo) {
  const texto = typeof valor === "string" ? valor.trim() : "";

  if (!/^\d+$/.test(texto)) {
    throw crearError(
      `El parámetro ${nombre} debe ser un entero entre ${minimo} y ${maximo}.`,
      [`${nombre}: se recibió ${JSON.stringify(valor)}.`]
    );
  }

  const numero = Number(texto);

  if (!Number.isSafeInteger(numero) || numero < minimo || numero > maximo) {
    throw crearError(
      `El parámetro ${nombre} debe ser un entero entre ${minimo} y ${maximo}.`,
      [`${nombre}: se recibió ${JSON.stringify(valor)}.`]
    );
  }

  return numero;
}

function leerCriterios(query = {}) {
  const nombres = Object.keys(query);

  for (const nombre of nombres) {
    if (!permitidos.includes(nombre)) {
      throw crearError(`El parámetro ${nombre} no está permitido.`, [
        `Parámetros permitidos: ${permitidos.join(", ")}.`,
      ]);
    }
  }

  for (const nombre of nombres) {
    if (typeof query[nombre] !== "string") {
      throw crearError(
        `El parámetro ${nombre} debe enviarse una sola vez y como texto.`,
        [`${nombre}: no se aceptan valores repetidos ni objetos.`]
      );
    }
  }

  const q = leerTexto("q", query.q ?? "", 60);
  const sala = leerTexto("sala", query.sala ?? "", 80);

  const orden =
    query.orden === undefined
      ? "estudiante"
      : leerTexto("orden", query.orden, 20);

  if (!ordenesPermitidos.includes(orden)) {
    throw crearError("El orden solicitado no es válido.", [
      `Orden recibido: ${JSON.stringify(orden)}.`,
    ]);
  }

  const pagina =
    query.pagina === undefined
      ? 1
      : leerEntero("pagina", query.pagina, 1, 1000);

  const limite =
    query.limite === undefined ? 2 : leerEntero("limite", query.limite, 1, 20);

  return { q, sala, orden, pagina, limite };
}

module.exports = { leerCriterios };
