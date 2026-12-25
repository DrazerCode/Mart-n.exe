// escenario.js: el modo escenario del Cancionero (0.9.5). Pantalla completa, letra grande y
// avance automático, para tocar sin usar las manos.
//
// Cómo avanza:
//   - Si suena la canción y se sabe en qué segundo va cada línea, la sigue y marca el acorde.
//   - Si suena, pero sin tiempos, se desliza mientras suene (y se detiene en pausa).
//   - Sin música, «Deslizar» la mueve a la velocidad elegida.
// Si Martin mueve la letra a mano, el seguimiento le da unos segundos antes de volver.
//
// Teclas: Espacio parte o detiene, D desliza, + y − el tamaño, Esc cierra.
import { pantallaCompleta } from "../go.js";
import { iconos } from "../iconos.js";
import { texto } from "../formato.js";
import { reproductor } from "../motor-audio/reproductor.js";
import { acordeActual } from "./acorde-actual.js";
import { lugarEn } from "./guion.js";
import { htmlHoja, marcarAcorde, marcarLinea } from "./hoja.js";
import { Deslizador, VELOCIDAD, encajar, velocidadPara } from "./deslizador.js";

const LETRA = { min: 20, max: 80, paso: 4, fabrica: 36 };
const BASE = 16;             // tamaño de la hoja normal: la velocidad se guarda en esa medida
const ESPERA_MANO = 4000;    // ms sin seguir después de mover la letra a mano
const ESCONDER = 3000;       // ms sin mover el mouse para esconder los controles

let abierto = null;
let avanza = () => false;
export const escenarioAvanza = () => abierto !== null && avanza(); // ¿la letra se está moviendo sola?

