// metronomo.js: Ensayo › Metrónomo en el teléfono. Suena en el propio teléfono, con el
// mismo motor de la app (js/ensayo/metronomo.js).
//
// iOS solo deja sonar un <audio> si se le dio play dentro de un toque, y el metrónomo
// estrena uno cada vez que cambia el tempo. Por eso se tienen unos pocos <audio> que se
// «desbloquean» en el primer toque de Iniciar y se van turnando.
import { iconos } from "../js/iconos.js";
import { COMPASES, SONIDOS, MIN_BPM, MAX_BPM, Metronomo, Tap, limitar, nombreTempo, siguienteNivel } from "../js/ensayo/metronomo.js";
import { SUBDIVISIONES, NIVELES, notas, leerAjustes, nivelesDe } from "../js/ensayo/metronomo-ajustes.js";
import { wav } from "../js/ensayo/cuerda.js";
import { avisar } from "./comun.js";

const elementos = [];
function desbloquear() {
  if (elementos.length) return;
  const silencio = URL.createObjectURL(new Blob([wav(new Float32Array(800), 8000)], { type: "audio/wav" }));
  for (let i = 0; i < 4; i++) {
    const audio = new Audio(silencio);
    audio.play().catch(() => {});
    audio.pause();
    elementos.push(audio);
  }
}

const html = () => `
  <div class="metronomo">
    <div class="carril chips" id="mt-compases">${COMPASES.map((c) => `<button class="chip-boton" data-compas="${c.id}">${c.id}</button>`).join("")}</div>
    <div class="mt-tempo">
      <button class="redondo" id="mt-menos" aria-label="Bajar el tempo">−</button>
      <div><input class="mt-bpm" id="mt-bpm" type="text" inputmode="numeric" maxlength="3" aria-label="Tempo" autocomplete="off"><p id="mt-nombre"></p></div>
      <button class="redondo" id="mt-mas" aria-label="Subir el tempo">+</button>
    </div>
    <input type="range" id="mt-deslizador" min="${MIN_BPM}" max="${MAX_BPM}" step="1" aria-label="Tempo">
    <div class="mt-pulsos" id="mt-pulsos"></div>
    <div class="mt-botones"><button class="primario" id="mt-iniciar"></button><button id="mt-tap">Tap</button></div>
    <div class="segmentos" role="group" aria-label="Subdivisión">${SUBDIVISIONES.map((n, i) => `<button data-sub="${i + 1}" aria-label="${n}">${notas(i + 1)}</button>`).join("")}</div>
    <div class="segmentos" role="group" aria-label="Sonido">${SONIDOS.map((s) => `<button data-sonido="${s.id}">${s.nombre}</button>`).join("")}</div>
  </div>`;

// Arma la pantalla en «caja» y devuelve cómo apagarla.
export function activarMetronomo(caja) {
  caja.innerHTML = html();
  const $ = (id) => caja.querySelector(`#${id}`);
  const a = leerAjustes();
  const tap = new Tap();
  const metronomo = new Metronomo({
    duracion: 600,
    pedirElemento: () => elementos.pop(),
    devolverElemento: (audio) => elementos.push(audio),
  });
  // El volumen es el de los botones del teléfono: iOS no deja cambiarlo desde la página.
  const paraSonar = () => ({ bpm: a.bpm, niveles: nivelesDe(a), sub: a.sub, sonido: a.sonido, volumen: 1 });
  const cambio = () => { localStorage.setItem("metronomo", JSON.stringify(a)); metronomo.cambiar(paraSonar()); };

  function dibujarTempo() {
    $("mt-bpm").value = a.bpm;
    const d = $("mt-deslizador");
    d.value = a.bpm;
    d.style.setProperty("--relleno", `${((a.bpm - MIN_BPM) / (MAX_BPM - MIN_BPM)) * 100}%`);
    $("mt-nombre").textContent = `BPM · ${nombreTempo(a.bpm)}`;
  }
  function dibujarPulsos() {
    $("mt-pulsos").innerHTML = nivelesDe(a).map((n, i) => `<button class="mt-pulso" data-pulso="${i}" data-nivel="${n}" aria-label="Pulso ${i + 1}, ${NIVELES[n]}"><span></span></button>`).join("");
  }
  function dibujarOpciones() {
    for (const campo of ["compas", "sub", "sonido"]) {
      caja.querySelectorAll(`[data-${campo}]`).forEach((b) => b.setAttribute("aria-pressed", String(b.dataset[campo] === String(a[campo]))));
    }
  }
  function dibujarBoton() {
    $("mt-iniciar").innerHTML = metronomo.activo ? `${iconos.pausa}<span>Detener</span>` : `${iconos.reproducir}<span>Iniciar</span>`;
  }

  function ponerTempo(bpm) {
    a.bpm = limitar(bpm);
    dibujarTempo();
    cambio();
  }
  $("mt-menos").onclick = () => ponerTempo(a.bpm - 1);
  $("mt-mas").onclick = () => ponerTempo(a.bpm + 1);
  $("mt-deslizador").oninput = (e) => ponerTempo(Number(e.target.value));
  const campo = $("mt-bpm");
  campo.onfocus = () => campo.select();
  campo.onchange = () => ponerTempo(parseInt(campo.value, 10) || a.bpm);
  campo.onkeydown = (e) => { if (e.key === "Enter") campo.blur(); };
  // Cuenta el momento de tocar, no el de soltar.
  $("mt-tap").onpointerdown = (e) => { const bpm = tap.golpe(e.timeStamp); if (bpm) ponerTempo(bpm); };
  caja.querySelectorAll("[data-compas]").forEach((b) => { b.onclick = () => { a.compas = b.dataset.compas; dibujarOpciones(); dibujarPulsos(); cambio(); }; });
  caja.querySelectorAll("[data-sub]").forEach((b) => { b.onclick = () => { a.sub = Number(b.dataset.sub); dibujarOpciones(); cambio(); }; });
  caja.querySelectorAll("[data-sonido]").forEach((b) => { b.onclick = () => { a.sonido = b.dataset.sonido; dibujarOpciones(); cambio(); }; });
  $("mt-pulsos").onclick = (e) => {
    const i = Number(e.target.closest("[data-pulso]")?.dataset.pulso ?? -1);
    if (i < 0) return;
    a.acentos[a.compas] = nivelesDe(a).map((n, k) => (k === i ? siguienteNivel(n) : n));
    dibujarPulsos();
    cambio();
  };

  // La luz sale del reloj del propio audio.
  let cuadro = 0;
  function encender(i) {
    caja.querySelectorAll("[data-pulso]").forEach((b, k) => b.classList.toggle("ahora", k === i));
  }
  function seguir() {
    if (!metronomo.activo) return;
    const p = metronomo.posicion;
    encender(p === null ? -1 : Math.floor(p + 1e-6));
    cuadro = requestAnimationFrame(seguir);
  }
  function detener() {
    metronomo.detener();
    cancelAnimationFrame(cuadro);
    encender(-1);
    dibujarBoton();
  }
  $("mt-iniciar").onclick = () => {
    if (metronomo.activo) return detener();
    desbloquear();
    metronomo.iniciar(paraSonar()).catch((e) => { detener(); avisar(`No suena el metrónomo: ${e.message}`); });
    dibujarBoton();
    seguir();
  };

  dibujarTempo();
  dibujarPulsos();
  dibujarOpciones();
  dibujarBoton();
  caja.querySelector('[data-compas][aria-pressed="true"]')?.scrollIntoView({ inline: "center", block: "nearest" });
  return () => { metronomo.detener(); cancelAnimationFrame(cuadro); caja.innerHTML = ""; };
}
