// mascota.js: Maqui, el chucao que vive en la barra lateral (0.11.3).
//
//   montarMascota(caja)   → la dibuja en su lugar (barra-lateral.js, una sola vez)
//   contar(texto, gesto)  → que diga algo que acaba de pasar; false si ahora no puede hablar
//
// Qué hace: respira, se duerme si no pasa nada, baila según el género de lo que suena
// (animaciones.js), avisa cosas útiles (avisos.js y fuentes.js) y ofrece tres opciones al
// tocarla (menu.js). En Karaoke, en el modo escenario y con una ventana abierta no habla.
//
// Gasta lo mínimo: un solo reloj cambia el cuadro, de 2 a 11 veces por segundo, y se apaga con la
// ventana minimizada. Con «reducir movimiento» de Windows queda quieta.
import { escuchar } from "../go.js";
import { cuantos, texto as escapar } from "../formato.js";
import { iconos } from "../iconos.js";
import { menuEn, avisar } from "../aviso.js";
import { leerRuta } from "../rutas.js";
import { reproductor } from "../motor-audio/reproductor.js";
import { ANIMACIONES, CUADROS, animacionDe } from "./animaciones.js";
import { MEMORIA_VACIA, anotarDicho, anotarHecho, anotarIgnorado, anotarVisto, sumarEnsayo, tiposAhora } from "./avisos.js";
import { FUENTES } from "./fuentes.js";
import { opcionesDe } from "./menu.js";

const CLAVE = "mascota";
const NOMBRE = "Maqui";
const DUERME = 4 * 60_000;       // sin música, mouse ni teclado
const PRIMERO = 45_000;          // el primer aviso, después de abrir la app
const REVISA = 5 * 60_000;       // cada cuánto mira si tiene algo que decir
const DURA_AVISO = 14_000;
const DURA_FRASE = 5_000;
const ENCIMA = ".karaoke, .escenario, dialog[open]";

let memoria = leer();
let caja = null, dibujo = null, globo = null;
let cual = "", cuadro = 0, relojCuadro = 0;
let gesto = "", relojGesto = 0;
let duerme = false, ultima = Date.now(), relojSueno = 0;
let dicho = null, relojGlobo = 0; // lo que está diciendo: { tipo, hacer }
let buscando = false;
let ensayo = null;
const quieta = matchMedia("(prefers-reduced-motion: reduce)");

function leer() {
  try { return { ...MEMORIA_VACIA, ...JSON.parse(localStorage.getItem(CLAVE)) }; } catch { return MEMORIA_VACIA; }
}
function recordar(m) {
  memoria = m;
  localStorage.setItem(CLAVE, JSON.stringify(m));
}

export function montarMascota(lugar) {
  caja = lugar;
  caja.innerHTML = `
    <div class="ms-globo" role="status" hidden></div>
    <div class="ms-percha">
      <button class="ms-ave" aria-haspopup="menu" aria-label="${NOMBRE}" title="${NOMBRE}"><i></i></button>
      <button class="ms-callar"></button>
    </div>`;
  globo = caja.querySelector(".ms-globo");
  dibujo = caja.querySelector(".ms-ave i");
  const ave = caja.querySelector(".ms-ave");
  ave.onclick = (e) => { e.stopPropagation(); abrirMenu(ave); };
  ave.oncontextmenu = (e) => { e.preventDefault(); abrirMenu(ave); };
  caja.querySelector(".ms-callar").onclick = () => {
    recordar({ ...memoria, callado: !memoria.callado });
    if (memoria.callado) cerrarGlobo();
    pintarCallar();
    avisar(memoria.callado ? `${NOMBRE} no dará avisos` : `${NOMBRE} vuelve a avisar`);
  };
  globo.onmouseenter = () => clearTimeout(relojGlobo);
  globo.onmouseleave = () => { if (dicho) relojGlobo = setTimeout(vencer, DURA_FRASE); };
  pintarCallar();

  reproductor.addEventListener("cambio", pintar);
  reproductor.addEventListener("estado", pintar);
  document.addEventListener("visibilitychange", pintar);
  quieta.addEventListener("change", () => { cual = ""; pintar(); });
  for (const e of ["pointermove", "pointerdown", "keydown", "wheel"]) window.addEventListener(e, seMovio, { capture: true, passive: true });
  relojSueno = setTimeout(verSueno, DUERME);
  pintar();

  escuchar("musica:agregar-fin", (r) => { if (!r.pausa && !r.problema) gesticular("celebra", 2600); });
  window.addEventListener("favoritas", () => gesticular("carino", 2200));
  window.addEventListener("ensayo", (e) => alEnsayar(e.detail));
  window.addEventListener("hashchange", alCambiarPagina);
  alCambiarPagina();
  setTimeout(() => { buscarAviso(); setInterval(buscarAviso, REVISA); }, PRIMERO);
}

