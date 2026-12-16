// app.js: interfaz de la prueba. Llama a Go con Call.ByName("main.Biblioteca.<Método>").
import { Call } from "/wails/runtime.js";

const $ = (id) => document.getElementById(id);
const go = (metodo, ...args) => Call.ByName(`main.Biblioteca.${metodo}`, ...args);

let discos = [];
let actual = 0;          // disco al centro del Cover Flow
const VISIBLES = 12;     // portadas dibujadas a cada lado (el resto no existe en pantalla)
const nodos = new Map(); // id de disco → elemento en pantalla

// ---------- Escanear ----------
$("elegir").onclick = async () => {
  const carpeta = await go("ElegirCarpeta");
  if (!carpeta) return;
  $("estado").textContent = "Leyendo " + carpeta + "…";
  try {
    const r = await go("Escanear", carpeta);
    discos = r.discos;
    $("estado").textContent =
      `${r.canciones.toLocaleString("es-CL")} canciones · ${discos.length} discos · leídas en ${r.segundos < 1 ? Math.round(r.segundos * 1000) + " ms" : r.segundos.toFixed(1) + " s"}`;
    nodos.forEach((n) => n.remove()); nodos.clear();
    actual = 0; dibujar(); $("escenario").focus();
  } catch (e) {
    $("estado").textContent = "Error: " + e;
  }
};

// ---------- Cover Flow ----------
function crearPortada(d) {
  const el = document.createElement("div");
  el.className = "portada";
  if (d.portada) {
    const img = document.createElement("img");
    img.src = `/medios/portada/${d.id}`; img.loading = "lazy"; img.draggable = false;
    el.appendChild(img);
  } else {
    el.innerHTML = `<div class="sin-portada"></div>`;
    el.firstChild.textContent = d.titulo;
  }
  el.onclick = () => { if (d.id === actual) reproducirDisco(d, 0); else irA(d.id); };
  $("carrusel").appendChild(el);
  return el;
}

function transformar(k) {
  // k = distancia al centro (negativo izquierda, positivo derecha)
  if (k === 0) return "translateX(0) translateZ(120px) rotateY(0deg)";
  const lado = Math.sign(k);
  const x = lado * (160 + (Math.abs(k) - 1) * 44);
  return `translateX(${x}px) translateZ(-60px) rotateY(${-lado * 72}deg)`;
}

function dibujar() {
  const desde = Math.max(0, actual - VISIBLES), hasta = Math.min(discos.length - 1, actual + VISIBLES);
  for (const [id, el] of nodos) if (id < desde || id > hasta) { el.remove(); nodos.delete(id); }
  for (let i = desde; i <= hasta; i++) {
    let el = nodos.get(i);
    if (!el) { el = crearPortada(discos[i]); nodos.set(i, el); }
    const k = i - actual;
    el.style.transform = transformar(k);
    el.style.zIndex = String(1000 - Math.abs(k));
  }
  const d = discos[actual];
  $("rotulo-titulo").textContent = d ? d.titulo : "";
  $("rotulo-artista").textContent = d ? `${d.artista}${d.anio ? " · " + d.anio : ""}` : "";
  mostrarCanciones(d);
}

function irA(i) {
  i = Math.max(0, Math.min(discos.length - 1, i));
  if (i === actual) return;
  actual = i; dibujar(); medirFps();
}

$("escenario").addEventListener("wheel", (e) => { e.preventDefault(); irA(actual + Math.sign(e.deltaY || e.deltaX)); }, { passive: false });
$("escenario").addEventListener("keydown", (e) => {
  if (e.key === "ArrowRight") irA(actual + 1);
  if (e.key === "ArrowLeft") irA(actual - 1);
  if (e.key === "Enter" && discos[actual]) reproducirDisco(discos[actual], 0);
});

