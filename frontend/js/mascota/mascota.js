// mascota.js: la mascota en la barra lateral (0.11.3). Desde la 0.11.4 es la que esté viva ahora
// (Maqui, Mamerta o Bodoca), con su forma y sus accesorios: su estado lo lleva vida.js.
//
//   montarMascota(caja)   → la dibuja en su lugar (barra-lateral.js, una sola vez)
//   contar(texto, gesto)  → que diga algo que acaba de pasar; false si ahora no puede hablar
//
// Qué hace: respira, se duerme si no pasa nada, baila según el género de lo que suena
// (animaciones.js), avisa cosas útiles (avisos.js y fuentes.js) y ofrece tres opciones al
// tocarla (menu.js), más su libreta (libreta.js). Acompaña las tareas de fondo con su avance (tareas.js). En Karaoke, en el modo escenario y con una ventana abierta no habla.
//
// La casita abre su rincón (paginas/mascota.js). Estando ahí, aquí no se ve: está allá.
// Gasta lo mínimo: un solo reloj cambia el cuadro (dibujo.js) y se apaga con la ventana minimizada.
// Con «reducir movimiento» de Windows queda quieta.
import { escuchar } from "../go.js";
import { cuantos, texto as escapar } from "../formato.js";
import { iconos } from "../iconos.js";
import { menuEn, avisar } from "../aviso.js";
import { ir, leerRuta } from "../rutas.js";
import { reproductor } from "../motor-audio/reproductor.js";
import { animacionDe } from "./animaciones.js";
import { MEMORIA_VACIA, anotarDicho, anotarHecho, anotarIgnorado, anotarVisto, frecuenciaDe, anotarFrecuencia, sumarEnsayo, tiposAhora } from "./avisos.js";
import { FUENTES } from "./fuentes.js";
import { opcionesDe } from "./menu.js";
import { alternarLibreta } from "./libreta.js";
import { COMIDAS, SECRETAS, nombreForma } from "./catalogo.js";
import { Dibujo, cambiar } from "./dibujo.js";
import { hayLogro, mostrarLogro, mostrarMedallas, mostrarSecreta } from "./logro.js";
import { escucharTareas, tareas } from "./tareas.js";
import { turnoDe } from "./trabajos.js";
import { generoDe } from "./genero-artista.js";
import { aspecto, hacer, iniciar, mirarLogros, nombreDe, revisarDia, vida } from "./vida.js";
import { premiar } from "./reglas.js";

const CLAVE = "mascota";
const DUERME = 4 * 60_000;       // sin música, mouse ni teclado
const PRIMERO = 45_000;          // el primer aviso, después de abrir la app
const REVISA = 5 * 60_000;       // cada cuánto mira si tiene algo que decir
const DURA_AVISO = 14_000;
const DURA_FRASE = 5_000;
const TURNO = 10_000;            // cada cuánto cambia entre una tarea y otra, o entre trabajar y bailar
const ENCIMA = ".karaoke, .escenario, dialog[open]";

let memoria = leer();
let caja = null, dibujo = null, globo = null;
let relojRacion = 0, enEscena = false;
let porContar = []; // lo que pasó mientras no podía hablar
let gesto = "", relojGesto = 0;
let duerme = false, ultima = Date.now(), relojSueno = 0;
let dicho = null, relojGlobo = 0; // lo que está diciendo: { tipo, hacer }
let buscando = false;
let ensayo = null;
let relojTurno = 0, vuelta = 0;
const nombre = () => (vida.estado.vida.dia ? nombreDe(vida.estado.vida.quien) : "El huevo");
export const enSuRincon = () => leerRuta().area === "mascota";

function leer() {
  try { return { ...MEMORIA_VACIA, ...JSON.parse(localStorage.getItem(CLAVE)) }; } catch { return MEMORIA_VACIA; }
}
function recordar(m) {
  memoria = m;
  localStorage.setItem(CLAVE, JSON.stringify(m));
}

