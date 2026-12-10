const VENTANA_MS = 15 * 60 * 1000;
const MAX_FALLOS = 5;

// Contador local en memoria, compartido por el login web y el de la API.
// No es el almacén de sesiones: si el proceso se reinicia, el contador
// vuelve a cero. Varias personas pueden compartir una misma IP.
const intentos = new Map();

function limpiarVencidos(ahora) {
  for (const [ip, registro] of intentos) {
    if (ahora - registro.desde >= VENTANA_MS) {
      intentos.delete(ip);
    }
  }
}

function estadoIngreso(ip) {
  const ahora = Date.now();

  limpiarVencidos(ahora);

  const registro = intentos.get(ip);

  if (!registro || registro.fallos < MAX_FALLOS) {
    return {
      bloqueado: false,
      restantes: registro ? MAX_FALLOS - registro.fallos : MAX_FALLOS,
    };
  }

  return {
    bloqueado: true,
    restantes: 0,
    retryAfter: Math.max(
      1,
      Math.ceil((registro.desde + VENTANA_MS - ahora) / 1000)
    ),
  };
}

function registrarFallo(ip) {
  const ahora = Date.now();
  const registro = intentos.get(ip);

  if (!registro || ahora - registro.desde >= VENTANA_MS) {
    intentos.set(ip, { fallos: 1, desde: ahora });
    return;
  }

  registro.fallos += 1;
}

function limpiarIntentos(ip) {
  intentos.delete(ip);
}

module.exports = {
  VENTANA_MS,
  MAX_FALLOS,
  estadoIngreso,
  registrarFallo,
  limpiarIntentos,
};
