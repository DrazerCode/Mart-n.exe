// afinador.js: Ensayo › Afinador en el teléfono. Dos modos, como en el PC:
//   - Manual: cada cuerda hace sonar su nota (para afinar de oído).
//   - Automático: escucha por el micrófono y mueve la aguja. Safari solo entrega el
//     micrófono en páginas https y el Remoto va por http: ahí queda solo el manual, con un
//     botón que abre la página propia del afinador (web/afinador/, en GitHub Pages).
// Las notas, la detección, el sonido y el dibujo de la aguja son los de js/ensayo/.
import { iconos } from "../js/iconos.js";
import {
  INSTRUMENTOS, afinacionesDe, leerPlantillas, resumen, nombreNota, nombreCompleto, octava,
  rango, cuerdaMasCercana, centsHasta, indicacion, TOLERANCIA, frecuencia,
} from "../js/ensayo/afinaciones.js";
import { Escucha } from "../js/ensayo/microfono.js";
import { Suavizador } from "../js/ensayo/deteccion.js";
import { tocarNota } from "../js/ensayo/cuerda.js";
import { svgMedidor, giro } from "../js/ensayo/medidor.js";
import { texto, avisar, abrirHoja } from "./comun.js";

const hayMicrofono = () => !!navigator.mediaDevices?.getUserMedia;
const PAGINA = "https://drazercode.github.io/Mart-n.exe/afinador/";
const conComa = (hz) => `${hz.toFixed(1).replace(".", ",")} Hz`;

const html = () => `
  <div class="afinador">
    <div class="segmentos" role="group" aria-label="Instrumento">${INSTRUMENTOS.map((i) => `<button data-instrumento="${i.id}">${i.nombre}</button>`).join("")}</div>
    <button class="chip-boton af-elegir" id="af-elegir"></button>
    <section class="af-medidor reposo">${svgMedidor()}
      <p class="af-lectura"><span class="mono" id="af-hz"></span><strong class="mono" id="af-cents"></strong><span id="af-indicacion"></span></p>
    </section>
    <div class="af-cuerdas" id="af-cuerdas"></div>
    <div class="af-la"><button class="redondo" id="af-la-menos" aria-label="Bajar La">−</button><span class="mono" id="af-la"></span><button class="redondo" id="af-la-mas" aria-label="Subir La">+</button></div>
    <div class="segmentos" id="af-modo" role="group" aria-label="Modo"><button data-modo="auto">Automático</button><button data-modo="manual">Manual</button></div>
    <button class="chip-boton" id="af-escuchar">${iconos.microfono}<span></span></button>
    <a class="chip-boton" id="af-pagina" target="_blank" rel="noreferrer" hidden>${iconos.microfono}<span>Con micrófono</span></a>
  </div>`;

