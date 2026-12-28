// app.js: arranca la app, la conecta con el PC y con el reproductor del teléfono, y cambia de pantalla.
//
//   inicio.js     Inicio de Música, lo que se ve al abrir
//   guardado.js   qué canciones se guardan, sus marcas verdes y la pantalla «En este iPhone»
//   sonando.js    la pantalla de lo que suena, con la letra y la cola
//   flujo.js      Cover Flow al girar el teléfono
//   puente.js     la conversación con Swift
// Colección, el detalle de un disco, Descubridor y Ensayo son los del Remoto (frontend/remoto).
import { iconos } from "./js/iconos.js";
import { elegirDisco } from "./js/motor-audio/continuar.js";
import { alAvisar, pedir } from "./puente.js";
import { aparato, estado, sePuedeTocar } from "./estado.js";
import { $, app, abrirHoja, alLlegarEstado, avisar, leerDisco, puntos, texto } from "./remoto/comun.js";
import { abrirDisco, alAbrirDetalle, buscarEnColeccion, discosDeLaColeccion, marcarSonando, mostrarColeccion } from "./remoto/coleccion.js";
import { alCambiarEstado, mostrarDescubridor, pararMuestra } from "./remoto/descubridor.js";
import { activarAfinador } from "./remoto/afinador.js";
import { activarMetronomo } from "./remoto/metronomo.js";
import { abrirSonando, cerrarSonando, pintarSonando } from "./sonando.js";
import { mostrarInicio } from "./inicio.js";
import { cambioConexion, cambioBiblioteca, cambioGuardadas, mostrarGuardado, pintarMarcas, sincronizar } from "./guardado.js";
import { iniciarFlujo } from "./flujo.js";

// Modo claro u oscuro: el del teléfono.
const oscuro = matchMedia("(prefers-color-scheme: dark)");
const aplicarModo = () => { document.documentElement.dataset.modo = oscuro.matches ? "oscuro" : "claro"; };
aplicarModo();
oscuro.addEventListener("change", aplicarModo);

// ---------- Lo que suena ----------
let aqui = null;   // el estado del reproductor del teléfono
let remoto = null; // el del PC
let muestra = null; // { audio, url }: una muestra del Descubridor

export const enviarPC = (accion, valor) => pedir("mandar", { ruta: "orden", cuerpo: JSON.stringify({ accion, valor }) })
  .catch(() => avisar("Sin conexión con el PC"));

// comun.js avisa «Sonando» después de mandar la orden: un problema se cuenta justo después.
const avisarDespues = (t) => setTimeout(() => avisar(t));
function conLasQueSuenan(canciones, hacer) {
  const cs = canciones.filter(sePuedeTocar);
  if (cs.length) hacer(cs);
  else avisarDespues(`Sin el PC solo suena lo que está en el ${aparato}`);
}
const AQUI = {
  reproducir: (v, canciones) => conLasQueSuenan(canciones, (cs) => {
    pararMuestraAqui();
    pedir("reproducir", { canciones: cs, inicio: Math.max(0, cs.findIndex((c) => c.id === v.inicio)), alAzar: v.alAzar });
  }),
  aContinuacion: (v, canciones) => conLasQueSuenan(canciones, (cs) => pedir("aContinuacion", { canciones: cs })),
  alFinal: (v, canciones) => conLasQueSuenan(canciones, (cs) => pedir("alFinal", { canciones: cs })),
  muestra: (url) => tocarMuestraAqui(url),
};
for (const a of ["alternar", "siguiente", "anterior", "irA", "buscar", "adelantar", "aleatorio", "repetir"]) {
  AQUI[a] = (valor) => { pararMuestraAqui(); pedir(a, { valor }); };
}
app.mandar = (accion, valor, canciones) => {
  // El PC no puede tocar lo que solo está en el aparato.
  if (accion === "reproducir" && canciones.every((c) => c.id < 0)) traerAqui();
  return estado.donde === "aqui" && AQUI[accion]
    ? AQUI[accion](valor, canciones) : enviarPC(accion, valor);
};