export async function montarMascota(lugar) {
  lugar.hidden = true;
  await iniciar();
  lugar.hidden = false;
  caja = lugar;
  caja.innerHTML = `
    <div class="ms-globo" role="status" hidden></div>
    <div class="ms-percha">
      <button class="ms-ave" aria-haspopup="menu"><span class="ms-dibujo"></span></button>
      <span class="ms-racion" role="status" hidden></span>
      <button class="ms-casa" title="Su rincón" aria-label="Su rincón">${iconos.casa}</button>
      <button class="ms-callar"></button>
    </div>
    <button class="ms-tarea" hidden></button>`;
  globo = caja.querySelector(".ms-globo");
  dibujo = new Dibujo(caja.querySelector(".ms-dibujo"));
  caja.querySelector(".ms-casa").onclick = () => ir("#/mascota");
  const ave = caja.querySelector(".ms-ave");
  ave.onclick = (e) => { e.stopPropagation(); abrirMenu(ave); };
  ave.oncontextmenu = (e) => { e.preventDefault(); abrirMenu(ave); };
  caja.querySelector(".ms-callar").onclick = () => {
    recordar({ ...memoria, callado: !memoria.callado });
    if (memoria.callado) cerrarGlobo();
    pintarCallar();
    avisar(memoria.callado ? `${nombre()} no dará avisos` : `${nombre()} vuelve a avisar`);
  };
  globo.onmouseenter = () => clearTimeout(relojGlobo);
  globo.onmouseleave = () => { if (dicho) relojGlobo = setTimeout(vencer, DURA_FRASE); };
  pintarCallar();

  reproductor.addEventListener("cambio", pintar);
  reproductor.addEventListener("estado", pintar);
  vida.addEventListener("cambio", (e) => alVivir(e.detail));
  for (const e of ["pointermove", "pointerdown", "keydown", "wheel"]) window.addEventListener(e, seMovio, { capture: true, passive: true });
  relojSueno = setTimeout(verSueno, DUERME);
  vestir();

  escuchar("musica:agregar-fin", (r) => { if (!r.pausa && !r.problema) gesticular("celebra", 2600); });
  window.addEventListener("favoritas", () => gesticular("carino", 2200));
  window.addEventListener("nota", () => gesticular("celebra", 1800));
  window.addEventListener("ensayo", (e) => alEnsayar(e.detail));
  window.addEventListener("hashchange", alCambiarPagina);
  alCambiarPagina();
  setTimeout(() => { buscarAviso(); setInterval(buscarAviso, REVISA); }, PRIMERO);
  setTimeout(async () => { await revisarDia(); mirarLogros(); }, 1500); // que se alcance a ver si crece o se va
  tareas.addEventListener("cambio", pintarTareas);
  tareas.addEventListener("fin", (e) => alTerminarTarea(e.detail));
  escucharTareas();
  // Pasada la medianoche, el día nuevo cuenta solo si Martin sigue ahí.
  setInterval(() => { if (!document.hidden && Date.now() - ultima < REVISA) revisarDia(); }, 60_000);
}

function pintarCallar() {
  const b = caja.querySelector(".ms-callar"), si = memoria.callado;
  b.innerHTML = si ? iconos.campanaNo : iconos.campana;
  b.title = si ? "Volver a avisar" : "Silenciar avisos";
  b.setAttribute("aria-label", b.title);
  b.setAttribute("aria-pressed", String(si));
}

// ---------- El dibujo ----------

// La animación de ahora. La usa también su rincón, para que las dos hagan lo mismo.
export function animacionAhora() {
  if (reproductor.sonando) duerme = false;
  const suena = reproductor.sonando, { artista } = reproductor.actual || {};
  const genero = generoDe(reproductor.actual, pintar);
  const turno = turnoDe(vida.estado?.vida.dia ? tareas.lista : [], vuelta, suena); // un huevo no trabaja
  return animacionDe({ gesto, suena, genero, artista, duerme, ...turno });
}
function pintar() {
  if (caja) dibujo.poner(animacionAhora());
  vida.dispatchEvent(new Event("animacion"));
}

// ---------- Las tareas que acompaña ----------

function pintarTareas() {
  const [t] = tareas.lista, b = caja.querySelector(".ms-tarea");
  b.hidden = !t;
  if (t) {
    b.innerHTML = `<span>${t.nombre}</span><i style="--va:${Math.round((100 * t.va) / t.total)}%"></i>`;
    b.title = `${t.nombre}, ${t.enPorcentaje ? `${t.va} %` : `${t.va} de ${t.total}`}`;
    b.onclick = () => ir(t.ir);
  }
  if (Boolean(t) !== Boolean(relojTurno)) {
    clearInterval(relojTurno);
    vuelta = 0;
    relojTurno = t ? setInterval(() => { vuelta++; pintar(); }, TURNO) : 0;
  }
  pintar();
}
function alTerminarTarea({ id, texto, problema }) {
  if (id === "agregar") return; // ya lo celebra «musica:agregar-fin»
  if (texto && !dicho && contar(texto, "celebra", "tareas")) return;
  gesticular(problema ? "duda" : "celebra", 2600);
}

