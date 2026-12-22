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
import { esFavorita, marcarFavoritas } from "./favoritos.js";
import { vuelta, otraVuelta } from "./paginas/descubridor.js";

const MAX_COLA = 40; // canciones que se mandan de la cola (las siguientes)

let version = "";
llamar("app.Servicio.InfoVersion").then((v) => { version = JSON.stringify(v); }).catch(() => {});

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
  id: c.id, titulo: c.titulo, artista: c.artista, disco: c.disco, discoId: c.discoId, portada: c.portada || "", color: c.color,
  genero: c.genero, duracionMs: c.duracionMs || 0, favorita: esFavorita(c), calificacion: c.calificacion || 0, tieneLetra: !!c.tieneLetra,
};

// Muestra del Descubridor que está sonando (la dirección de Apple; "" = ninguna).
let muestra = "";
reproductor.addEventListener("muestra", (e) => {
  muestra = e.detail.sonando ? new URL(e.detail.url, location.href).searchParams.get("u") : "";
  if (mirando) pronto();
});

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
    muestra,
    vuelta: vuelta(), // «Actualizar» del Descubridor
    tono: localStorage.getItem("tono") || "barra", // Ajustes › Color de la portada (el teléfono se tiñe salvo «Apagado»)
    plantillas: localStorage.getItem("afinador.plantillas") || "[]", // las afinaciones propias, para el Afinador del teléfono
    version, // si cambia, el teléfono recarga su página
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

// Las canciones que nombra una orden: { canciones: [ids] } (listas, mezclas…) o
// { disco, cancion? }. Llegan solo los ids y aquí se buscan enteras, con los datos de hoy.
async function pedidas(v) {
  if (v?.canciones) {
    const todas = new Map((await llamar("musica.Servicio.TodasLasCanciones")).map((c) => [c.id, c]));
    return v.canciones.map((id) => todas.get(id)).filter(Boolean);
  }
  const d = (await llamar("musica.Servicio.Discos")).find((x) => x.id === Number(v?.disco));
  if (!d) return [];
  return paraReproducir(await llamar("musica.Servicio.Canciones", d.id), d).filter((c) => !v.cancion || c.id === v.cancion);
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
for (const ev of ["favoritas", "calificada"]) window.addEventListener(ev, () => mirando && pronto());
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
  adelantar: (v) => reproductor.adelantar(Number(v)),
  // Desde la colección del teléfono: valor = { canciones: [ids], inicio?, alAzar? }
  reproducir: async (v) => {
    const cs = await pedidas(v);
    if (!cs.length) return;
    if (v.alAzar !== undefined && reproductor.aleatorio !== v.alAzar) reproductor.alternarAleatorio();
    reproductor.reproducir(cs, Math.max(0, cs.findIndex((c) => c.id === v.inicio)));
  },
  alFinal: async (v) => {
    const cs = await pedidas(v);
    if (cs.length) reproductor.agregarAlFinal(cs);
  },
  aContinuacion: async (v) => {
    const cs = await pedidas(v);
    if (cs.length) reproductor.reproducirAContinuacion(cs);
  },
  // El corazón y las estrellas pasan por la app (y no directo a Go) para que se repinten aquí también.
  favorita: (v) => marcarFavoritas(v.canciones, !!v.si),
  calificar: async (v) => {
    await llamar("musica.Servicio.Calificar", Number(v.id), Number(v.n));
    window.dispatchEvent(new CustomEvent("calificada", { detail: { id: Number(v.id), n: Number(v.n) } }));
  },
  muestra: (url) => (url ? reproductor.tocarMuestra(url) : reproductor.pararMuestra()),
  otraVuelta: () => otraVuelta(),
  salidas: () => buscarSalidas(),
  salida: (v) => elegirSalida(v),
};

escuchar("musica:remoto", (o) => {
  const hacer = ORDENES[o?.accion];
  if (!hacer) return;
  mirando = true; // alguien está usando el teléfono
  Promise.resolve(hacer(o.valor)).catch(() => {}).finally(pronto);
});
