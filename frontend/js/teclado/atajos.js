// atajos.js: el teclado de toda la app. Qué hace cada tecla está en docs/README.md, «Teclado».
//
// Un solo oyente para todo. El orden importa: primero se respeta a quien está escribiendo,
// después lo que esté abierto encima (menú, ventanita, karaoke) y al final los atajos.
import { reproductor } from "../motor-audio/reproductor.js";
import { alternarFavorita } from "../favoritos.js";
import { areas, buscarArea } from "../areas.js";
import { leerRuta, ir } from "../rutas.js";
import { alternarAyuda } from "./ayuda.js";
import { mover, saltarFilas, cambiarZona, enfocar, enfocarInicio, encima, olvidar, pagina, seVe, vigilarFoco, FILAS } from "./foco.js";

const FLECHAS = { ArrowUp: "arriba", ArrowDown: "abajo", ArrowLeft: "izquierda", ArrowRight: "derecha" };
const SALTO = 5; // segundos

const pulsar = (id) => document.getElementById(id)?.click();
const volumen = (d) => {
  // Por el deslizador, para que la barra se repinte igual que con el mouse.
  const v = document.getElementById("br-volumen");
  v.value = Number(v.value) + d;
  v.dispatchEvent(new Event("input"));
};

// Abre o cierra el panel de la cola; al abrirlo, el foco entra en él.
function panel(boton) {
  pulsar(boton);
  const p = document.getElementById("panel-cola");
  if (!p.hidden) enfocarInicio(p);
}

function buscarAlgo() {
  const campo = [...pagina().querySelectorAll('input[type="search"]')].find(seVe);
  if (campo) { enfocar(campo); campo.select(); return; }
  ir("#/musica/coleccion"); // las demás páginas no tienen buscador
  setTimeout(() => { // la página nueva ya se dibujó; si estaba en Listas, se pasa a Discos
    if (!seVe(document.getElementById("buscar"))) pagina().querySelector('[data-pestana="0"]').click();
    enfocar(document.getElementById("buscar"));
  }, 0);
}

// Pestañas de la página (Discos | Listas, Afinador | Metrónomo…).
function cambiarPestana(paso) {
  const pestanas = [...pagina().querySelectorAll('[role="tab"]')].filter(seVe);
  if (!pestanas.length) return;
  const i = pestanas.findIndex((p) => p.getAttribute("aria-selected") === "true");
  const p = pestanas[(i + paso + pestanas.length) % pestanas.length];
  p.click();
  enfocar(pestanas.includes(p) && p.isConnected ? p : pagina());
}

function abrirOpciones() {
  const el = document.activeElement;
  if (!el || el === document.body) return;
  const r = el.getBoundingClientRect();
  el.dispatchEvent(new MouseEvent("contextmenu", {
    bubbles: true, cancelable: true, clientX: r.left + Math.min(r.width / 2, 260), clientY: r.top + Math.min(r.height / 2, 200),
  }));
}

function marcarEnfocada() {
  const c = document.activeElement?.closest(FILAS)?.querySelector("[data-fav]");
  if (c) c.click();
}

// Letras sueltas: lo que suena. Funcionan también en Karaoke.
const DE_SONIDO = {
  a: () => reproductor.alternarAleatorio(),
  r: () => reproductor.cambiarRepetir(),
  m: () => pulsar("br-silencio"),
  f: () => reproductor.actual && alternarFavorita(reproductor.actual),
};
// Letras sueltas: moverse por la app.
const DE_LA_APP = {
  q: () => panel("br-cola"),
  l: () => panel("br-letra"),
  k: () => pulsar("br-karaoke"),
  s: () => pulsar("br-sonido"),
  o: () => abrirOpciones(),
  "/": () => buscarAlgo(),
};

// Solo con el Metrónomo, los Acordes, el Cancionero o las Tablaturas a la vista. + y − se pueden mantener apretadas.
const DE_ACORDES = { p: "ac-escuchar" };
const DEL_CANCIONERO = { d: "cn-deslizar", e: "cn-escenario", t: "cn-tablatura", p: "cn-tocar-tablatura" };
const DE_TABLATURAS = { p: "tb-escuchar" }; // las de escribir están en paginas/tablaturas.js
const DEL_METRONOMO = { p: "mt-iniciar", t: "mt-tap", "+": "mt-mas", "-": "mt-menos" };

// ¿Se está escribiendo? (los deslizadores y casillas no cuentan)
const NO_ESCRIBEN = ["range", "checkbox", "radio", "button", "submit", "color", "file"];
const escribe = (el) => el.isContentEditable || el.matches?.("textarea, select") || (el.tagName === "INPUT" && !NO_ESCRIBEN.includes(el.type));

