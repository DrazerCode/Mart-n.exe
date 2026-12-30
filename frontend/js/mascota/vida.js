// vida.js: el estado de la mascota mientras la app está abierta. Une las reglas (reglas.js) con lo
// que pasa en la app y lo guarda en la base (internal/biblioteca/mascota.go).
//
//   iniciar()              → lo lee; hasta que termina no hay mascota
//   vida.estado, aspecto() → cómo está
//   vida "cambio"          → algo cambió: detail = lista de sucesos (ver reglas.js)
//   hacer(regla, ...)      → aplica una regla, guarda y avisa
//
// Si no se pudo leer lo guardado, la mascota se ve igual pero no se guarda nada: así un fallo no
// borra sus vidas.
import { llamar, escuchar, anotarError } from "../go.js";
import { reproductor } from "../motor-audio/reproductor.js";
import { diaDe } from "../ensayo/tiempo.js";
import { NOMBRES } from "./catalogo.js";
import { REGLAS, completar, ensayar, estadoNuevo, formaDe, oir, pasarDia, premiar } from "./reglas.js";

const MUSICA = "musica.Servicio.";

export const vida = new EventTarget();
vida.estado = null;
let seGuarda = false;
let guardando = Promise.resolve();

export const hoy = () => diaDe(Date.now());
const ahora = () => ({ ahora: Math.floor(Date.now() / 1000), hoy: hoy() });
export const nombreDe = (quien) => vida.estado?.apodos[quien] || NOMBRES[quien];
export const aspecto = (v = vida.estado.vida) => ({ quien: v.quien, forma: formaDe(v), cantos: v.cantos });

export async function iniciar() {
  let texto = "";
  try {
    texto = await llamar(`${MUSICA}LeerMascota`);
    vida.estado = texto ? completar(JSON.parse(texto)) : estadoNuevo();
    seGuarda = true;
  } catch (e) {
    anotarError("mascota", e?.message || e);
    vida.estado = estadoNuevo();
  }
  escucharLaApp();
}

export function hacer(regla, ...datos) {
  if (!vida.estado) return [];
  const antes = vida.estado;
  const { estado, sucesos } = regla(antes, ...datos);
  vida.estado = estado;
  if (JSON.stringify(estado) === JSON.stringify(antes)) return sucesos;
  guardar();
  vida.dispatchEvent(new CustomEvent("cambio", { detail: sucesos }));
  return sucesos;
}
// De a uno y en orden: si dos se cruzaran, podría quedar guardado el más viejo.
function guardar() {
  if (!seGuarda) return;
  const texto = JSON.stringify(vida.estado);
  guardando = guardando.then(() => llamar(`${MUSICA}GuardarMascota`, texto)).catch(() => {}); // go.js lo anota
}

// ---------- Lo que pasa en la app ----------

const oidas = new Set(); // muestras del Descubridor de esta sesión
const premio = (tipo) => hacer(premiar, tipo);

function escucharLaApp() {
  window.addEventListener("escucha", () => hacer(oir, ahora())); // app.js y remoto-puente.js
  window.addEventListener("ensayo", (e) => hacer(ensayar, e.detail.reduce((n, t) => n + t.segundos, 0), ahora()));
  window.addEventListener("favoritas", (e) => { if (e.detail?.si) premio("gusto"); });
  window.addEventListener("calificada", (e) => { if (e.detail.n) premio("gusto"); });
  reproductor.addEventListener("muestra", (e) => {
    if (!e.detail.sonando || oidas.has(e.detail.url)) return;
    oidas.add(e.detail.url);
    premio("descubridor");
  });
  escuchar("musica:entrada", (r) => { if (r.movidas) premio("tarea"); });
  escuchar("musica:agregar-fin", (r) => { if (!r.pausa && !r.problema) premio("tarea"); });
  alTerminar("musica:letras", (e) => e.encontradas);
  alTerminar("musica:portadas", (e) => e.mejoradas);
  alTerminar("musica:arreglo", (e) => e.cambio);
}
// Una tarea de fondo cuenta cuando deja de andar y sirvió de algo.
function alTerminar(evento, sirvio) {
  let andaba = false;
  escuchar(evento, (e) => {
    if (andaba && !e.andando && sirvio(e)) premio("tarea");
    andaba = e.andando;
  });
}

// ---------- Los días ----------

// Se llama con Martin en el PC: un día en que nadie miró la app no cuenta.
export function revisarDia() {
  if (vida.estado && hoy() !== vida.estado.dia) hacer(pasarDia, { hoy: hoy() });
}

export const sabeRegaloneo = () => vida.estado.vida.bien.length >= REGLAS.baile;
