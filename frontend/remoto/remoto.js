// remoto.js: la página del iPhone o el iPad (v0.5 Remoto; al día en la v0.9).
//
// Recibe el estado del PC por «estado» (Server-Sent Events: el PC avisa cada cambio) y
// manda órdenes por POST a «orden». Todas las rutas son relativas a /<clave>/, así la
// clave queda en la dirección y no hay que escribirla en ningún lado.
//
// Aquí van la conexión, la pantalla Sonando y las pestañas. Lo demás:
//   comun.js        avisos, hojas, favoritas y menús que usan todas
//   coleccion.js    discos, listas y el detalle de un disco, lista o mezcla
//   descubridor.js  el Descubridor
//   afinador.js, metronomo.js   Ensayo
//   local.js        el reproductor propio del teléfono («Dónde suena» › Este iPhone)
import { iconos } from "../js/iconos.js";
import { tonoDe } from "../js/tono.js";
import { leerLetra, lineaActual } from "../js/coleccion/letra.js";
import { Local, nombreAparato } from "./local.js";
import { $, app, texto, reloj, portadaURL, fondo, puntos, avisar, abrirHoja, hojaAbierta, esFavorita, corazon, alLlegarEstado, leer, menuCancion } from "./comun.js";
import { abrirDisco, alAbrirDetalle, buscarEnColeccion, marcarSonando, mostrarColeccion } from "./coleccion.js";
import { mostrarDescubridor, alCambiarEstado, pararMuestra } from "./descubridor.js";
import { activarAfinador } from "./afinador.js";
import { activarMetronomo } from "./metronomo.js";

// Modo claro u oscuro: el del teléfono.
const oscuro = matchMedia("(prefers-color-scheme: dark)");
const aplicarModo = () => { document.documentElement.dataset.modo = oscuro.matches ? "oscuro" : "claro"; };
aplicarModo();
oscuro.addEventListener("change", aplicarModo);

// Íconos fijos.
$("anterior").innerHTML = iconos.anterior;
$("siguiente").innerHTML = iconos.siguiente;
$("aleatorio").innerHTML = iconos.aleatorio;
$("atras5").innerHTML = iconos.atras5;
$("adelante5").innerHTML = iconos.adelante5;
$("ver-letra").innerHTML = iconos.letra;
$("opciones").innerHTML = puntos;
$("vol-icono").innerHTML = iconos.volumen;

let est = null;          // último estado recibido
let arrastrando = false; // el dedo está en la barra de avance
let tocandoVol = false;  // el dedo está en el volumen

// ---------- Órdenes ----------
// Con «Este iPhone» elegido (local), las órdenes del reproductor se hacen aquí mismo;
// si no, van al PC. Se ejecutan sin esperar nada: iOS solo deja sonar dentro del toque.
let local = null;
let remoto = null; // último estado del PC
const LOCALES = {
  alternar: () => local.alternar(),
  siguiente: () => local.siguiente(),
  anterior: () => local.anterior(),
  buscar: (v) => local.buscar(v),
  irA: (v) => local.irA(v),
  aleatorio: () => local.alternarAleatorio(),
  repetir: () => local.cambiarRepetir(),
  volumen: () => {}, // en iOS el volumen es el de los botones del teléfono
  adelantar: (v) => local.adelantar(v),
  reproducir: (v, cs) => local.reproducir(cs, Math.max(0, cs.findIndex((c) => c.id === v.inicio)), 0, v.alAzar),
  aContinuacion: (v, cs) => local.aContinuacion(cs),
  alFinal: (v, cs) => local.alFinal(cs),
  muestra: (url) => tocarMuestraAqui(url),
};

// La música suena en un solo lugar: si el teléfono empieza a sonar, el PC se pausa
// (alSonar en crearLocal) y al revés (ver «conectar»).
function mandar(accion, valor, canciones) {
  if (local && LOCALES[accion]) return LOCALES[accion](valor, canciones);
  // El botón de la muestra cambia al instante, sin esperar al PC.
  if (accion === "muestra" && remoto) { remoto.muestra = valor; mezclar(); }
  return enviarPC(accion, valor);
}
app.mandar = mandar;

