// remoto.js: la página del iPhone o el iPad (v0.5 Remoto).
//
// Recibe el estado del PC por «estado» (Server-Sent Events: el PC avisa cada cambio) y
// manda órdenes por POST a «orden». Todas las rutas son relativas a /<clave>/, así la
// clave queda en la dirección y no hay que escribirla en ningún lado.
import { iconos } from "../js/iconos.js";
import { tonoDe } from "../js/tono.js";
import { Local, nombreAparato } from "./local.js";

const $ = (id) => document.getElementById(id);
const reloj = (s) => {
  s = Math.max(0, Math.floor(s || 0));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
};
const texto = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const portadaURL = (c, lado = 300) => (c?.portada ? `portada/${c.portada}/${lado}` : "");

// Modo claro u oscuro: el del teléfono.
const oscuro = matchMedia("(prefers-color-scheme: dark)");
const aplicarModo = () => { document.documentElement.dataset.modo = oscuro.matches ? "oscuro" : "claro"; };
aplicarModo();
oscuro.addEventListener("change", aplicarModo);

// Íconos fijos.
$("anterior").innerHTML = iconos.anterior;
$("siguiente").innerHTML = iconos.siguiente;
$("aleatorio").innerHTML = iconos.aleatorio;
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
  reproducirDisco: (v) => {
    const cs = cancionesDelDisco();
    local.reproducir(cs, Math.max(0, cs.findIndex((c) => c.id === v.cancion)));
  },
  aContinuacion: (v) => local.aContinuacion(cancionesDelDisco(v.cancion)),
  alFinal: (v) => local.alFinal(cancionesDelDisco(v.cancion)),
};

