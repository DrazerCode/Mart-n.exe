// foco.js: mover el foco por toda la app con las flechas, y no perderlo.
//
// Tres ideas:
//
// 1. «Navegables»: además de los botones, enlaces y campos, se puede parar el foco en las
//    filas y tarjetas que responden al clic (canciones, discos, la cola…). Esas no son
//    botones de verdad, así que se declaran aquí, en FILAS y TARJETAS.
// 2. Las flechas van a lo más cercano que se ve hacia ese lado (geometria.js). Por eso no hay
//    que programar nada en cada página: una página nueva funciona sola. Primero se busca
//    dentro de la misma zona (barra lateral, página, cola, barra de reproducción) y después
//    en las otras. En una fila, ↑ ↓ cambian de fila y → entra a sus botones.
// 3. Las páginas se vuelven a dibujar a cada rato (cambió la canción, llegaron datos) y eso
//    borra el elemento que tenía el foco. Se recuerda su lugar («ruta») y al aparecer el
//    nuevo en ese mismo lugar, se le devuelve.
//
// Nada de esto actúa mientras se usa el mouse (`conTeclado`).
import { masCercana } from "./geometria.js";

export const FILAS = ".tabla-canciones .fila[data-i], .fila-disco, .fila-top, .lista-cola li, .cn-fila";
const TARJETAS = ".tarjeta-disco, .tarjeta-mezcla, .descubre-cabeza[data-abrir], .letra p[data-i], .karaoke p[data-i]";
const CONTROLES = 'button:not([disabled]):not([tabindex="-1"]), a[href], input:not([disabled]), select:not([disabled]), textarea, [tabindex="0"]';
const ZONAS = ["#barra-lateral", "#libreta", "#pagina", "#panel-cola", "#barra-reproduccion"];
// Lo que se abre encima y, mientras está, se queda con las flechas (el último gana).
const ENCIMA = ".karaoke, .escenario, .menu:not([hidden]), dialog[open]";

let conTeclado = false;
export const pagina = () => document.getElementById("pagina");
export const seVe = (el) => el.isConnected && el.getClientRects().length > 0;
const esClicable = (el) => !el.matches(`${FILAS}, ${TARJETAS}`) || el.onclick !== null;
const filaDe = (el) => { const f = el.closest(FILAS); return f && f.onclick ? f : null; };

export const encima = () => [...document.querySelectorAll(ENCIMA)].filter(seVe).at(-1) || null;
const zonaDe = (el) => el.closest(ZONAS.join(","));

// Todo lo que puede recibir el foco dentro de `raiz`. Los botones de una fila no se
// incluyen: a ellos se entra con → desde su fila.
function navegables(raiz) {
  return [...raiz.querySelectorAll(`${CONTROLES}, ${FILAS}, ${TARJETAS}`)]
    .filter((el) => esClicable(el) && seVe(el) && !el.closest(".vacia .br-centro") && (filaDe(el) ?? el) === el);
}

export function enfocar(el, opciones) {
  if (!el) return false;
  if (el.tabIndex < 0 && !el.hasAttribute("tabindex")) el.tabIndex = -1; // filas y tarjetas
  el.focus(opciones);
  if (!opciones?.preventScroll) el.scrollIntoView({ block: "nearest", inline: "nearest" });
  return document.activeElement === el;
}

// ---------- Flechas ----------

// Las filas hermanas de una fila, para saltar rápido aunque haya miles.
const filasJuntoA = (fila) => [...fila.parentElement.children].filter((f) => f.matches(FILAS) && f.onclick);
const botonesDe = (fila) => [...fila.querySelectorAll(CONTROLES)].filter(seVe);

function vecina(fila, paso) {
  let f = fila;
  do f = paso > 0 ? f.nextElementSibling : f.previousElementSibling;
  while (f && !(f.matches(FILAS) && f.onclick && seVe(f)));
  return f;
}

// Mueve el foco. Devuelve true si había a dónde ir.
export function mover(direccion) {
  const el = document.activeElement;
  const sobre = encima();
  if (!el || el === document.body || el === pagina() || (sobre && !sobre.contains(el))) return enfocarInicio(sobre);

  // Dentro de una fila
  const fila = filaDe(el);
  if (fila) {
    const vertical = direccion === "arriba" || direccion === "abajo";
    const botones = botonesDe(fila);
    const i = botones.indexOf(el);
    if (vertical) {
      const otra = vecina(fila, direccion === "abajo" ? 1 : -1);
      // Desde un botón se baja al mismo botón de la fila siguiente.
      if (otra) return enfocar((i >= 0 && botonesDe(otra)[i]) || otra);
    } else {
      const destino = botones[i + (direccion === "derecha" ? 1 : -1)];
      if (destino && (i >= 0 || direccion === "derecha")) return enfocar(destino);
      if (i === 0) return enfocar(fila); // ← desde el primer botón vuelve a la fila
      if (i > 0) return true;            // último botón: no hay más
    }
  }

  const caja = (fila || el).getBoundingClientRect();
  const ir = (lista) => {
    lista = lista.filter((x) => x !== el && x !== fila);
    return enfocar(lista[masCercana(caja, lista.map((x) => x.getBoundingClientRect()), direccion)]);
  };
  if (sobre) return ir(navegables(sobre)) || darLaVuelta(sobre, direccion);
  const zona = zonaDe(el);
  if (zona && ir(navegables(zona))) return true;
  // Otras zonas: solo lo que está a la vista (no lo que quedó más abajo al desplazar).
  // La barra lateral queda a un lado (← →) y la de reproducción abajo (↑ ↓).
  const vertical = direccion === "arriba" || direccion === "abajo";
  if (vertical && zona?.id === "barra-lateral") return false;
  const sinCamino = vertical ? "#barra-lateral" : "#barra-reproduccion";
  return ir(ZONAS.filter((z) => z !== sinCamino).map((z) => document.querySelector(z)).filter((z) => z && z !== zona && seVe(z)).flatMap((z) => {
    const m = z.getBoundingClientRect();
    return navegables(z).filter((x) => { const r = x.getBoundingClientRect(); return r.bottom > m.top && r.top < m.bottom && r.right > m.left && r.left < m.right; });
  }));
}

