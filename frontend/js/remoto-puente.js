// remoto-puente.js: une el reproductor de la app con los teléfonos conectados (v0.5 Remoto).
//
// - Publica el estado (lo que suena, tiempo, volumen, cola, salida) para la página del
//   teléfono (internal/remoto). Solo mientras haya alguien mirando: Go responde si hay
//   teléfonos conectados; si no hay, se deja de mandar hasta que llegue uno («hola»).
// - Ejecuta las órdenes que llegan del teléfono como si fueran clics en la app.
import { reproductor } from "./motor-audio/reproductor.js";
import { sonido } from "./motor-audio/sonido.js";
import { llamar, escuchar } from "./go.js";
import { paraReproducir } from "./coleccion/canciones.js";

const MAX_COLA = 40; // canciones que se mandan de la cola (las siguientes)

let mirando = false;
let reloj = null;
// Cuántas veces empezó a sonar el PC: el teléfono que suena por su cuenta lo compara con el
// que vio al empezar, y si subió (alguien le dio play al PC) se detiene.
let vecesSono = 0;
let sonabaAntes = reproductor.sonando;
reproductor.addEventListener("estado", () => {
  if (reproductor.sonando && !sonabaAntes) vecesSono++;
  sonabaAntes = reproductor.sonando;
});
// Salidas para el teléfono: se arman solo cuando el teléfono las pide («salidas»).
let salidasPC = [];
let parlantes = [];
let buscando = false;

const resumen = (c) => c && {
  id: c.id, titulo: c.titulo, artista: c.artista, disco: c.disco, portada: c.portada || "", duracionMs: c.duracionMs || 0,
};

function estado() {
  const lista = reproductor.cola.lista();
  const pos = reproductor.cola.pos;
  return {
    cancion: resumen(reproductor.actual),
    sonando: reproductor.sonando,
    vecesSono,
    actual: reproductor.motor.actual,
    total: reproductor.motor.total,
    volumen: reproductor.volumen,
    aleatorio: reproductor.aleatorio,
    repetir: reproductor.repetir,
    salida: sonido.parlante?.nombre || sonido.nombreSalida || "Este PC",
    pos,
    cola: lista.slice(pos + 1, pos + 1 + MAX_COLA).map(resumen),
    salidas: listaSalidas(),
    buscando,
    continuar: reproductor.continuar, // el teléfono hace lo mismo cuando suena allá
    tono: localStorage.getItem("tono") || "barra", // Ajustes › Color de la portada (el teléfono se tiñe salvo «Apagado»)
    hora: Date.now(),
  };
}

// Una sola lista para el teléfono: salidas del PC + aparatos de la red.
function listaSalidas() {
  const enUso = sonido.parlante?.nombre;
  return [
    ...salidasPC.map((x, i) => ({ id: `pc:${i}`, nombre: x.nombre, tipo: "pc", activa: !enUso && x.id === sonido.salida })),
    ...parlantes.map((p, i) => ({ id: `red:${i}`, nombre: p.nombre, tipo: p.tipo || "red", activa: p.nombre === enUso })),
  ];
}

async function buscarSalidas() {
  if (buscando) return;
  buscando = true;
  pronto();
  try {
    salidasPC = sonido.puedeElegirSalida ? await sonido.salidas().catch(() => []) : [{ id: "", nombre: "Este PC" }];
    pronto();
    parlantes = await llamar("musica.Servicio.BuscarParlantes").catch(() => []);
    if (sonido.parlante && !parlantes.some((p) => p.nombre === sonido.parlante.nombre)) parlantes.unshift(sonido.parlante);
  } finally {
    buscando = false;
    pronto();
  }
}

async function elegirSalida(id) {
  const [tipo, i] = String(id).split(":");
  if (tipo === "pc" && salidasPC[i]) await sonido.ponerSalida(salidasPC[i].id, salidasPC[i].nombre);
  if (tipo === "red" && parlantes[i] && parlantes[i].nombre !== sonido.parlante?.nombre) await sonido.usarParlante(parlantes[i]);
}

// Canciones de un disco, listas para el reproductor.
async function delDisco(id) {
  const discos = await llamar("musica.Servicio.Discos");
  const d = discos.find((x) => x.id === Number(id));
  if (!d) return [];
  return paraReproducir(await llamar("musica.Servicio.Canciones", d.id), d);
}

async function publicar() {
  clearTimeout(reloj);
  reloj = null;
  try {
    mirando = await llamar("musica.Servicio.PublicarRemoto", estado());
  } catch {
    mirando = false;
  }
}

// Varios cambios seguidos (cola + estado + tiempo) se mandan juntos.
function pronto() {
  if (!reloj) reloj = setTimeout(publicar, 60);
}

for (const ev of ["cambio", "estado"]) reproductor.addEventListener(ev, () => mirando && pronto());
sonido.addEventListener("cambio", () => mirando && pronto());
// El tiempo avanza: una vez por segundo basta (el teléfono interpola entre medio).
setInterval(() => { if (mirando && reproductor.sonando) pronto(); }, 1000);

const ORDENES = {
  hola: () => {},
  alternar: () => reproductor.alternar(),
  pausar: () => { if (reproductor.sonando) reproductor.alternar(); }, // la música pasó al teléfono
  escucha: (id) => llamar("musica.Servicio.RegistrarEscucha", Number(id)), // se oyó en el teléfono
  siguiente: () => reproductor.siguiente(),
  anterior: () => reproductor.anterior(),
  volumen: (v) => reproductor.ponerVolumen(Number(v)),
  buscar: (v) => reproductor.buscar(Number(v)),
  irA: (v) => reproductor.irA(reproductor.cola.pos + 1 + Number(v)), // v = índice en la cola mandada
  aleatorio: () => reproductor.alternarAleatorio(),
  repetir: () => reproductor.cambiarRepetir(),
  // Desde la colección del teléfono: valor = { disco, cancion? (id), inicio? }
  reproducirDisco: async (v) => {
    const cs = await delDisco(v?.disco);
    if (cs.length) reproductor.reproducir(cs, Math.max(0, cs.findIndex((c) => c.id === v.cancion)));
  },
  alFinal: async (v) => {
    const cs = (await delDisco(v?.disco)).filter((c) => !v.cancion || c.id === v.cancion);
    if (cs.length) reproductor.agregarAlFinal(cs);
  },
  aContinuacion: async (v) => {
    const cs = (await delDisco(v?.disco)).filter((c) => !v.cancion || c.id === v.cancion);
    if (cs.length) reproductor.reproducirAContinuacion(cs);
  },
  salidas: () => buscarSalidas(),
  salida: (v) => elegirSalida(v),
};

escuchar("musica:remoto", (o) => {
  const hacer = ORDENES[o?.accion];
  if (!hacer) return;
  mirando = true; // alguien está usando el teléfono
  Promise.resolve(hacer(o.valor)).catch(() => {}).finally(pronto);
});