// musica: { sonando(), pausar() }, para no escuchar una canción por el micrófono.
// abrirSolo: abre el micrófono al entrar; si no, espera el toque en «Escuchar».
export function activarAfinador(caja, musica, { abrirSolo = true } = {}) {
  caja.innerHTML = html();
  const $ = (id) => caja.querySelector(`#${id}`);
  const guardar = (k, v) => localStorage.setItem(`afinador.${k}`, String(v));
  const guardado = (k) => localStorage.getItem(`afinador.${k}`);
  const plantillas = leerPlantillas(guardado("plantillas")); // las del PC (llegan con el estado)

  let instrumento = INSTRUMENTOS.some((i) => i.id === guardado("instrumento")) ? guardado("instrumento") : "guitarra";
  let la = Math.min(466, Math.max(415, Number(guardado("la")) || 440));
  let manual = !hayMicrofono() || guardado("modo") === "manual";
  let afinacion = null;
  let afinadas = new Set();
  let enTono = { cuerda: null, desde: 0 };
  let ultimaLectura = 0;
  let relojNota = null;
  let relojVolver = null;
  let apagado = false;
  const suavizador = new Suavizador(5);

  // ---------- Afinación ----------
  function elegirAfinacion(id) {
    const lista = afinacionesDe(instrumento, plantillas);
    afinacion = lista.find((a) => a.id === id) || lista[0];
    guardar(`afinacion.${instrumento}`, afinacion.id);
    afinadas = new Set();
    escucha.ponerRango(rango(afinacion.cuerdas, la));
    $("af-elegir").innerHTML = `<b>${texto(afinacion.nombre)}</b><span class="mono">${texto(resumen(afinacion))}</span>${iconos.abajo}`;
    const n = afinacion.cuerdas.length;
    $("af-cuerdas").style.setProperty("--n", n > 8 ? Math.ceil(n / 2) : n);
    $("af-cuerdas").innerHTML = afinacion.cuerdas.map((midi, i) => `<button class="af-cuerda" data-cuerda="${i}"><strong class="mono">${nombreCompleto(midi, afinacion.bemoles)}</strong><span>${n - i}ª</span></button>`).join("");
    reposo();
  }
  $("af-elegir").onclick = () => abrirHoja("Afinación", afinacionesDe(instrumento, plantillas).map((a) => ({
    texto: a.nombre, detalle: resumen(a), marcada: a.id === afinacion.id, hacer: () => elegirAfinacion(a.id),
  })));
  function elegirInstrumento(id) {
    instrumento = id;
    guardar("instrumento", id);
    caja.querySelectorAll("[data-instrumento]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.instrumento === id)));
    elegirAfinacion(guardado(`afinacion.${id}`));
  }
  caja.querySelectorAll("[data-instrumento]").forEach((b) => { b.onclick = () => elegirInstrumento(b.dataset.instrumento); });

  // ---------- Medidor ----------
  const medidor = caja.querySelector(".af-medidor");
  function mostrarNota(midi, hz) {
    $("af-nota").textContent = nombreNota(midi, afinacion.bemoles);
    $("af-octava").textContent = octava(midi);
    $("af-hz").textContent = conComa(hz);
  }
  function marcarCuerda(actual) {
    caja.querySelectorAll("[data-cuerda]").forEach((b, i) => {
      b.classList.toggle("actual", i === actual);
      b.classList.toggle("afinada", afinadas.has(i));
    });
  }
  function reposo() {
    suavizador.vaciar();
    medidor.className = "af-medidor reposo";
    $("af-aguja").style.transform = giro(0);
    for (const id of ["af-nota", "af-octava", "af-cents", "af-indicacion"]) $(id).textContent = "";
    $("af-hz").textContent = "— Hz";
    marcarCuerda(null);
  }

  function alLeer(lectura) {
    const ahora = performance.now();
    if (!lectura) {
      if (ultimaLectura && ahora - ultimaLectura > 1200) { ultimaLectura = 0; reposo(); }
      return;
    }
    ultimaLectura = ahora;
    const hz = suavizador.agregar(lectura.hz);
    const cuerda = cuerdaMasCercana(hz, afinacion.cuerdas, la).indice;
    const cents = centsHasta(hz, afinacion.cuerdas[cuerda], la);
    const ok = Math.abs(cents) <= TOLERANCIA;
    // Afinada = se mantiene en tono 0,6 s; si después se desafina bastante, se desmarca.
    if (!ok) {
      enTono = { cuerda: null, desde: 0 };
      if (Math.abs(cents) > 12) afinadas.delete(cuerda);
    } else if (enTono.cuerda !== cuerda) enTono = { cuerda, desde: ahora };
    else if (ahora - enTono.desde > 600) afinadas.add(cuerda);

    medidor.className = `af-medidor${ok ? " ok" : ""}`;
    $("af-aguja").style.transform = giro(cents);
    mostrarNota(afinacion.cuerdas[cuerda], hz);
    $("af-cents").textContent = `${cents > 0 ? "+" : cents < 0 ? "−" : ""}${Math.abs(Math.round(cents))} cents`;
    $("af-indicacion").textContent = indicacion(cents);
    marcarCuerda(cuerda);
  }

  // ---------- Micrófono (modo automático) ----------
  const escucha = new Escucha(alLeer);
  function pintarEscuchar() {
    $("af-escuchar").hidden = manual;
    $("af-escuchar").setAttribute("aria-pressed", String(escucha.activo));
    $("af-escuchar").querySelector("span").textContent = escucha.activo ? "Escuchando" : "Escuchar";
  }
  async function abrirMicrofono() {
    if (manual || apagado) return;
    try {
      await escucha.abrir();
      if (apagado || manual) escucha.cerrar();
      else escucha.ponerRango(rango(afinacion.cuerdas, la));
    } catch {
      $("af-indicacion").textContent = "No se pudo abrir el micrófono";
    }
    pintarEscuchar();
  }
  $("af-escuchar").onclick = () => {
    clearTimeout(relojVolver);
    if (escucha.activo) { escucha.cerrar(); reposo(); pintarEscuchar(); return; }
    if (musica.sonando()) musica.pausar();
    abrirMicrofono();
  };

  // ---------- Tocar la nota de una cuerda ----------
  const SEGUNDOS = 2.5;
  $("af-cuerdas").onclick = (e) => {
    const b = e.target.closest("[data-cuerda]");
    if (!b) return;
    const midi = afinacion.cuerdas[Number(b.dataset.cuerda)];
    // Micrófono y sonido no van juntos (igual que en el PC): se cierra, suena y se vuelve a abrir.
    const volver = escucha.activo || relojVolver;
    escucha.cerrar();
    clearTimeout(relojVolver);
    relojVolver = null;
    tocarNota(midi, { la, segundos: SEGUNDOS }).catch((x) => avisar(`No se pudo tocar la nota: ${x.message}`));
    reposo();
    mostrarNota(midi, frecuencia(midi, la));
    caja.querySelectorAll(".af-cuerda.sonando").forEach((x) => x.classList.remove("sonando"));
    b.classList.add("sonando");
    clearTimeout(relojNota);
    relojNota = setTimeout(() => b.classList.remove("sonando"), SEGUNDOS * 1000);
    if (volver) relojVolver = setTimeout(() => { relojVolver = null; abrirMicrofono(); }, SEGUNDOS * 1000 + 300);
  };

  // ---------- La de referencia y modo ----------
  function ponerLa(v) {
    la = Math.min(466, Math.max(415, v));
    guardar("la", la);
    $("af-la").textContent = `La ${la} Hz`;
    if (afinacion) escucha.ponerRango(rango(afinacion.cuerdas, la));
  }
  $("af-la-menos").onclick = () => ponerLa(la - 1);
  $("af-la-mas").onclick = () => ponerLa(la + 1);

  function ponerModo(esManual) {
    manual = esManual;
    clearTimeout(relojVolver);
    relojVolver = null;
    escucha.cerrar();
    reposo();
    caja.querySelectorAll("[data-modo]").forEach((b) => b.setAttribute("aria-pressed", String((b.dataset.modo === "manual") === manual)));
    pintarEscuchar();
    if (!manual && abrirSolo && !musica.sonando()) abrirMicrofono();
    abrirSolo = true;
  }
  $("af-modo").hidden = !hayMicrofono();
  // Las plantillas viajan después del «#», que el navegador no manda a ningún servidor.
  $("af-pagina").hidden = hayMicrofono();
  $("af-pagina").href = PAGINA + (plantillas.length ? `#plantillas=${encodeURIComponent(JSON.stringify(plantillas))}` : "");
  $("af-pagina").onclick = () => { if (musica.sonando()) musica.pausar(); };
  caja.querySelectorAll("[data-modo]").forEach((b) => { b.onclick = () => { guardar("modo", b.dataset.modo); ponerModo(b.dataset.modo === "manual"); }; });

  ponerLa(la);
  elegirInstrumento(instrumento);
  ponerModo(manual);

  return () => {
    apagado = true;
    clearTimeout(relojNota);
    clearTimeout(relojVolver);
    escucha.cerrar();
    caja.innerHTML = "";
  };
}
