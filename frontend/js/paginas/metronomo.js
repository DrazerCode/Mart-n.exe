// Ensayo › Metrónomo (v0.9, etapa 2): la pantalla. El sonido y las cuentas están en
// ensayo/metronomo.js. Suena solo mientras se ve; puede ir junto con la música.
// Teclas (teclado/atajos.js): P inicia o detiene, T marca el tempo, + y − lo cambian.
// Se recuerda en localStorage «metronomo»: tempo, compás, acentos de cada compás,
// subdivisión, sonido y volumen.
import { iconos } from "../iconos.js";
import { avisar, menuContextual } from "../aviso.js";
import {
  COMPASES, SONIDOS, MIN_BPM, MAX_BPM, Metronomo, Tap, limitar, nombreTempo, siguienteNivel,
} from "../ensayo/metronomo.js";
import { reproductor } from "../motor-audio/reproductor.js";

const A_LA_VISTA = 6; // compases como botón; el resto va en «Más…»
const NIVELES = ["en silencio", "normal", "con acento"];

// Subdivisión: 1 a 4 notas unidas por su barra.
const SUBDIVISIONES = ["Sin subdivisión", "En dos", "En tres", "En cuatro"];
function notas(n) {
  const x = (i) => 9 + i * 11;
  const fin = x(n - 1);
  return `<svg aria-hidden="true" viewBox="0 0 ${fin + 7} 26" height="24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round">
    ${Array.from({ length: n }, (_, i) => `<ellipse cx="${x(i) - 3.5}" cy="21" rx="3.6" ry="2.8" fill="currentColor" stroke="none"/><path d="M${x(i)} 21V8"/>`).join("")}
    ${n > 1 ? `<path d="M${x(0)} 8H${fin}" stroke-width="3"/>` : ""}${n === 4 ? `<path d="M${x(0)} 12.5H${fin}" stroke-width="2.4"/>` : ""}
    ${n === 3 ? `<text x="${x(1)}" y="5.5" text-anchor="middle" font-size="7.5" font-weight="700" fill="currentColor" stroke="none">3</text>` : ""}</svg>`;
}

function leerAjustes() {
  let g = {};
  try { g = JSON.parse(localStorage.getItem("metronomo")) || {}; } catch { /* dañado: de fábrica */ }
  return {
    bpm: limitar(g.bpm ?? 96),
    compas: COMPASES.some((c) => c.id === g.compas) ? g.compas : "4/4",
    acentos: g.acentos || {},
    sub: [1, 2, 3, 4].includes(g.sub) ? g.sub : 1,
    sonido: SONIDOS.some((s) => s.id === g.sonido) ? g.sonido : "madera",
    volumen: g.volumen >= 0 && g.volumen <= 1 ? g.volumen : 0.8,
  };
}

const html = () => `
  <div class="metronomo">
    <div class="af-cabecera">
      <div class="af-afinaciones" id="mt-compases"></div>
      <div class="opciones mt-sub" role="group" aria-label="Subdivisión">
        ${SUBDIVISIONES.map((n, i) => `<button data-sub="${i + 1}" title="${n}" aria-label="${n}">${notas(i + 1)}</button>`).join("")}
      </div>
    </div>
    <section class="panel mt-panel">
      <div class="mt-tempo">
        <button class="boton-redondo" id="mt-menos" aria-label="Bajar el tempo">−</button>
        <div>
          <input class="mt-bpm" id="mt-bpm" type="text" inputmode="numeric" maxlength="3" aria-label="Tempo" autocomplete="off">
          <p id="mt-nombre"></p>
        </div>
        <button class="boton-redondo" id="mt-mas" aria-label="Subir el tempo">+</button>
      </div>
      <input type="range" class="deslizador" id="mt-deslizador" min="${MIN_BPM}" max="${MAX_BPM}" step="1" aria-label="Tempo">
      <div class="mt-pulsos" id="mt-pulsos"></div>
    </section>
    <div class="af-pie">
      <button class="boton-herramienta mt-iniciar" id="mt-iniciar"></button>
      <button class="boton-herramienta" id="mt-tap">Tap</button>
      <div class="opciones" role="group" aria-label="Sonido">
        ${SONIDOS.map((s) => `<button data-sonido="${s.id}">${s.nombre}</button>`).join("")}
      </div>
      <label class="mt-volumen">${iconos.volumen}<input type="range" class="deslizador" id="mt-volumen" min="0" max="100" step="1" aria-label="Volumen del metrónomo"></label>
    </div>
  </div>`;