function alTeclear(e) {
  if (e.defaultPrevented || e.isComposing) return;
  const hecho = () => { e.preventDefault(); return true; };
  const el = e.target;
  const sobre = encima();
  const enVentana = sobre?.matches("dialog");
  const enMenu = sobre?.matches(".menu");
  const enKaraoke = sobre?.matches(".karaoke, .escenario");
  const flecha = FLECHAS[e.key];
  const lateral = flecha === "izquierda" || flecha === "derecha";
  const texto = escribe(el);

  if (e.key === "F1") {
    hecho();
    if (!enVentana || sobre.matches(".ventana-atajos")) alternarAyuda();
    return;
  }
  if (sobre?.matches(".ventana-atajos")) return; // solo se lee: las flechas la desplazan

  // ----- Con Ctrl o Alt: funcionan aunque se esté escribiendo, salvo las flechas -----
  if (e.altKey && !e.ctrlKey && !sobre) {
    if (lateral && !texto) { hecho(); flecha === "izquierda" ? history.back() : history.forward(); return; }
    const area = /^Digit[1-9]$/.test(e.code) && areas[Number(e.code.slice(5)) - 1];
    if (area) { hecho(); ir(`#/${area.id}`); }
    return; // Alt + ↑ ↓ mueve canciones: lo atiende la lista (coleccion/listas.js)
  }
  if (e.altKey || e.metaKey) return;
  if (e.ctrlKey) {
    if (flecha && !texto && !enVentana) {
      hecho();
      if (flecha === "derecha") reproductor.siguiente();
      else if (flecha === "izquierda") reproductor.anterior();
      else volumen(flecha === "arriba" ? 5 : -5);
      return;
    }
    if (sobre) return;
    if (e.key === "Tab") { hecho(); return cambiarPestana(e.shiftKey ? -1 : 1); }
    if (e.key.toLowerCase() === "f") { hecho(); return buscarAlgo(); }
    if (e.key === ",") { hecho(); return ir("#/ajustes"); }
    if (/^Digit\d$/.test(e.code)) {
      const area = buscarArea(leerRuta().area) || areas[0];
      const n = Number(e.code.slice(5));
      if (n === 0) { hecho(); return ir(`#/${area.id}`); }
      if (area.secciones[n - 1]) { hecho(); return ir(`#/${area.id}/${area.secciones[n - 1].id}`); }
    }
    return;
  }

  if (e.key === "F6" && !sobre) { hecho(); return cambiarZona(e.shiftKey ? -1 : 1); }

  // ----- Escribiendo: solo se sale del campo -----
  if (texto) {
    if (el.isContentEditable) { // la letra del Cancionero: sus teclas están en editor-hoja.js
      if (e.key === "Escape") { hecho(); el.blur(); enfocar(pagina()); }
      return;
    }
    if (el.tagName === "SELECT") { if (lateral) { hecho(); mover(flecha); } return; }
    if (el.tagName === "TEXTAREA" || enVentana) return;
    if (el.type === "search" && e.key === "Enter") {
      hecho();
      if (enMenu) return [...sobre.querySelectorAll("[data-valor]")].find(seVe)?.click();
      return void setTimeout(() => enfocarInicio(), 350); // el buscador espera a que se deje de escribir
    }
    if (e.key === "Escape" && !enMenu && !el.value) { hecho(); olvidar(); enfocar(pagina()); }
    else if ((flecha === "arriba" || flecha === "abajo") && el.type !== "number" && !e.shiftKey && !el.hasAttribute("list") && el.getAttribute("aria-expanded") !== "true") { hecho(); mover(flecha); }
    return;
  }

  // ----- Flechas -----
  if (flecha) {
    if (e.shiftKey) {
      if (lateral && !enVentana) { hecho(); reproductor.adelantar(flecha === "derecha" ? SALTO : -SALTO); }
      return;
    }
    if (el.type === "range") {
      // La barra de avance va de 5 en 5 segundos; los demás deslizadores, a su paso normal.
      if (el.id === "br-avance" && lateral) { hecho(); return reproductor.adelantar(flecha === "derecha" ? SALTO : -SALTO); }
      const r = el.getBoundingClientRect();
      if (lateral === (r.width >= r.height)) return;
    }
    if (lateral && !sobre && mueveElCoverFlow(el)) return;
    hecho();
    return void mover(flecha);
  }
  if (["Home", "End", "PageUp", "PageDown"].includes(e.key)) {
    if (!mueveElCoverFlow(el) && saltarFilas(e.key)) hecho();
    return;
  }

  // ----- Intro: en filas y tarjetas hace lo mismo que el clic -----
  if (e.key === "Enter") {
    if (!el.matches("button, a, input, select, .cf-escenario") && el.onclick) { hecho(); el.click(); }
    return;
  }
  if (enVentana) return;
  if (e.code === "Space") {
    if (enMenu || el.type === "checkbox" || el.type === "radio") return;
    if (!e.repeat) reproductor.alternar();
    return hecho(); // que no pulse además el botón enfocado ni desplace la página
  }
  const letra = e.key.toLowerCase();
  const deEnsayo = !sobre && [DEL_METRONOMO, DE_ACORDES, DEL_CANCIONERO, DE_TABLATURAS].map((t) => document.getElementById(t[letra])).find((b) => b && seVe(b));
  if (deEnsayo) {
    hecho();
    if (!e.repeat || letra === "+" || letra === "-") deEnsayo.click();
    return;
  }
  if (enMenu || e.repeat) return;
  if (e.shiftKey && letra === "f") { hecho(); return marcarEnfocada(); }
  const accion = DE_SONIDO[letra] || (!enKaraoke && DE_LA_APP[letra]);
  if (accion && (!e.shiftKey || letra === "/")) { hecho(); accion(); }
}

// ← → mueven el Cover Flow (cover-flow.js) si el foco está en él o en ninguna parte.
function mueveElCoverFlow(el) {
  const flujo = pagina().querySelector(".cf-escenario");
  return Boolean(flujo && seVe(flujo) && (el === document.body || el === pagina() || flujo.contains(el)));
}

export function activarTeclado() {
  vigilarFoco();
  document.addEventListener("keydown", alTeclear);
}
