const {
  conectarBaseDatos,
  desconectarBaseDatos,
} = require("../src/config/base-datos");

const { Usuario } = require("../src/modelos/usuario");
const Reserva = require("../src/modelos/reserva");

// Datos ficticios de la Unidad 15. Las cuentas deben existir: el script no
// guarda contraseñas ni crea usuarios con credenciales escritas en el repo.
const cuentas = ["ana15@example.com", "bruno15@example.com"];

const reservasPractica = [
  // Ana: dos reservas permanentes y una descartable para la prueba de DELETE.
  {
    cuenta: "ana15@example.com",
    estudiante: "Ana Alba",
    email: "ana.alba@example.com",
    sala: "Sala Norte",
    fecha: "2026-12-15",
    turno: "Mañana",
    personas: 2,
  },
  {
    cuenta: "ana15@example.com",
    estudiante: "Ana Berta",
    email: "ana.berta@example.com",
    sala: "Sala Sur",
    fecha: "2026-12-15",
    turno: "Tarde",
    personas: 3,
  },
  {
    cuenta: "ana15@example.com",
    estudiante: "Ana Descartable",
    email: "ana.descartable@example.com",
    sala: "Sala Multimedia",
    fecha: "2026-12-16",
    turno: "Noche",
    personas: 1,
  },
  // Bruno: dos reservas permanentes y una descartable para la prueba de DELETE.
  {
    cuenta: "bruno15@example.com",
    estudiante: "Bruno Ejemplo",
    email: "bruno.ejemplo@example.com",
    sala: "Sala Norte",
    fecha: "2026-12-15",
    turno: "Mañana",
    personas: 4,
  },
  {
    cuenta: "bruno15@example.com",
    estudiante: "Bruno Segundo",
    email: "bruno.segundo@example.com",
    sala: "Sala Sur",
    fecha: "2026-12-15",
    turno: "Noche",
    personas: 2,
  },
  {
    cuenta: "bruno15@example.com",
    estudiante: "Bruno Descartable",
    email: "bruno.descartable@example.com",
    sala: "Sala Multimedia",
    fecha: "2026-12-16",
    turno: "Tarde",
    personas: 1,
  },
];

async function main() {
  try {
    await conectarBaseDatos();

    const usuarios = new Map();

    for (const email of cuentas) {
      const usuario = await Usuario.findOne({ email })
        .select("_id email")
        .lean();

      if (!usuario) {
        throw new Error(
          `Falta la cuenta ${email}. Registrala desde /auth/registro antes de cargar los datos.`
        );
      }

      usuarios.set(email, usuario);
      console.log(`Cuenta encontrada: ${email}`);
    }

    let creadas = 0;
    let yaExistentes = 0;

    for (const reserva of reservasPractica) {
      const propietario = usuarios.get(reserva.cuenta)._id;

      const resultado = await Reserva.updateOne(
        {
          estudiante: reserva.estudiante,
          email: reserva.email,
          propietario,
        },
        {
          $setOnInsert: {
            propietario,
            estudiante: reserva.estudiante,
            email: reserva.email,
            sala: reserva.sala,
            fecha: reserva.fecha,
            turno: reserva.turno,
            personas: reserva.personas,
            estado: "pendiente",
          },
        },
        { upsert: true, runValidators: true }
      );

      if (resultado.upsertedCount === 1) {
        creadas += 1;
        console.log(`Creada: ${reserva.estudiante} (${reserva.cuenta})`);
      } else {
        yaExistentes += 1;
        console.log(`Ya existía: ${reserva.estudiante} (${reserva.cuenta})`);
      }
    }

    // Registro anterior a la regla de propiedad: se inserta directo en la
    // colección, sin propietario, para comprobar que sigue siendo consultable
    // y que no se puede editar ni eliminar desde la aplicación.
    const yaHayHistorica = await Reserva.countDocuments({
      estudiante: "Reserva Histórica",
      email: "historica@example.com",
    });

    if (yaHayHistorica === 0) {
      await Reserva.collection.insertOne({
        estudiante: "Reserva Histórica",
        email: "historica@example.com",
        sala: "Sala Multimedia",
        fecha: "2026-12-10",
        turno: "Mañana",
        personas: 2,
        estado: "pendiente",
      });

      console.log("Creada: Reserva Histórica (sin propietario)");
    } else {
      console.log("Ya existía: Reserva Histórica (sin propietario)");
    }

    const total = await Reserva.countDocuments({});

    console.log("");
    console.log(`Reservas creadas ahora: ${creadas}`);
    console.log(`Reservas que ya existían: ${yaExistentes}`);
    console.log(`Total en la colección: ${total}`);
  } catch (error) {
    process.exitCode = 1;

    console.error("No se pudieron crear los datos de práctica.");
    console.error("Detalle:", error.message);
  } finally {
    try {
      await desconectarBaseDatos();
    } catch (error) {
      process.exitCode = 1;
      console.error("Error al cerrar la conexión:", error.name);
    }
  }
}

main();