// La música suena en un solo lugar: si el teléfono empieza a sonar, el PC se pausa
// (alSonar en crearLocal) y al revés (ver «conectar»).
function mandar(accion, valor) {
  if (local && LOCALES[accion]) {
    return LOCALES[accion](valor);
  }
  return enviarPC(accion, valor);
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
  const s = (barra.value / 1000) * est.total;
  est.actual = s;
  est.hora = Date.now();
  mandar("buscar", s);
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
  $("subtitulo").textContent = c ? [c.artista, c.disco].filter(Boolean).join(" · ") : "";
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

function pintarCola(cola) {
  const ol = $("cola");
  if (!cola?.length) {
    ol.innerHTML = `<li class="vacia">No hay más canciones en la cola</li>`;
    return;
  }
  ol.innerHTML = cola.map((c, i) => {
    const url = portadaURL(c);
    return `<li data-i="${i}">
      <div class="mini" style="${url ? `background-image:url('${url}')` : ""}"></div>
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
  if (vista === "disco" && disco) {
    $("pistas").querySelectorAll("li[data-i]").forEach((li) => li.classList.toggle("sonando", pistas[li.dataset.i]?.id === est.cancion?.id));
  }
  if (hojaSalidas && !$("hoja").hidden) pintarHojaSalidas();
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
}
setInterval(pintarTiempo, 250);

// ---------- Pestañas: Sonando | Discos (y la vista de un disco) ----------
const puntos = '<svg aria-hidden="true" viewBox="0 0 24 24" fill="currentColor"><circle cx="5" cy="12" r="1.8"/><circle cx="12" cy="12" r="1.8"/><circle cx="19" cy="12" r="1.8"/></svg>';
$("tab-sonando").innerHTML = `${iconos.nota}<span>Sonando</span>`;
$("tab-discos").innerHTML = `${iconos.coleccion}<span>Discos</span>`;
$("volver").innerHTML = `${iconos.volver}<span>Discos</span>`;
$("disco-reproducir").innerHTML = `${iconos.reproducir}<span>Reproducir</span>`;
$("disco-siguiente").innerHTML = `${iconos.aContinuacion}<span>Después</span>`;
$("disco-final").innerHTML = `${iconos.alFinal}<span>A la cola</span>`;

let vista = "sonando";
const scrolls = {};
function mostrar(v) {
  scrolls[vista] = scrollY;
  vista = v;
  for (const x of ["sonando", "discos", "disco"]) $(`vista-${x}`).hidden = x !== v;
  $("tab-sonando").setAttribute("aria-pressed", String(v === "sonando"));
  $("tab-discos").setAttribute("aria-pressed", String(v !== "sonando"));
  $("mini").hidden = v === "sonando" || !est?.cancion;
  scrollTo(0, v === "disco" ? 0 : scrolls[v] || 0);
  if (v !== "sonando" && !discos) cargarDiscos();
}
$("tab-sonando").onclick = () => mostrar("sonando");
$("tab-discos").onclick = () => mostrar("discos");
$("volver").onclick = () => mostrar("discos");
$("mini").addEventListener("click", (e) => { if (!e.target.closest("#mini-alternar")) mostrar("sonando"); });
$("mini-alternar").onclick = () => $("alternar").click();

// Aviso corto («Agregado a la cola»), como el de la app de escritorio.
let avisoReloj = null;
function avisar(t) {
  const a = $("aviso");
  a.textContent = t;
  a.hidden = false;
  a.style.animation = "none";
  void a.offsetWidth;
  a.style.animation = "";
  clearTimeout(avisoReloj);
  avisoReloj = setTimeout(() => { a.hidden = true; }, 1800);
}

// ---------- Discos ----------
let discos = null;
const sinAcentos = (t) => String(t || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
async function cargarDiscos() {
  $("discos").innerHTML = `<p class="vacio">Cargando…</p>`;
  try {
    discos = await (await fetch("discos")).json();
    discos.sort((a, b) => sinAcentos(a.artistaOrden || a.artista).localeCompare(sinAcentos(b.artistaOrden || b.artista)) || a.anio - b.anio);
  } catch {
    discos = null;
    $("discos").innerHTML = `<p class="vacio">No se pudo leer la colección</p>`;
    return;
  }
  pintarDiscos();
}

function pintarDiscos() {
  const q = sinAcentos($("buscar").value.trim());
  const lista = q ? discos.filter((d) => sinAcentos(`${d.titulo} ${d.artista} ${d.anio || ""} ${d.genero}`).includes(q)) : discos;
  $("discos").innerHTML = lista.length ? lista.map((d) => {
    const url = portadaURL(d);
    return `<button class="tarjeta" data-disco="${d.id}">
      <div class="tapa" style="${url ? `background-image:url('${url}')` : ""}">${url ? "" : iconos.nota}</div>
      <b>${texto(d.titulo || "Sin título")}</b><span>${texto(d.artista)}</span>
    </button>`;
  }).join("") : `<p class="vacio">Nada con «${texto($("buscar").value.trim())}»</p>`;
}
$("buscar").addEventListener("input", () => discos && pintarDiscos());
$("discos").addEventListener("click", (e) => {
  const b = e.target.closest("[data-disco]");
  if (b) abrirDisco(Number(b.dataset.disco));
});

// ---------- Un disco ----------
let disco = null;
let pistas = [];
async function abrirDisco(id) {
  disco = discos.find((d) => d.id === id);
  if (!disco) return;
  const url = portadaURL(disco, 600);
  $("disco-portada").style.backgroundImage = url ? `url("${url}")` : "";
  $("disco-portada").innerHTML = url ? "" : iconos.nota;
  $("disco-titulo").textContent = disco.titulo || "Sin título";
  $("disco-datos").textContent = [disco.artista, disco.anio || "", disco.genero].filter(Boolean).join(" · ");
  $("pistas").innerHTML = "";
  mostrar("disco");
  try {
    pistas = await (await fetch(`disco/${id}`)).json();
  } catch {
    pistas = [];
  }
  pintarPistas();
}

function pintarPistas() {
  const variosCD = new Set(pistas.map((c) => c.numDisco || 1)).size > 1;
  $("pistas").innerHTML = pistas.map((c, i) => `
    <li data-i="${i}" class="${est?.cancion?.id === c.id ? "sonando" : ""}">
      <button class="tocar"><span class="num mono">${variosCD ? `${c.numDisco || 1}.` : ""}${c.pista || i + 1}</span>
        <span><b>${texto(c.titulo || "Sin título")}</b>${c.artista && c.artista !== disco.artista ? `<small>${texto(c.artista)}</small>` : ""}</span>
        <small class="mono">${reloj((c.duracionMs || 0) / 1000)}</small></button>
      <button class="mas" aria-label="Más opciones">${puntos}</button>
    </li>`).join("");
}

$("pistas").addEventListener("click", (e) => {
  const li = e.target.closest("li[data-i]");
  if (!li) return;
  const c = pistas[Number(li.dataset.i)];
  if (e.target.closest(".mas")) {
    return abrirHoja(c.titulo || "Canción", [
      { icono: iconos.reproducir, texto: "Reproducir desde aquí", hacer: () => tocarDisco(c.id) },
      { icono: iconos.aContinuacion, texto: "Reproducir a continuación", hacer: () => { mandar("aContinuacion", { disco: disco.id, cancion: c.id }); avisar("Suena después de la actual"); } },
      { icono: iconos.alFinal, texto: "Agregar al final de la cola", hacer: () => { mandar("alFinal", { disco: disco.id, cancion: c.id }); avisar("Agregada a la cola"); } },
    ]);
  }
  tocarDisco(c.id);
});

// Las canciones del disco abierto, con los datos del disco (como paraReproducir en el PC).
function cancionesDelDisco(soloId) {
  return pistas.filter((c) => !soloId || c.id === soloId).map((c) => ({
    ...c, discoId: disco.id, disco: disco.titulo, portada: disco.portada, color: disco.color, genero: disco.genero,
  }));
}

function tocarDisco(cancion) {
  mandar("reproducirDisco", { disco: disco.id, cancion });
  avisar("Sonando");
}
$("disco-reproducir").onclick = () => tocarDisco(pistas[0]?.id);
$("disco-siguiente").onclick = () => { mandar("aContinuacion", { disco: disco.id }); avisar("El disco suena después de la actual"); };
$("disco-final").onclick = () => { mandar("alFinal", { disco: disco.id }); avisar("Disco agregado a la cola"); };

// ---------- Hojas (menú de una canción, salidas) ----------
let hojaActual = null;
function abrirHoja(titulo, opciones, nota = "") {
  hojaActual = opciones;
  $("hoja-titulo").textContent = titulo;
  $("hoja-contenido").innerHTML = opciones.map((o, i) => `
    <button class="opcion" data-o="${i}" ${o.marcada !== undefined ? `role="radio" aria-checked="${o.marcada}"` : ""}>
      ${o.icono}<span>${texto(o.texto)}${o.detalle ? `<small>· ${texto(o.detalle)}</small>` : ""}</span>${o.marcada ? `<span class="marca">✓</span>` : ""}
    </button>`).join("") + (nota ? `<p class="nota">${texto(nota)}</p>` : "");
  $("hoja").hidden = $("hoja-fondo").hidden = false;
}
function cerrarHoja() {
  hojaActual = null;
  $("hoja").hidden = $("hoja-fondo").hidden = true;
}
$("hoja-fondo").onclick = cerrarHoja;
$("hoja-contenido").addEventListener("click", (e) => {
  const b = e.target.closest("[data-o]");
  if (!b || !hojaActual) return;
  const o = hojaActual[Number(b.dataset.o)];
  cerrarHoja();
  o.hacer();
});

// Salidas: el PC las busca cuando se abre la hoja (los aparatos de la red tardan unos segundos).
let hojaSalidas = false;
$("salida").onclick = () => {
  hojaSalidas = true;
  mandar("salidas");
  pintarHojaSalidas();
};
function pintarHojaSalidas() {
  if (!hojaSalidas) return;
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
      hojaSalidas = false;
      if (x.activa) return;
      if (x.tipo === "tel") return escucharAqui();
      if (local) dejarDeEscucharAqui();
      enviarPC("salida", x.id);
      avisar(`Cambiando a ${x.nombre}…`);
    },
  })), nota);
}
$("hoja-fondo").addEventListener("click", () => { hojaSalidas = false; });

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
  local.detener();
  local = null;
  vecesPC = null;
  mezclar();
}

// El estado que se ve: el del teléfono si suena aquí (las salidas siempre vienen del PC).
function mezclar() {
  if (local && remoto) local.continuar = remoto.continuar !== false;
  est = local ? { ...local.estado(), salidas: remoto?.salidas, buscando: remoto?.buscando, tono: remoto?.tono } : remoto;
  pintar();
}

// Llega un estado del PC (en vivo o preguntando por /ahora).
function recibir(nuevo) {
  if (!nuevo) return;
  remoto = nuevo;
  remoto.hora = Date.now();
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

pintarBotones();
pintarCola([]);