export function activarMetronomo(caja) {
  caja.innerHTML = html();
  const $ = (id) => caja.querySelector(`#${id}`);
  const a = leerAjustes();
  const tap = new Tap();
  const motor = reproductor.motor;
  // Suena en la salida y con el volumen de la música, igual que la nota del Afinador.
  const metronomo = new Metronomo({
    dispositivo: () => motor.salida || "",
    volumen: () => motor.nivel ** 2,
    porMotor: () => (motor.remoto ? (crear) => motor.tocarSonido(crear) : null),
    // El parlante de red guarda un par de segundos: si no hay música, que los bote.
    alParar: () => { if (!motor.sonando) motor.remoto?.vaciar(); },
  });

  const compas = () => COMPASES.find((c) => c.id === a.compas);
  const niveles = () => {
    const propios = a.acentos[a.compas];
    return propios?.length === compas().niveles.length ? propios : compas().niveles;
  };
  const paraSonar = () => ({ bpm: a.bpm, niveles: niveles(), sub: a.sub, sonido: a.sonido, volumen: a.volumen });
  const guardar = () => localStorage.setItem("metronomo", JSON.stringify(a));
  const cambio = () => { guardar(); metronomo.cambiar(paraSonar()); };

  // ---------- Dibujar ----------
  const rellenar = (d) => d.style.setProperty("--relleno", `${((d.value - d.min) / (d.max - d.min)) * 100}%`);

  function dibujarTempo() {
    $("mt-bpm").value = a.bpm;
    $("mt-deslizador").value = a.bpm;
    rellenar($("mt-deslizador"));
    $("mt-nombre").textContent = `BPM · ${nombreTempo(a.bpm)}`;
  }

  function dibujarCompases() {
    const vista = COMPASES.filter((c, i) => i < A_LA_VISTA || c.id === a.compas);
    $("mt-compases").innerHTML = `<span class="apagado">Compás</span>${vista.map((c) => `
      <span class="chip-preset${c.id === a.compas ? " elegido" : ""}"><button data-compas="${c.id}" aria-pressed="${c.id === a.compas}">${c.id}</button></span>`).join("")}
      <span class="chip-preset"><button id="mt-otros">Más…</button></span>`;
    caja.querySelectorAll("[data-compas]").forEach((b) => { b.onclick = () => elegirCompas(b.dataset.compas); });
    $("mt-otros").onclick = (e) => {
      e.stopPropagation();
      const r = e.currentTarget.getBoundingClientRect();
      menuContextual({ clientX: r.left, clientY: r.bottom + 6 }, COMPASES.filter((c) => !vista.includes(c)).map((c) => ({ texto: c.id, accion: () => elegirCompas(c.id) })));
    };
  }

  function dibujarPulsos() {
    $("mt-pulsos").innerHTML = niveles().map((_, i) => `<button class="mt-pulso" data-pulso="${i}"><span></span></button>`).join("");
    caja.querySelectorAll("[data-pulso]").forEach((b) => {
      const i = Number(b.dataset.pulso);
      const pintar = () => { b.dataset.nivel = niveles()[i]; b.setAttribute("aria-label", `Pulso ${i + 1}, ${NIVELES[niveles()[i]]}`); };
      b.onclick = () => {
        a.acentos[a.compas] = niveles().map((n, k) => (k === i ? siguienteNivel(n) : n));
        pintar();
        cambio();
      };
      pintar();
    });
  }

  function dibujarOpciones() {
    caja.querySelectorAll("[data-sub]").forEach((b) => b.setAttribute("aria-pressed", String(Number(b.dataset.sub) === a.sub)));
    caja.querySelectorAll("[data-sonido]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.sonido === a.sonido)));
  }

  function dibujarBoton() {
    $("mt-iniciar").innerHTML = metronomo.activo ? `${iconos.pausa}<span>Detener</span>` : `${iconos.reproducir}<span>Iniciar</span>`;
  }

  // ---------- Cambiar ----------
  function ponerTempo(bpm) {
    a.bpm = limitar(bpm);
    dibujarTempo();
    cambio();
  }
  function elegirCompas(id) {
    a.compas = id;
    dibujarCompases();
    dibujarPulsos();
    cambio();
  }

  $("mt-menos").onclick = () => ponerTempo(a.bpm - 1);
  $("mt-mas").onclick = () => ponerTempo(a.bpm + 1);
  $("mt-deslizador").oninput = (e) => ponerTempo(Number(e.target.value));
  const campo = $("mt-bpm");
  campo.onfocus = () => campo.select();
  campo.onchange = () => ponerTempo(parseInt(campo.value, 10) || a.bpm);
  campo.onkeydown = (e) => {
    if (e.key !== "Enter" && e.key !== "Escape") return;
    e.preventDefault();
    if (e.key === "Escape") campo.value = a.bpm;
    campo.blur();
    $("mt-iniciar").focus();
  };
  // Con el mouse cuenta el momento de apretar, no el de soltar.
  const marcar = (ms) => { const bpm = tap.golpe(ms); if (bpm) ponerTempo(bpm); };
  $("mt-tap").onpointerdown = (e) => marcar(e.timeStamp);
  $("mt-tap").onclick = (e) => { if (!e.detail) marcar(e.timeStamp); }; // teclado
  caja.querySelectorAll("[data-sub]").forEach((b) => { b.onclick = () => { a.sub = Number(b.dataset.sub); dibujarOpciones(); cambio(); }; });
  caja.querySelectorAll("[data-sonido]").forEach((b) => { b.onclick = () => { a.sonido = b.dataset.sonido; dibujarOpciones(); cambio(); }; });
  $("mt-volumen").value = Math.round(a.volumen * 100);
  rellenar($("mt-volumen"));
  $("mt-volumen").oninput = (e) => { a.volumen = Number(e.target.value) / 100; rellenar(e.target); guardar(); };

  // ---------- Iniciar, detener y seguir el pulso ----------
  let cuadro = 0;
  let encendido = null;
  function encender(i) {
    if (i === encendido) return;
    encendido = i;
    caja.querySelectorAll("[data-pulso]").forEach((b, k) => b.classList.toggle("ahora", k === i));
  }
  // La luz sale del reloj del propio audio: no se puede separar de lo que suena.
  function seguir() {
    if (!metronomo.activo) return;
    metronomo.ponerVolumen(a.volumen); // el de la música puede haber cambiado
    const p = metronomo.posicion;
    encender(p === null ? null : Math.floor(p + 1e-6));
    cuadro = requestAnimationFrame(seguir);
  }
  function detener() {
    metronomo.detener();
    cancelAnimationFrame(cuadro);
    encender(null);
    dibujarBoton();
  }
  $("mt-iniciar").onclick = () => {
    if (metronomo.activo) return detener();
    metronomo.iniciar(paraSonar()).catch((e) => { detener(); avisar(`No suena el metrónomo: ${e.message}`); });
    dibujarBoton();
    cancelAnimationFrame(cuadro);
    seguir();
  };

  dibujarTempo();
  dibujarCompases();
  dibujarPulsos();
  dibujarOpciones();
  dibujarBoton();

  return () => { metronomo.detener(); cancelAnimationFrame(cuadro); caja.innerHTML = ""; };
}