// Muestras del Descubridor cuando la música suena en el teléfono: directo desde Apple.
let muestraAqui = null; // { audio, url }
function tocarMuestraAqui(url) {
  muestraAqui?.audio.pause();
  muestraAqui = null;
  if (url) {
    const m = { audio: new Audio(url), url };
    const fin = () => { if (muestraAqui === m) { muestraAqui = null; mezclar(); } };
    m.audio.addEventListener("ended", fin);
    muestraAqui = m;
    if (local.sonando) local.alternar();
    m.audio.play().catch(() => { if (muestraAqui === m) avisar("No se pudo tocar la muestra"); fin(); });
  }
  mezclar();
}

async function enviarPC(accion, valor) {
  try {
    await fetch("orden", { method: "POST", body: JSON.stringify({ accion, valor }) });
  } catch {
    $("sin-conexion").hidden = false;
  }
}

function pulsar(id, accion) {
  $(id).addEventListener("click", () => {
    navigator.vibrate?.(8);
    mandar(accion);
  });
}
pulsar("alternar", "alternar");
pulsar("anterior", "anterior");
pulsar("siguiente", "siguiente");
pulsar("aleatorio", "aleatorio");
pulsar("repetir", "repetir");
$("atras5").onclick = () => mandar("adelantar", -5);
$("adelante5").onclick = () => mandar("adelantar", 5);
$("ir-artista").onclick = () => est?.cancion && app.verArtista(est.cancion.artista);
$("ir-disco").onclick = () => est?.cancion?.discoId && app.verDisco(est.cancion.discoId);
$("opciones").onclick = () => est?.cancion && menuCancion(est.cancion, { sonando: true });

// El botón grande cambia al instante (no espera al PC) para que se sienta inmediato.
$("alternar").addEventListener("click", () => {
  if (!est || local) return;
  est.sonando = !est.sonando;
  est.hora = Date.now();
  pintarBotones();
});

const barra = $("barra");
const rellenar = (r) => r.style.setProperty("--relleno", `${(r.value / r.max) * 100}%`);
barra.addEventListener("input", () => {
  arrastrando = true;
  rellenar(barra);
  if (est?.total) $("actual").textContent = reloj((barra.value / 1000) * est.total);
});
barra.addEventListener("change", () => {
  arrastrando = false;
  if (!est?.total) return;
  saltar((barra.value / 1000) * est.total);
});

const volumen = $("volumen");
let volReloj = null;
volumen.addEventListener("input", () => {
  tocandoVol = true;
  rellenar(volumen);
  // Mientras se arrastra, como mucho una orden cada 120 ms.
  if (!volReloj) volReloj = setTimeout(() => { volReloj = null; mandar("volumen", volumen.value / 100); }, 120);
});
volumen.addEventListener("change", () => {
  tocandoVol = false;
  mandar("volumen", volumen.value / 100);
});

$("cola").addEventListener("click", (e) => {
  const li = e.target.closest("li[data-i]");
  if (!li) return;
  li.classList.add("elegida");
  mandar("irA", Number(li.dataset.i));
});

// ---------- Pintar ----------
function pintarMini() {
  const c = est?.cancion;
  $("mini").hidden = vista === "sonando" || !c;
  if (!c) return;
  $("mini-titulo").textContent = c.titulo || "Sin título";
  $("mini-artista").textContent = c.artista || "";
  const url = portadaURL(c);
  $("mini-portada").style.backgroundImage = url ? `url("${url}")` : "";
}

function pintarBotones() {
  const sonando = !!est?.sonando;
  $("mini-alternar").innerHTML = sonando ? iconos.pausa : iconos.reproducir;
  $("alternar").innerHTML = sonando ? iconos.pausa : iconos.reproducir;
  $("alternar").setAttribute("aria-label", sonando ? "Pausa" : "Reproducir");
  $("ahora").classList.toggle("pausado", !sonando);
}