function pararMuestraAqui() {
  if (!muestra) return;
  muestra.audio.pause();
  muestra = null;
  mezclar();
}
function tocarMuestraAqui(url) {
  pararMuestraAqui();
  if (!url) return;
  const m = { audio: new Audio(url), url };
  const fin = () => { if (muestra === m) pararMuestraAqui(); };
  m.audio.addEventListener("ended", fin);
  muestra = m;
  pedir("pausar");
  m.audio.play().catch(() => { if (muestra === m) avisar("No se pudo tocar la muestra"); fin(); });
  mezclar();
}

// El estado que se ve: el del teléfono o el del PC, según dónde suene.
function mezclar() {
  if (estado.donde === "pc" && !remoto) estado.donde = "aqui";
  const e = estado.donde === "pc" ? remoto : { ...(aqui || {}), salida: `Este ${aparato}`, muestra: muestra?.url || "", vuelta: remoto?.vuelta, tono: remoto?.tono };
  app.est = e;
  $("mini").hidden = !e.cancion;
  pintarSonando(e);
  marcarSonando(e.cancion?.id);
  alCambiarEstado();
}

let sonaba = false;
let sonoEn = 0;      // cuándo empezó a sonar el teléfono
let vecesPC = null;  // cuántas veces había empezado a sonar el PC
alAvisar("musica", (e) => {
  aqui = { ...e, hora: Date.now() };
  if (e.sonando && !sonaba) {
    sonoEn = Date.now();
    vecesPC = remoto?.vecesSono ?? null;
    estado.donde = "aqui";
  }
  sonaba = e.sonando;
  mezclar();
  reservarDisco();
});
alAvisar("aviso", avisar);

alAvisar("estado", (crudo) => {
  remoto = { ...JSON.parse(crudo), hora: Date.now() };
  if (remoto.plantillas !== undefined) localStorage.setItem("afinador.plantillas", remoto.plantillas);
  if (remoto.continuar !== undefined) localStorage.setItem("app.continuar", remoto.continuar ? "si" : "no");
  // Alguien le dio play al PC mientras sonaba el teléfono: el teléfono se pausa.
  vecesPC ??= remoto.vecesSono;
  if (aqui?.sonando && remoto.sonando && remoto.vecesSono > vecesPC && Date.now() - sonoEn > 4000) {
    pedir("pausar");
    estado.donde = "pc";
    avisar("La música volvió al PC");
  }
  alLlegarEstado(remoto);
  mezclar();
});

// ---------- Seguir con otro disco al terminar ----------
// Con la pantalla bloqueada la página duerme: por eso Swift tiene siempre dos discos de reserva.
const recientes = [];
let eligiendo = false;
async function reservarDisco() {
  if (eligiendo || !aqui?.sonando || aqui.repetir !== "no" || aqui.reservas >= 2 || localStorage.getItem("app.continuar") === "no") return;
  eligiendo = true;
  try {
    const cola = [aqui.cancion, ...aqui.cola];
    const d = elegirDisco(await discosDeLaColeccion(), cola.at(-1), new Set([...recientes, ...cola.map((c) => c.discoId)]));
    if (!d) return;
    recientes.push(d.id);
    if (recientes.length > 20) recientes.shift();
    const cs = (await leerDisco(d)).filter(sePuedeTocar);
    if (cs.length) await pedir("reservar", { canciones: cs });
  } catch { /* se intenta de nuevo con el próximo cambio */ } finally { eligiendo = false; }
}