// ---------- Medidor de fluidez (fps) ----------
let midiendo = false, cuadros = 0, inicioMedicion = 0, finMedicion = 0;
function medirFps() {
  finMedicion = performance.now() + 600; // mide hasta 0,6 s después del último movimiento
  if (midiendo) return;
  midiendo = true; cuadros = 0; inicioMedicion = performance.now();
  const paso = (t) => {
    cuadros++;
    if (t < finMedicion) return requestAnimationFrame(paso);
    midiendo = false;
    $("fps").textContent = Math.round((cuadros * 1000) / (t - inicioMedicion)) + " fps";
  };
  requestAnimationFrame(paso);
}

// ---------- Lista de canciones ----------
function mostrarCanciones(d) {
  const tb = $("lista"); tb.innerHTML = "";
  if (!d) return;
  d.canciones.forEach((c, i) => {
    const tr = document.createElement("tr");
    tr.dataset.id = c.id;
    tr.innerHTML = `<td></td><td></td>`;
    tr.children[0].textContent = c.pista || i + 1;
    tr.children[1].textContent = c.titulo;
    tr.onclick = () => reproducirDisco(d, i);
    tb.appendChild(tr);
  });
  marcarSonando();
}

// ---------- Reproductor: dos <audio> que se turnan para precargar la siguiente ----------
const reproductores = [new Audio(), new Audio()];
reproductores.forEach((a) => (a.preload = "auto"));
let activo = 0, cola = [], pos = -1, discoSonando = null;
const audio = () => reproductores[activo];
const otro = () => reproductores[1 - activo];

function reproducirDisco(d, i) {
  discoSonando = d; cola = d.canciones; pos = i;
  audio().src = `/medios/audio/${cola[pos].id}`;
  audio().play(); precargar(); actualizarSonando();
}

function precargar() {
  const sig = cola[pos + 1];
  otro().src = sig ? `/medios/audio/${sig.id}` : "";
}

function saltar(delta) {
  const nueva = pos + delta;
  if (nueva < 0 || nueva >= cola.length) return;
  audio().pause();
  if (delta === 1 && otro().src) { activo = 1 - activo; } else { audio().src = `/medios/audio/${cola[nueva].id}`; }
  pos = nueva; audio().currentTime = 0; audio().play(); precargar(); actualizarSonando();
}

reproductores.forEach((a) => {
  a.addEventListener("ended", () => { if (a === audio()) saltar(1); });
  a.addEventListener("timeupdate", () => {
    if (a !== audio() || !a.duration) return;
    $("progreso").value = Math.round((a.currentTime / a.duration) * 1000);
    $("tiempo").textContent = mmss(a.currentTime); $("duracion").textContent = mmss(a.duration);
  });
  a.addEventListener("play", () => { if (a === audio()) $("reproducir").textContent = "⏸"; });
  a.addEventListener("pause", () => { if (a === audio()) $("reproducir").textContent = "▶"; });
});

$("reproducir").onclick = () => { if (!audio().src) return; audio().paused ? audio().play() : audio().pause(); };
$("siguiente").onclick = () => saltar(1);
$("anterior").onclick = () => (audio().currentTime > 3 ? (audio().currentTime = 0) : saltar(-1));
$("progreso").oninput = (e) => { if (audio().duration) audio().currentTime = (e.target.value / 1000) * audio().duration; };
$("volumen").oninput = (e) => reproductores.forEach((a) => (a.volume = e.target.value / 100));
reproductores.forEach((a) => (a.volume = 0.8));

function actualizarSonando() {
  const c = cola[pos];
  $("sonando-titulo").textContent = c ? c.titulo : "—";
  $("sonando-artista").textContent = discoSonando ? discoSonando.artista : "";
  $("mini-portada").src = discoSonando && discoSonando.portada ? `/medios/portada/${discoSonando.id}` : "";
  marcarSonando();
}
function marcarSonando() {
  const id = cola[pos] ? String(cola[pos].id) : "";
  document.querySelectorAll("#lista tr").forEach((tr) => tr.classList.toggle("sonando", tr.dataset.id === id));
}
const mmss = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