let portadaActual = null;
function pintarCancion(c) {
  const clave = c ? `${c.id}|${c.portada}` : "";
  if (clave === portadaActual) return;
  portadaActual = clave;
  $("titulo").textContent = c ? c.titulo || "Sin título" : "Nada sonando";
  $("ir-artista").textContent = c?.artista || "";
  $("ir-disco").textContent = c?.disco || "";
  $("opciones").hidden = !c;
  $("mi-corazon").innerHTML = c ? corazon(c, "grande") : "";
  if (letraVisible) cargarLetra();
  const p = $("portada");
  const url = portadaURL(c, 600);
  p.style.backgroundImage = url ? `url("${url}")` : "";
  p.innerHTML = url ? "" : iconos.nota;
  teñir(c);
  // Pantalla de bloqueo y Centro de control del teléfono (solo muestra datos; el audio
  // sigue sonando en el PC).
  if ("mediaSession" in navigator && c) {
    navigator.mediaSession.metadata = new MediaMetadata({
      title: c.titulo || "", artist: c.artista || "", album: c.disco || "",
      artwork: url ? [{ src: new URL(url, location.href).href, sizes: "600x600", type: "image/jpeg" }] : [],
    });
  }
}

// Tiñe la página con el color VIVO de la portada, el mismo que usa la app de escritorio
// (tono.js). Si en Ajustes del PC está «Apagado», el teléfono tampoco se tiñe.
let tonoPedido = null;
function teñir(c) {
  tonoPedido = c;
  const poner = (t) => {
    if (tonoPedido !== c) return; // llegó otra canción mientras tanto
    if (t && est?.tono !== "no") document.documentElement.style.setProperty("--tono", t);
    else document.documentElement.style.removeProperty("--tono");
  };
  if (!c) return poner(null);
  tonoDe(c, "portada/").then(poner, () => poner(null));
}

// ---------- Letra ----------
// Toma el lugar de la portada. Si está sincronizada, sigue la canción y un toque en una
// línea salta a ese momento.
let letraVisible = localStorage.getItem("remoto.letra") === "si";
let letra = { sincronizada: false, lineas: [] };
let letraPedida = null;
async function cargarLetra() {
  const c = est?.cancion;
  if (letraPedida === (c?.id ?? null)) return;
  letraPedida = c?.id ?? null;
  letra = { sincronizada: false, lineas: [] };
  $("letra").innerHTML = "";
  if (!c) return;
  let crudo = "";
  try { crudo = await leer(`letra/${c.id}`); } catch { /* sin conexión: como si no tuviera */ }
  if (letraPedida !== c.id) return;
  letra = leerLetra(crudo);
  letra.vista = -1;
  $("letra").classList.toggle("sincronizada", letra.sincronizada);
  $("letra").innerHTML = letra.lineas.map((l, i) => `<p data-linea="${i}">${texto(l.texto) || "&nbsp;"}</p>`).join("") || `<p class="vacio">Esta canción no tiene letra</p>`;
  $("letra").scrollTop = 0;
}
function mostrarLetra(si) {
  letraVisible = si;
  localStorage.setItem("remoto.letra", si ? "si" : "no");
  $("ver-letra").setAttribute("aria-pressed", String(si));
  $("portada").hidden = si;
  $("letra").hidden = !si;
  if (si) cargarLetra();
}
$("ver-letra").onclick = () => mostrarLetra(!letraVisible);
$("letra").onclick = (e) => {
  const l = letra.sincronizada && letra.lineas[e.target.closest("[data-linea]")?.dataset.linea];
  if (l) saltar(l.t);
};
function seguirLetra(t) {
  if (!letraVisible || !letra.sincronizada) return;
  const i = lineaActual(letra.lineas, t);
  if (i === letra.vista) return;
  letra.vista = i;
  $("letra").querySelectorAll("p").forEach((p, k) => p.classList.toggle("ahora", k === i));
  const p = $("letra").children[i];
  if (p) $("letra").scrollTo({ top: p.offsetTop - $("letra").clientHeight / 2 + p.clientHeight / 2, behavior: "smooth" });
}
function saltar(s) {
  est.actual = s;
  est.hora = Date.now();
  mandar("buscar", s);
}

function pintarCola(cola) {
  const ol = $("cola");
  if (!cola?.length) {
    ol.innerHTML = `<li class="vacia">No hay más canciones en la cola</li>`;
    return;
  }
  ol.innerHTML = cola.map((c, i) => {
    const url = portadaURL(c);
    return `<li data-i="${i}">
      <div class="mini" ${fondo(url)}></div>
      <div class="txt"><b>${texto(c.titulo || "Sin título")}</b><span>${texto(c.artista)}</span></div>
    </li>`;
  }).join("");
}