// En Ensayo saca su guitarrita, si ya la ganó.
function ropaDe(a) {
  const ensaya = leerRuta().seccion === "ensayo" && vida.estado.logros.guitarra;
  return ensaya ? { ...a, ropa: { ...a.ropa, manos: "guitarra" } } : a;
}
function vestir() {
  if (enEscena) return;
  dibujo.vestir(ropaDe(aspecto()));
  const ave = caja.querySelector(".ms-ave");
  ave.title = vida.estado.vida.dia ? nombre() : "¿Quién será?";
  ave.setAttribute("aria-label", ave.title);
  pintar();
}

export function gesticular(nombre, ms) {
  clearTimeout(relojGesto);
  duerme = false;
  gesto = nombre;
  relojGesto = setTimeout(() => { gesto = ""; pintar(); }, ms);
  pintar();
}

// Con cada movimiento del mouse solo se anota la hora.
function seMovio() {
  ultima = Date.now();
  if (!duerme) return;
  duerme = false;
  relojSueno = setTimeout(verSueno, DUERME);
  pintar();
}
function verSueno() {
  const falta = ultima + DUERME - Date.now();
  if (falta > 0 || reproductor.sonando) {
    relojSueno = setTimeout(verSueno, Math.max(falta, 60_000));
    return;
  }
  duerme = true;
  cerrarGlobo();
  pintar();
}

// ---------- Lo que le pasa (vida.js) ----------

async function alVivir(sucesos) {
  const escena = sucesos.find((s) => ["nace", "crece", "adios", "ausencia"].includes(s.tipo));
  for (const s of sucesos) if (s.tipo === "racion") mostrarRacion(s.comida);
  const logro = sucesos.find((s) => s.tipo === "logro");
  if (logro) contarLuego(() => !tapada() && !hayLogro() && (mostrarLogro(logro.nuevos, contarPendientes), true));
  const secreta = sucesos.find((s) => s.tipo === "secreta");
  if (secreta) contarLuego(() => !tapada() && !hayLogro() && (mostrarSecreta(secreta.quien, SECRETAS[secreta.quien], contarPendientes), true));
  const medallas = sucesos.find((s) => s.tipo === "medallas");
  if (medallas) contarLuego(() => !tapada() && !hayLogro() && (mostrarMedallas(medallas, contarPendientes), true));
  if (!escena) return vestir();

  const v = escena.vida, quien = v?.quien || escena.quien;
  const frase = {
    nace: () => ({ texto: `¡Nació ${nombreDe(quien)}!`, gesto: "celebra" }),
    crece: () => ({ texto: `¡${nombreDe(quien)} creció! Ahora es ${nombreForma(quien, escena.forma).toLowerCase()}.`, gesto: "celebra" }),
    adios: () => ({ texto: `${nombreDe(quien)} se fue al bosque y te dejó un huevo.` }),
    ausencia: () => ({ texto: `${nombreDe(quien)} se fue al bosque. Te dejó una nota y un huevo.` }),
  }[escena.tipo]();
  if (!enSuRincon() && !tapada() && escena.tipo !== "ausencia") {
    enEscena = true;
    cerrarGlobo();
    await cambiar(caja.querySelector(".ms-ave"), dibujo, { tipo: escena.tipo, antes: { ...aspecto(), quien, forma: escena.antes || v?.forma, cantos: 0 }, despues: aspecto() });
    enEscena = false;
  }
  vestir();
  contarLuego(() => enSuRincon() || memoria.callado || (puedeHablar() && (mostrar({ ...frase, boton: "Ver", hacer: () => ir("#/mascota") }, DURA_AVISO), true)));
}
function mostrarRacion(comida) {
  if (enSuRincon()) return; // allá se ve más grande
  const r = caja.querySelector(".ms-racion");
  r.textContent = COMIDAS[comida].una;
  r.hidden = false;
  clearTimeout(relojRacion);
  relojRacion = setTimeout(() => { r.hidden = true; }, 3000);
}
// Lo intenta ahora y, si no puede, al cambiar de página o en la próxima vuelta.
function contarLuego(contar) { porContar.push(contar); contarPendientes(); }
function contarPendientes() {
  if (dicho && porContar.length) return; // de a una cosa
  const [primera] = porContar;
  if (primera?.()) { porContar.shift(); contarPendientes(); }
}

// ---------- Lo que dice ----------

const tapada = () => document.hidden || Boolean(document.querySelector(ENCIMA));
const puedeHablar = () => !memoria.callado && !tapada() && !enSuRincon() && !enEscena;