// En los menús, bajar desde el último vuelve al primero (y al revés).
function darLaVuelta(sobre, direccion) {
  if (!sobre.matches(".menu") || direccion === "izquierda" || direccion === "derecha") return false;
  return enfocar(navegables(sobre).at(direccion === "abajo" ? 0 : -1));
}

// Inicio, Fin, Re Pág y Av Pág entre las filas de una lista. Devuelve true si se movió.
export function saltarFilas(tecla) {
  const fila = filaDe(document.activeElement || document.body);
  if (!fila) return false;
  const filas = filasJuntoA(fila);
  const i = filas.indexOf(fila);
  const destino = { Home: 0, End: filas.length - 1, PageUp: Math.max(0, i - 10), PageDown: Math.min(filas.length - 1, i + 10) }[tecla];
  return destino !== undefined && enfocar(filas[destino]);
}

// Lo primero útil: la canción marcada o la primera fila; si no hay, el Cover Flow; si no,
// lo primero que haya.
export function enfocarInicio(raiz = null) {
  raiz ||= pagina();
  const primero = [...raiz.querySelectorAll(FILAS)].filter((f) => f.onclick && seVe(f));
  const flujo = raiz.querySelector(".cf-escenario");
  const pestana = [...raiz.querySelectorAll('[role="tab"][aria-selected="true"]')].find(seVe); // la que se está viendo, no la primera
  return enfocar(raiz.matches(".menu, dialog") ? navegables(raiz)[0]
    : primero.find((f) => f.classList.contains("sonando")) || primero[0] || (flujo && seVe(flujo) ? flujo : pestana || navegables(raiz)[0]));
}

// F6: pasa a la zona siguiente (o a la anterior).
export function cambiarZona(paso) {
  const zonas = ZONAS.map((z) => document.querySelector(z)).filter((z) => z && seVe(z));
  const i = zonas.indexOf(zonaDe(document.activeElement));
  const z = zonas[(i + paso + zonas.length) % zonas.length];
  if (z.id === "barra-lateral") return enfocar(z.querySelector(".seccion.actual, .area.actual") || navegables(z)[0]);
  if (z.id === "barra-reproduccion") return enfocar(z.classList.contains("vacia") ? navegables(z).at(-1) : z.querySelector("#br-play"));
  return enfocarInicio(z);
}

// ---------- No perder el foco ----------

// Dónde está un elemento: el ancestro con id más cercano y el camino de hijos hasta él.
function rutaHasta(el) {
  const camino = [];
  while (el && !el.id) { camino.unshift([...el.parentElement.children].indexOf(el)); el = el.parentElement; if (!el || el === document.body) return null; }
  return { id: el.id, camino };
}
function buscarRuta({ id, camino }) {
  for (const base of document.querySelectorAll(`[id="${CSS.escape(id)}"]`)) {
    let el = base;
    for (const i of camino) el = el?.children[i];
    if (el && seVe(el) && !el.disabled) return el;
  }
  return null;
}

const recordado = { pagina: null, cola: null }; // la cola se abre y se cierra: se recuerda aparte
let enCola = false;

document.addEventListener("focusin", (e) => {
  if (!conTeclado || e.target === pagina() || e.target.closest(ENCIMA)) return;
  enCola = Boolean(e.target.closest("#panel-cola"));
  recordado[enCola ? "cola" : "pagina"] = rutaHasta(e.target);
});

export function olvidar() { recordado.pagina = recordado.cola = null; }

function recuperar() {
  if (!conTeclado) return;
  const el = document.activeElement;
  const sobre = encima();
  if (sobre) { // se abrió un menú con el teclado: el foco entra en él
    if (sobre.matches(".menu") && !sobre.contains(el)) enfocarInicio(sobre);
    return;
  }
  if (el && el !== document.body && el !== pagina() && seVe(el)) return;
  const ruta = (enCola && recordado.cola) || recordado.pagina;
  const nuevo = (ruta && buscarRuta(ruta)) || (enCola && recordado.pagina && buscarRuta(recordado.pagina));
  enfocar(nuevo || pagina(), { preventScroll: true });
}

export function vigilarFoco() {
  pagina().tabIndex = -1; // para poder dejar el foco «en la página»
  document.addEventListener("keydown", (e) => { if (!["Shift", "Control", "Alt", "Meta"].includes(e.key)) conTeclado = true; }, true);
  document.addEventListener("pointerdown", () => { conTeclado = false; }, true);
  // Al cambiar de página, lo recordado de la anterior ya no sirve: el foco pasa a la nueva.
  window.addEventListener("hashchange", () => {
    if (!conTeclado) return;
    olvidar();
    document.activeElement?.blur();
  });
  new MutationObserver(recuperar).observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ["hidden"] });
}