function pintar() {
  if (!est) return;
  if (est.tono !== pintar.tono) { pintar.tono = est.tono; portadaActual = null; }
  pintarCancion(est.cancion);
  pintarBotones();
  document.querySelector(".volumen").hidden = !!est.local;
  $("salida").innerHTML = `${iconos.volumen}<span>${texto(est.salida || "")}</span>`;
  pintarMini();
  marcarSonando(est.cancion?.id);
  const corazonAhora = $("mi-corazon").firstElementChild;
  if (corazonAhora) corazonAhora.classList.toggle("lleno", esFavorita(est.cancion));
  alCambiarEstado();
  if (hojaAbierta() === "salidas") pintarHojaSalidas();
  $("aleatorio").setAttribute("aria-pressed", String(!!est.aleatorio));
  const rep = $("repetir");
  rep.innerHTML = est.repetir === "una" ? iconos.repetirUna : iconos.repetir;
  rep.setAttribute("aria-pressed", String(est.repetir !== "no"));
  if (!tocandoVol) {
    volumen.value = Math.round((est.volumen ?? 0) * 100);
    rellenar(volumen);
  }
  $("vol-icono").innerHTML = est.volumen > 0 ? iconos.volumen : iconos.silencio;
  const colaClave = JSON.stringify(est.cola?.map((c) => c.id));
  if (colaClave !== pintar.cola) { pintar.cola = colaClave; pintarCola(est.cola); }
  pintarTiempo();
}

// Entre un aviso y otro del PC, el tiempo se calcula aquí para que avance suave.
function pintarTiempo() {
  if (!est || arrastrando) return;
  const total = est.total || 0;
  let actual = est.actual || 0;
  if (est.sonando) actual += (Date.now() - est.hora) / 1000;
  if (total) actual = Math.min(actual, total);
  $("actual").textContent = reloj(actual);
  $("total").textContent = reloj(total);
  barra.value = total ? Math.round((actual / total) * 1000) : 0;
  rellenar(barra);
  seguirLetra(actual);
}
setInterval(pintarTiempo, 250);

// ---------- Pestañas: Sonando | Colección | Descubridor | Ensayo (y el detalle) ----------
const PESTANAS = [
  { id: "sonando", nombre: "Sonando", icono: iconos.nota },
  { id: "coleccion", nombre: "Colección", icono: iconos.coleccion },
  { id: "descubridor", nombre: "Descubridor", icono: iconos.descubridor },
  { id: "ensayo", nombre: "Ensayo", icono: iconos.ensayo },
];
const VISTAS = [...PESTANAS.map((p) => p.id), "detalle"];
$("pestanas").innerHTML = PESTANAS.map((p) => `<button data-vista="${p.id}">${p.icono}<span>${p.nombre}</span></button>`).join("");
$("pestanas").onclick = (e) => {
  const id = e.target.closest("[data-vista]")?.dataset.vista;
  if (!id) return;
  mostrar(id);
  if (id === "coleccion") mostrarColeccion();
  if (id === "descubridor") mostrarDescubridor();
  if (id === "ensayo") mostrarHerramienta(herramienta);
};

let vista = "sonando";
let origen = "coleccion"; // la pestaña desde donde se abrió el detalle
const scrolls = {};
function mostrar(v) {
  scrolls[vista] = scrollY;
  if (vista === "descubridor" && v !== vista) pararMuestra();
  if (vista === "ensayo" && v !== vista) apagarHerramienta();
  if (v === "detalle" && vista !== "detalle") origen = vista;
  vista = v;
  for (const x of VISTAS) $(`vista-${x}`).hidden = x !== v;
  const pestana = v === "detalle" ? origen : v;
  $("pestanas").querySelectorAll("button").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.vista === pestana)));
  $("volver").innerHTML = `${iconos.volver}<span>${PESTANAS.find((p) => p.id === origen).nombre}</span>`;
  pintarMini();
  scrollTo(0, v === "detalle" ? 0 : scrolls[v] || 0);
}
alAbrirDetalle(() => mostrar("detalle"));
$("volver").onclick = () => mostrar(origen);
$("mini").addEventListener("click", (e) => { if (!e.target.closest("#mini-alternar")) mostrar("sonando"); });
$("mini-alternar").onclick = () => $("alternar").click();
app.verDisco = abrirDisco;
app.verArtista = (nombre) => { mostrar("coleccion"); buscarEnColeccion(nombre); };