// hoja: la del Cancionero. lineas: como se ven (con tono y cejilla). guion(): qué va en cada
// segundo (guion.js); puede llegar con el escenario ya abierto.
// tocar(): reproduce o pausa la canción. aVista(acorde): lo que suena → la postura.
// alCambiarVelocidad(v): para guardarla.
export function abrirEscenario({ hoja, lineas, tono, guion, tocar, aVista, alCambiarVelocidad }) {
  if (abierto) return;
  const volverA = document.activeElement;
  const conCancion = Boolean(hoja.cancionId);
  const conTiempos = () => guion().length > 2;
  const suena = () => conCancion && reproductor.actual?.id === hoja.cancionId;
  let letra = Number(localStorage.getItem("escenario.letra")) || LETRA.fabrica;
  letra = Math.min(LETRA.max, Math.max(LETRA.min, letra));

  const caja = document.createElement("div");
  caja.className = "escenario";
  caja.setAttribute("role", "dialog");
  caja.setAttribute("aria-label", `Escenario: ${hoja.titulo}`);
  caja.innerHTML = `
    <header class="es-barra">
      <div class="es-titulo"><strong>${texto(hoja.titulo)}</strong> <span class="apagado">${texto(hoja.artista)}</span></div>
      <span class="mono es-dato">${texto(tono || "")}${hoja.cejilla ? ` · Cejilla ${hoja.cejilla}` : ""}</span>
      <span class="mono es-acorde" id="es-acorde"></span>
      <button class="boton-redondo" id="es-cerrar" title="Cerrar" aria-label="Cerrar">${iconos.quitar}</button>
    </header>
    <div class="es-letra cn-hoja" id="es-letra" tabindex="-1">${htmlHoja(lineas)}</div>
    <footer class="es-barra">
      ${conCancion ? `<button class="boton-herramienta" id="es-tocar"></button>` : ""}
      <button class="boton-herramienta" id="es-deslizar" aria-pressed="false"></button>
      <input type="range" class="deslizador" id="es-velocidad" min="${VELOCIDAD.min}" max="${VELOCIDAD.max}" aria-label="Velocidad" title="Velocidad">
      <span class="espacio"></span>
      <button class="boton-redondo" id="es-menos" title="Letra más chica" aria-label="Letra más chica">−</button>
      <button class="boton-redondo" id="es-mas" title="Letra más grande" aria-label="Letra más grande">+</button>
    </footer>`;
  document.body.append(caja);
  pantallaCompleta(true);
  const $ = (id) => caja.querySelector(`#${id}`);
  const zona = $("es-letra");

  // ---------- Avance ----------
  const deslizador = new Deslizador(zona, pintarDeslizar);
  avanza = () => deslizador.andando;
  let velocidad = hoja.velocidad;
  let deslizaSolo = false; // partió por la música, no por Martin
  let sigueHasta = 0; // momento hasta el que manda la mano de Martin
  function pintarDeslizar(andando = deslizador.andando) {
    $("es-deslizar").innerHTML = `${andando ? iconos.pausa : iconos.bajar}<span>Deslizar</span>`;
    $("es-deslizar").setAttribute("aria-pressed", String(andando));
    $("es-deslizar").classList.toggle("encendido", andando);
  }
  // Con la letra más grande hay más que recorrer: la velocidad crece en la misma proporción.
  function ajustarVelocidad() {
    const v = velocidad || encajar(velocidadPara(deslizador.recorrido, hoja.duracionMs / 1000) * (BASE / letra));
    deslizador.velocidad = v * (letra / BASE);
    const barra = $("es-velocidad");
    barra.value = v;
    barra.style.setProperty("--relleno", `${((barra.value - barra.min) / (barra.max - barra.min)) * 100}%`);
  }
  const siguiendo = () => conTiempos() && suena() && !deslizador.andando;
  function seguir() {
    if (!suena()) { marcarAcorde(zona, null); return void marcarLinea(zona, -1); }
    if (deslizaSolo && conTiempos()) { deslizaSolo = false; deslizador.parar(); } // ya se sabe dónde va
    const { linea, acorde } = lugarEn(guion(), (reproductor.motor.actual || 0) + 0.15);
    marcarAcorde(zona, acorde);
    const p = marcarLinea(zona, linea);
    if (p) centrar(p);
  }
  function centrar(p, suave = true) {
    if (!p || !siguiendo() || performance.now() < sigueHasta) return;
    const arriba = p.offsetTop - zona.clientHeight * 0.38;
    zona.scrollTo({ top: arriba, behavior: suave && !matchMedia("(prefers-reduced-motion: reduce)").matches ? "smooth" : "auto" });
  }
  const aMano = () => { sigueHasta = performance.now() + ESPERA_MANO; };
  zona.addEventListener("wheel", aMano, { passive: true });
  zona.addEventListener("touchmove", aMano, { passive: true });
  zona.addEventListener("pointerdown", aMano);

  function ponerLetra(n) {
    const lugar = zona.scrollTop / (zona.scrollHeight || 1);
    letra = Math.min(LETRA.max, Math.max(LETRA.min, n));
    localStorage.setItem("escenario.letra", letra);
    zona.style.fontSize = `${letra}px`;
    zona.scrollTop = lugar * zona.scrollHeight;
    ajustarVelocidad();
    centrar(zona.querySelector(".cn-linea.actual"), false);
  }

  // ---------- Con la música ----------
  function pintarTocar() {
    if (!conCancion) return;
    const si = suena() && reproductor.sonando;
    $("es-tocar").innerHTML = `${si ? iconos.pausa : iconos.reproducir}<span>${si ? "Pausa" : "Reproducir"}</span>`;
  }
  let sonaba = suena() && reproductor.sonando;
  function alEstado() {
    pintarTocar();
    const si = suena() && reproductor.sonando;
    if (si !== sonaba && !conTiempos()) { deslizaSolo = si; if (si) deslizador.partir(); else deslizador.parar(); }
    sonaba = si;
    seguir();
  }
  function pintarAcorde() {
    $("es-acorde").textContent = suena() && acordeActual.nombre ? aVista(acordeActual.nombre) : "";
  }
  const escuchas = [
    [reproductor, "cambio", alEstado], [reproductor, "estado", alEstado], [reproductor, "tiempo", seguir],
    [acordeActual, "acorde", pintarAcorde],
  ];
  escuchas.forEach(([de, evento, f]) => de.addEventListener(evento, f));

  // ---------- Botones y teclas ----------
  const deslizar = () => deslizador.alternar();
  $("es-deslizar").onclick = deslizar;
  if (conCancion) $("es-tocar").onclick = () => tocar();
  $("es-menos").onclick = () => ponerLetra(letra - LETRA.paso);
  $("es-mas").onclick = () => ponerLetra(letra + LETRA.paso);
  $("es-cerrar").onclick = () => cerrar();
  $("es-velocidad").oninput = (e) => { velocidad = Number(e.target.value); ajustarVelocidad(); alCambiarVelocidad(velocidad); };

  function teclas(e) {
    if (e.ctrlKey || e.altKey || e.metaKey || document.querySelector("dialog[open]")) return;
    const pagina = zona.clientHeight * 0.7;
    const accion = {
      Escape: () => cerrar(),
      " ": () => { if (!e.repeat) (conCancion ? tocar : deslizar)(); },
      d: () => { if (!e.repeat) deslizar(); },
      "+": () => ponerLetra(letra + LETRA.paso),
      "-": () => ponerLetra(letra - LETRA.paso),
      ArrowDown: () => { aMano(); zona.scrollTop += letra * 2; },
      ArrowUp: () => { aMano(); zona.scrollTop -= letra * 2; },
      // Un pedal para pasar páginas manda estas teclas.
      PageDown: () => { aMano(); zona.scrollBy({ top: pagina, behavior: "smooth" }); },
      PageUp: () => { aMano(); zona.scrollBy({ top: -pagina, behavior: "smooth" }); },
      Home: () => { aMano(); zona.scrollTop = 0; },
      End: () => { aMano(); zona.scrollTop = zona.scrollHeight; },
    }[e.key.length === 1 ? e.key.toLowerCase() : e.key];
    if (!accion) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    accion();
  }
  document.addEventListener("keydown", teclas, true);

  let reloj = 0;
  function mostrarControles() {
    caja.classList.remove("quieto");
    clearTimeout(reloj);
    reloj = setTimeout(() => caja.classList.add("quieto"), ESCONDER);
  }
  caja.addEventListener("pointermove", mostrarControles);
  caja.addEventListener("focusin", mostrarControles);
  const alTamano = () => { ajustarVelocidad(); centrar(zona.querySelector(".cn-linea.actual"), false); };
  window.addEventListener("resize", alTamano);

  function cerrar() {
    abierto = null;
    deslizador.parar();
    clearTimeout(reloj);
    escuchas.forEach(([de, evento, f]) => de.removeEventListener(evento, f));
    document.removeEventListener("keydown", teclas, true);
    window.removeEventListener("resize", alTamano);
    window.removeEventListener("hashchange", cerrar);
    caja.remove();
    pantallaCompleta(false);
    if (volverA?.isConnected) volverA.focus();
  }
  window.addEventListener("hashchange", cerrar);
  abierto = cerrar;

  pintarDeslizar();
  pintarTocar();
  pintarAcorde();
  ponerLetra(letra);
  seguir();
  if (sonaba && !conTiempos()) { deslizaSolo = true; deslizador.partir(); }
  mostrarControles();
  zona.focus({ preventScroll: true });
}