function pintarCallar() {
  const b = caja.querySelector(".ms-callar"), si = memoria.callado;
  b.innerHTML = si ? iconos.campanaNo : iconos.campana;
  b.title = si ? "Volver a avisar" : "Silenciar avisos";
  b.setAttribute("aria-label", b.title);
  b.setAttribute("aria-pressed", String(si));
}

// ---------- El dibujo ----------

function pintar() {
  if (reproductor.sonando) duerme = false;
  const nueva = animacionDe({ gesto, suena: reproductor.sonando, genero: reproductor.actual?.genero, duerme });
  const andando = !document.hidden && !quieta.matches;
  if (nueva === cual && andando === Boolean(relojCuadro)) return;
  clearInterval(relojCuadro);
  relojCuadro = 0;
  if (nueva !== cual) cuadro = 0;
  cual = nueva;
  const [fila, ms] = ANIMACIONES[cual];
  dibujo.style.setProperty("--fila", fila);
  dibujo.style.setProperty("--cuadro", cuadro);
  if (andando) relojCuadro = setInterval(() => dibujo.style.setProperty("--cuadro", cuadro = (cuadro + 1) % CUADROS), ms / CUADROS);
}

function gesticular(nombre, ms) {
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

// ---------- Lo que dice ----------

const puedeHablar = () => !memoria.callado && !document.hidden && !document.querySelector(ENCIMA);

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
// Se acabó el tiempo. Cuenta como ignorado solo si Martin estaba ahí para verlo.
const vencer = () => (Date.now() - ultima < DURA_AVISO ? terminar(false) : cerrarGlobo());

function terminar(si) {
  const { tipo, hacer } = dicho || {};
  cerrarGlobo();
  if (tipo) recordar(si ? anotarHecho(memoria, tipo) : anotarIgnorado(memoria, tipo));
  if (!si) return;
  gesticular("celebra", 1800);
  Promise.resolve(hacer?.()).catch(() => {}); // si Go falla, ya quedó anotado (go.js)
}

export function contar(texto, g = "celebra") {
  if (!caja || !puedeHablar()) return false;
  mostrar({ texto, gesto: g }, DURA_FRASE);
  return true;
}

async function buscarAviso() {
  if (buscando || dicho || duerme || !puedeHablar()) return;
  buscando = true;
  try {
    for (const tipo of tiposAhora(memoria, Date.now())) {
      const a = await FUENTES[tipo]().catch(() => null);
      if (!a) continue;
      if (dicho || !puedeHablar()) return; // cambió algo mientras respondía Go
      recordar(anotarDicho(memoria, tipo, Date.now()));
      return mostrar({ ...a, tipo }, DURA_AVISO);
    }
  } finally { buscando = false; }
}

function alCambiarPagina() {
  if (leerRuta().seccion === "descubridor") recordar(anotarVisto(memoria, "descubridor", Date.now()));
}

function alEnsayar(tramos) {
  const r = sumarEnsayo(ensayo, tramos);
  ensayo = r.ensayo;
  if (r.llego && contar("Llevas 20 minutos ensayando. ¡Buena!")) ensayo.dicho = true;
}

export const llegaronCanciones = (n) => contar(`${n === 1 ? "Llegó" : "Llegaron"} ${cuantos(n, "canción nueva", "canciones nuevas")} a tu Colección.`);

function abrirMenu(ave) {
  cerrarGlobo();
  gesticular("carino", 1500);
  const responder = (texto, g) => mostrar({ texto, gesto: g }, DURA_FRASE);
  const opciones = opcionesDe(responder).map((o) => ({ ...o, accion: (d) => Promise.resolve(o.accion(d)).catch(() => {}) }));
  const r = ave.getBoundingClientRect();
  menuEn({ x: r.left, y: r.top }, opciones);
  // El menú se abre hacia abajo: se sube para que no tape a la mascota.
  const menu = document.querySelector(".menu-contextual");
  menu.style.top = `${Math.max(8, r.top + 16 - menu.offsetHeight)}px`;
}