for (const [id, icono] of [["detalle-azar", "aleatorio"], ["detalle-siguiente", "aContinuacion"], ["detalle-final", "alFinal"]]) $(id).innerHTML = iconos[icono];
$("detalle-tocar").innerHTML = `${iconos.reproducir}<span>Reproducir</span>`;
$("detalle-mas").innerHTML = puntos;

// ---------- Ensayo ----------
// Solo trabaja la herramienta que se ve: al salir se calla el metrónomo o se cierra el micrófono.
const HERRAMIENTAS = {
  afinador: (caja) => activarAfinador(caja, { sonando: () => !!est?.sonando, pausar: () => mandar("alternar") }),
  metronomo: activarMetronomo,
};
let herramienta = HERRAMIENTAS[localStorage.getItem("ensayo.pestana")] ? localStorage.getItem("ensayo.pestana") : "afinador";
let apagar = null;
function apagarHerramienta() { apagar?.(); apagar = null; }
function mostrarHerramienta(id) {
  if (apagar && id === herramienta) return;
  apagarHerramienta();
  herramienta = id;
  localStorage.setItem("ensayo.pestana", id);
  document.querySelectorAll("[data-herramienta]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.herramienta === id)));
  apagar = HERRAMIENTAS[id]($("ensayo"));
}
document.querySelectorAll("[data-herramienta]").forEach((b) => { b.onclick = () => mostrarHerramienta(b.dataset.herramienta); });

// ---------- Dónde suena ----------
// Salidas: el PC las busca cuando se abre la hoja (los aparatos de la red tardan unos segundos).
$("salida").onclick = () => {
  mandar("salidas");
  pintarHojaSalidas();
};
function pintarHojaSalidas() {
  const lista = [
    { id: "tel", nombre: nombreAparato(), tipo: "tel", activa: !!local },
    ...(remoto?.salidas || []).map((x) => ({ ...x, activa: !local && x.activa })),
  ];
  const nota = remoto?.buscando ? "Buscando aparatos en la red…" : "";
  abrirHoja("Dónde suena", lista.map((x) => ({
    icono: x.tipo === "pc" ? iconos.windows : x.tipo === "tel" ? iconos.nota : iconos.volumen,
    texto: x.nombre,
    detalle: x.tipo === "pc" || x.tipo === "tel" ? "" : x.tipo,
    marcada: !!x.activa,
    hacer: () => {
      if (x.activa) return;
      if (x.tipo === "tel") return escucharAqui();
      if (local) dejarDeEscucharAqui();
      enviarPC("salida", x.id);
      avisar(`Cambiando a ${x.nombre}…`);
    },
  })), { nombre: "salidas", nota });
}

// ---------- Escuchar en el teléfono ----------
function crearLocal() {
  local = new Local({
    alEscuchar: (id) => enviarPC("escucha", id),
    // Empezó a sonar aquí (por cualquier botón, también el de la pantalla bloqueada): el PC
    // se pausa. La orden se manda siempre: el estado que tiene el teléfono puede ser viejo
    // si iOS lo tuvo dormido.
    alSonar: () => {
      tomadaEn = Date.now();
      vecesPC = remoto?.vecesSono ?? 0;
      if (muestraAqui) tocarMuestraAqui("");
      enviarPC("pausar");
    },
  });
  local.addEventListener("cambio", () => { mezclar(); preguntarPC(); });
}

// Pasa al teléfono lo que suena en el PC (la canción, la cola y el punto donde iba)
// y pausa el PC.
function escucharAqui() {
  crearLocal();
  const c = remoto?.cancion;
  if (c) {
    const t = (remoto.actual || 0) + (remoto.sonando ? (Date.now() - remoto.hora) / 1000 : 0);
    local.reproducir([c, ...(remoto.cola || [])], 0, t); // al sonar, alSonar pausa el PC
  }
  mezclar();
  avisar(`Sonando en ${nombreAparato().replace(/^Este /, "este ")}`);
}

function dejarDeEscucharAqui() {
  if (muestraAqui) tocarMuestraAqui("");
  local.detener();
  local = null;
  vecesPC = null;
  mezclar();
}

// El estado que se ve: el del teléfono si suena aquí (las salidas siempre vienen del PC).
function mezclar() {
  if (local && remoto) local.continuar = remoto.continuar !== false;
  est = local ? { ...local.estado(), salidas: remoto?.salidas, buscando: remoto?.buscando, tono: remoto?.tono, vuelta: remoto?.vuelta, muestra: muestraAqui?.url || "" } : remoto;
  app.est = est;
  pintar();
}

let version = null; // la de la app del PC, para recargar esta página si cambia
// Llega un estado del PC (en vivo o preguntando por /ahora).
function recibir(nuevo) {
  if (!nuevo) return;
  remoto = nuevo;
  remoto.hora = Date.now();
  if (version && remoto.version && remoto.version !== version && !local) return location.reload(); // la app se actualizó
  version ||= remoto.version;
  if (remoto.plantillas !== undefined) localStorage.setItem("afinador.plantillas", remoto.plantillas);
  alLlegarEstado(remoto);
  revisarPC();
  mezclar();
}

// El PC empezó a sonar después de que el teléfono tomó la música (alguien le dio play
// allá): el teléfono deja de sonar y vuelve a ser control remoto, para que no suenen dos
// cosas distintas a la vez. Se compara cuántas veces empezó a sonar el PC (vecesSono)
// con las que llevaba cuando el teléfono empezó a sonar.
let vecesPC = null;
let tomadaEn = 0;
function revisarPC() {
  if (!local || !remoto) return;
  if (vecesPC === null) vecesPC = remoto.vecesSono ?? 0; // primera noticia del PC (página recién abierta)
  // Recién tomada la música: el PC puede tardar un poco en hacer caso a «pausar».
  if (Date.now() - tomadaEn < 3000) return;
  if (remoto.sonando && (remoto.vecesSono ?? 0) > vecesPC) {
    dejarDeEscucharAqui();
    avisar("La música volvió al PC");
  }
}

// Mientras suena aquí, se pregunta al PC cada 4 s (con la pantalla bloqueada iOS corta la
// conexión en vivo, pero el audio sigue avisando su avance).
let preguntaEn = 0;
async function preguntarPC() {
  if (!local?.sonando || Date.now() - preguntaEn < 4000) return;
  preguntaEn = Date.now();
  try { recibir(await (await fetch("ahora", { cache: "no-store" })).json()); } catch { /* sin red */ }
}

// Si iOS cerró la página mientras sonaba aquí, se vuelve al mismo punto (en pausa).
if (localStorage.getItem("remoto.local")) {
  crearLocal();
  if (!local.restaurar()) { local = null; localStorage.removeItem("remoto.local"); }
}

// ---------- Conexión ----------
// «hora» viene del reloj del PC; se reemplaza por la del teléfono al llegar para que
// la diferencia entre relojes no afecte el cálculo del tiempo.
let fuente = null;
function conectar() {
  fuente?.close();
  fuente = new EventSource("estado");
  fuente.onopen = () => { $("sin-conexion").hidden = true; };
  fuente.onmessage = (e) => {
    $("sin-conexion").hidden = true;
    try { recibir(JSON.parse(e.data)); } catch { /* nada */ }
  };
  fuente.onerror = () => {
    $("sin-conexion").hidden = false;
    // EventSource reintenta solo; si quedó cerrado, se vuelve a abrir.
    if (fuente.readyState === EventSource.CLOSED) setTimeout(conectar, 2000);
  };
}
conectar();

// Al volver a la app (iOS duerme las páginas en segundo plano), se reconecta al tiro.
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "visible" && fuente?.readyState !== EventSource.OPEN) conectar();
});

mostrar("sonando");
mostrarLetra(letraVisible);
pintarBotones();
pintarCola([]);