// ---------- Dónde suena ----------
$("salida").onclick = () => {
  if (estado.conectado) enviarPC("salidas");
  abrirHoja("Dónde suena", [
    { icono: iconos.nota, texto: `Este ${aparato}`, marcada: estado.donde === "aqui", hacer: traerAqui },
    { icono: iconos.volumen, texto: "AirPlay o audífonos…", hacer: () => { traerAqui(); pedir("airplay"); } },
    ...(estado.conectado ? [{ icono: iconos.windows, texto: "El PC", detalle: remoto?.salida, marcada: estado.donde === "pc", hacer: llevarAlPC }] : []),
  ]);
};
// Al cambiar de lugar se lleva la canción, el punto y la cola.
const segundoDe = (e) => (e.actual || 0) + (e.sonando ? (Date.now() - e.hora) / 1000 : 0);
function traerAqui() {
  if (estado.donde === "aqui") return;
  estado.donde = "aqui";
  if (remoto?.sonando && remoto.cancion) pedir("reproducir", { canciones: [remoto.cancion, ...(remoto.cola || [])], inicio: 0, desde: segundoDe(remoto), alAzar: false });
  mezclar();
}
async function llevarAlPC() {
  if (estado.donde === "pc") return;
  const llevar = aqui?.sonando && aqui.cancion.id > 0 ? { canciones: [aqui.cancion, ...aqui.cola].map((c) => c.id).filter((id) => id > 0), t: segundoDe(aqui) } : null;
  estado.donde = "pc";
  await pedir("pausar");
  if (llevar) {
    await enviarPC("reproducir", { canciones: llevar.canciones, inicio: llevar.canciones[0], alAzar: false });
    await enviarPC("buscar", llevar.t);
  }
  mezclar();
}

// ---------- Conexión ----------
alAvisar("conexion", (si) => {
  estado.conectado = si;
  if (!si) { remoto = null; vecesPC = null; }
  pintarConexion();
  cambioConexion();
  mezclar();
  mostrar(vista); // lo que se ve cambia: con PC está todo, sin PC lo guardado
  if (si) sincronizar();
});
alAvisar("guardadas", cambioGuardadas);
alAvisar("biblioteca", (b) => { cambioBiblioteca(b); mostrar(vista); });

function pintarConexion() {
  document.documentElement.dataset.pc = estado.conectado ? "si" : "no";
  $("conexion").innerHTML = `${iconos.windows}<span>${estado.conectado ? "PC conectado" : estado.direccion ? "Sin PC" : "Conectar"}</span>`;
}
async function conectar(direccion) {
  if (!direccion) return;
  avisar("Conectando…");
  try {
    estado.direccion = await pedir("conectar", { direccion });
    avisar("PC conectado");
  } catch (e) { avisar(e.message); }
}
export async function abrirConexion() {
  const nota = estado.conectado || !estado.direccion ? "" : await pedir("problema").catch(() => "");
  abrirHoja(estado.conectado ? "PC conectado" : "Conectar con el PC", [
    { icono: iconos.buscar, texto: "Leer código QR", hacer: () => pedir("leerQR").then(conectar, (e) => avisar(e.message)) },
  ], { cabecera: `<form class="hoja-forma"><input type="url" value="${texto(estado.direccion)}" placeholder="http://…:47810/…" autocomplete="off" autocapitalize="off" spellcheck="false" aria-label="Dirección del Remoto"><button class="primario">Conectar</button></form>`, nota });
  $("hoja-contenido").querySelector("form").onsubmit = (e) => {
    e.preventDefault();
    const direccion = e.target.querySelector("input").value;
    $("hoja-fondo").click();
    conectar(direccion);
  };
}
$("conexion").onclick = abrirConexion;

