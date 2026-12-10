const crearApp = require("./app");

const crearServicioReservas = require("./servicios/reservas");

const crearControladorReservas = require("./controladores/reservas");

const crearControladorReservasApi = require("./controladores/reservas-api");

const { Usuario } = require("./modelos/usuario");

const Reserva = require("./modelos/reserva");

const {
  conectarBaseDatos,
  desconectarBaseDatos,
} = require("./config/base-datos");

const { puerto, formatoMorgan } = require("./config/entorno");

// Servicio de reservas persistente
const servicioReservas = crearServicioReservas();

// Controlador HTML
const controladorReservas = crearControladorReservas(servicioReservas);

// Controlador API JSON
const controladorReservasApi = crearControladorReservasApi(servicioReservas);

let servidor;
let cerrando = false;

// Iniciar MongoDB antes de escuchar solicitudes
async function iniciar() {
  try {
    await conectarBaseDatos();

    await Usuario.init();
    await Reserva.init();

    // La app se crea después de conectar: el almacén de sesiones usa el
    // cliente ya conectado de Mongoose (sin abrir otra conexión).
    const app = crearApp({
      controladorReservas,
      controladorReservasApi,
      formatoMorgan,
    });

    servidor = app.listen(puerto, () => {
      console.log(`Servidor ejecutándose en http://localhost:${puerto}`);
    });
  } catch (error) {
    console.error("No se pudo iniciar el servidor:", error.message);

    process.exitCode = 1;

    await desconectarBaseDatos();
  }
}

// Cierre ordenado
async function cerrarServidor(senal) {
  if (cerrando) {
    return;
  }

  cerrando = true;

  console.log(`Cerrando servidor por ${senal}...`);

  try {
    if (servidor && servidor.listening) {
      await new Promise((resolve) => {
        servidor.close((error) => {
          if (error && error.code !== "ERR_SERVER_NOT_RUNNING") {
            console.error("Error al cerrar el servidor HTTP:", error.message);
          }

          resolve();
        });
      });
    }

    await desconectarBaseDatos();

    console.log("Servidor cerrado correctamente.");
    process.exit(0);
  } catch (error) {
    console.error("Error durante el cierre del servidor:", error.message);

    process.exit(1);
  }
}

// Señal Ctrl + C
process.on("SIGINT", () => {
  void cerrarServidor("SIGINT");
});

// Señal de terminación
process.on("SIGTERM", () => {
  void cerrarServidor("SIGTERM");
});

// Iniciar aplicación
void iniciar();