function mostrar({ texto, boton = "", hacer = null, tipo = "", gesto: g = "habla" }, dura) {
  cerrarGlobo();
  dicho = { tipo, hacer };
  globo.innerHTML = `<div class="ms-texto">${escapar(texto)}</div>${boton ? `<button class="ms-hacer">${escapar(boton)}</button>` : ""}
    <button class="ms-cerrar" aria-label="Cerrar">${iconos.quitar}</button>`;
  globo.hidden = false;
  globo.querySelector(".ms-cerrar").onclick = () => terminar(false);
  if (boton) globo.querySelector(".ms-hacer").onclick = () => terminar(true);
  relojGlobo = setTimeout(vencer, dura);
  gesticular(g, 2600);
}
function cerrarGlobo() {
  clearTimeout(relojGlobo);
  dicho = null;
  globo.hidden = true;
}
// Cómo está la memoria de los avisos, para la pestaña «Avisos» de su rincón.
export const frecuencia = (tipo) => frecuenciaDe(memoria, tipo);
export const ponerFrecuencia = (tipo, cuanto) => recordar(anotarFrecuencia(memoria, tipo, cuanto));
// Se acabó el tiempo. Cuenta como ignorado solo si Martin estaba ahí para verlo.
const vencer = () => {
  if (Date.now() - ultima < DURA_AVISO) return terminar(false);
  cerrarGlobo();
  setTimeout(contarPendientes, 600);
};

function terminar(si) {
  const { tipo, hacer: accion } = dicho || {};
  cerrarGlobo();
  setTimeout(contarPendientes, 600);
  if (tipo) recordar(si ? anotarHecho(memoria, tipo) : anotarIgnorado(memoria, tipo));
  if (tipo && si) hacer(premiar, "aviso");
  if (!si) return;
  gesticular("celebra", 1800);
  Promise.resolve(accion?.()).catch(() => {}); // si Go falla, ya quedó anotado (go.js)
}

export function contar(texto, g = "celebra", tipo = "") {
  if (!caja || !puedeHablar() || frecuencia(tipo) === "nunca") return false;
  mostrar({ texto, gesto: g }, DURA_FRASE);
  return true;
}

async function buscarAviso() {
  contarPendientes();
  if (buscando || dicho || duerme || !puedeHablar()) return;
  buscando = true;
  try {
    for (const tipo of tiposAhora(memoria, Date.now())) {
      const a = await FUENTES[tipo]().catch(() => null);
      if (!a) continue;
      if (dicho || !puedeHablar()) return; // cambió algo mientras respondía Go
      recordar(anotarDicho(memoria, tipo, Date.now()));
      a.alDecir?.();
      return mostrar({ ...a, tipo }, DURA_AVISO);
    }
  } finally { buscando = false; }
}

function alCambiarPagina() {
  const alla = enSuRincon();
  caja.classList.toggle("ms-ausente", alla);
  caja.querySelector(".ms-casa").setAttribute("aria-pressed", String(alla));
  dibujo.pausar(alla);
  if (alla) cerrarGlobo();
  vestir();
  contarPendientes();
  if (leerRuta().seccion === "descubridor") recordar(anotarVisto(memoria, "descubridor", Date.now()));
}

function alEnsayar(tramos) {
  const r = sumarEnsayo(ensayo, tramos);
  ensayo = r.ensayo;
  if (r.llego && contar("Llevas 20 minutos ensayando. ¡Buena!", "celebra", "ensayo")) ensayo.dicho = true;
}

export const llegaronCanciones = (n) => contar(`${n === 1 ? "Llegó" : "Llegaron"} ${cuantos(n, "canción nueva", "canciones nuevas")} a tu Colección.`, "ordena", "entrada");

function abrirMenu(ave) {
  cerrarGlobo();
  gesticular("carino", 1500);
  const responder = (texto, g) => mostrar({ texto, gesto: g }, DURA_FRASE);
  const opciones = opcionesDe(responder).map((o) => ({ ...o, accion: (d) => Promise.resolve(o.accion(d)).catch(() => {}) }));
  opciones.push("-", { texto: "Libreta", icono: iconos.libreta, accion: alternarLibreta }); // siempre, esté donde esté
  const r = ave.getBoundingClientRect();
  menuEn({ x: r.left, y: r.top }, opciones);
  // El menú se abre hacia abajo: se sube para que no tape a la mascota.
  const menu = document.querySelector(".menu-contextual");
  menu.style.top = `${Math.max(8, r.top + 16 - menu.offsetHeight)}px`;
}