// ---------- Pantallas ----------
const PESTANAS = [
  { id: "coleccion", nombre: "Colección", icono: iconos.coleccion },
  { id: "descubridor", nombre: "Descubridor", icono: iconos.descubridor },
  { id: "ensayo", nombre: "Ensayo", icono: iconos.ensayo },
];
const NOMBRES = { inicio: "Inicio", guardado: `En este ${aparato}`, ...Object.fromEntries(PESTANAS.map((p) => [p.id, p.nombre])) };
const VISTAS = [...Object.keys(NOMBRES), "detalle"];
const AL_MOSTRAR = {
  inicio: mostrarInicio, coleccion: mostrarColeccion, descubridor: mostrarDescubridor, guardado: mostrarGuardado,
  ensayo: () => mostrarHerramienta(herramienta),
};
let vista = "inicio";
let origen = "inicio"; // desde dónde se abrió el detalle
const alturas = {};    // hasta dónde se había bajado en cada pantalla
function mostrar(v) {
  const cambia = v !== vista;
  if (cambia) {
    alturas[vista] = scrollY;
    if (vista === "descubridor") pararMuestra();
    if (vista === "ensayo") apagarHerramienta();
    if (v === "detalle") origen = vista;
  }
  vista = v;
  document.body.dataset.vista = v;
  for (const x of VISTAS) $(`vista-${x}`).hidden = x !== v;
  const pestana = v === "detalle" ? origen : v;
  $("pestanas").querySelectorAll("button").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.vista === pestana)));
  $("volver").innerHTML = `${iconos.volver}<span>${NOMBRES[origen]}</span>`;
  AL_MOSTRAR[v]?.();
  if (cambia) scrollTo(0, v === "detalle" ? 0 : alturas[v] || 0);
}
export function irA(v, herramientaPedida) {
  if (herramientaPedida) herramienta = herramientaPedida;
  cerrarSonando();
  mostrar(v);
}
$("pestanas").innerHTML = PESTANAS.map((p) => `<button data-vista="${p.id}">${p.icono}<span>${p.nombre}</span></button>`).join("");
$("pestanas").onclick = (e) => {
  const v = e.target.closest("[data-vista]")?.dataset.vista;
  if (v) irA(v);
};
$("a-inicio").onclick = () => irA("inicio");
$("volver").onclick = () => mostrar(origen);
alAbrirDetalle(() => { cerrarSonando(); mostrar("detalle"); });
app.verDisco = abrirDisco;
app.verArtista = (nombre) => { irA("coleccion"); buscarEnColeccion(nombre); };
$("mini-abrir").onclick = abrirSonando;

for (const [id, icono] of [["detalle-azar", "aleatorio"], ["detalle-siguiente", "aContinuacion"], ["detalle-final", "alFinal"]]) $(id).innerHTML = iconos[icono];
$("detalle-tocar").innerHTML = `${iconos.reproducir}<span>Reproducir</span>`;
$("detalle-mas").innerHTML = puntos;

// ---------- Ensayo ----------
// Solo trabaja la herramienta que se ve: al salir se calla el metrónomo o se cierra el micrófono.
const HERRAMIENTAS = {
  afinador: (caja) => activarAfinador(caja, { sonando: () => !!app.est?.sonando, pausar: () => app.mandar("alternar") }, { abrirSolo: false }),
  metronomo: activarMetronomo,
};
let herramienta = localStorage.getItem("ensayo.pestana") === "metronomo" ? "metronomo" : "afinador";
let encendida = "";
let apagar = null;
function apagarHerramienta() { apagar?.(); apagar = null; encendida = ""; }
function mostrarHerramienta(id) {
  if (encendida === id) return;
  apagarHerramienta();
  herramienta = encendida = id;
  localStorage.setItem("ensayo.pestana", id);
  document.querySelectorAll("[data-herramienta]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.herramienta === id)));
  apagar = HERRAMIENTAS[id]($("ensayo"));
}
document.querySelectorAll("[data-herramienta]").forEach((b) => { b.onclick = () => mostrarHerramienta(b.dataset.herramienta); });
// Fuera de la app no se escucha: Swift cierra el micrófono y el Afinador vuelve a empezar.
document.addEventListener("visibilitychange", () => {
  if (vista !== "ensayo" || herramienta !== "afinador") return;
  if (document.hidden) apagarHerramienta(); else mostrarHerramienta(herramienta);
});

// ---------- Arranque ----------
iniciarFlujo(() => vista !== "ensayo");
pintarConexion();
pedir("inicio").then((i) => {
  estado.direccion = i.direccion;
  estado.conectado = i.conectado;
  aqui = { ...i.musica, hora: Date.now() };
  sonaba = aqui.sonando;
  cambioBiblioteca(i.biblioteca);
  cambioGuardadas(i.guardadas);
  cambioConexion();
  pintarConexion();
  mezclar();
  mostrar("inicio");
  pintarMarcas();
  if (estado.conectado) sincronizar();
}, (e) => avisar(e.message));
