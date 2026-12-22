// cuerda.js: hace sonar notas como una cuerda pulsada (Afinador: nota de referencia;
// más adelante, el diccionario de acordes).
// Método Karplus-Strong: un ruido corto que se repite cada período y se va suavizando
// (promedio de muestras vecinas), como la cuerda que pierde brillo al vibrar.
// Usa su propio AudioContext, aparte del reproductor: no pasa por el ecualizador ni
// por los parlantes de red, suena en la salida de Windows.
import { frecuencia } from "./afinaciones.js";

// Por dónde suena: de fábrica un AudioContext propio; la app lo cambia con ponerSalida()
// para que pase por el motor (mismo volumen y misma salida elegida que la música).
let contexto = null;
let salida = null;
let salidaExterna = null; // (crear, retraso) => Promise: tocarSonido del motor
const cache = new Map(); // "hz|duración|tasa" → AudioBuffer ya calculado

export function ponerSalida(fn) { salidaExterna = fn; }

function preparar() {
  if (!contexto) {
    contexto = new AudioContext();
    salida = contexto.createGain();
    salida.connect(contexto.destination);
  }
  if (contexto.state === "suspended") contexto.resume();
  return contexto;
}

// Muestras de una cuerda pulsada (función pura: sirve también para las pruebas).
export function muestrasCuerda(hz, tasa, segundos = 2.5, brillo = 0.5) {
  const n = Math.floor(tasa * segundos);
  const datos = new Float32Array(n);
  const periodo = tasa / hz;
  // Promediar con la vecina deja la vuelta en «largo − ½» muestras; lo que falta
  // (fracción entre 0,1 y 1,1) lo pone un filtro pasa-todo: así la afinación es exacta.
  const largo = Math.max(2, Math.floor(periodo + 0.4));
  const fraccion = periodo + 0.5 - largo;
  // Las cuerdas graves duran más que las agudas, como en una guitarra.
  const caida = Math.min(0.9995, 0.996 + 0.0035 * Math.min(1, 110 / hz));
  const linea = new Float32Array(largo + 1);
  let semilla = 12345;
  for (let i = 0; i <= largo; i++) {
    semilla = (semilla * 16807) % 2147483647;
    linea[i] = (semilla / 2147483647) * 2 - 1;
  }
  // Suavizar el ruido inicial le quita la aspereza (brillo = cuánto se conserva).
  for (let i = 1; i <= largo; i++) linea[i] = brillo * linea[i] + (1 - brillo) * linea[i - 1];
  let pos = 0;
  const c = (1 - fraccion) / (1 + fraccion);
  let apX = 0;
  let apY = 0;
  for (let i = 0; i < n; i++) {
    const actual = linea[pos];
    const sig = linea[(pos + 1) % largo];
    const v = caida * 0.5 * (actual + sig);
    const y = c * v + apX - c * apY;
    apX = v;
    apY = y;
    datos[i] = actual;
    linea[pos] = y;
    pos = (pos + 1) % largo;
  }
  // Ataque y final suaves (sin chasquidos).
  const fin = Math.floor(tasa * 0.3);
  for (let i = 0; i < fin; i++) datos[n - 1 - i] *= i / fin;
  let max = 0;
  for (let i = 0; i < n; i++) max = Math.max(max, Math.abs(datos[i]));
  if (max > 0) for (let i = 0; i < n; i++) datos[i] /= max;
  return datos;
}

function buffer(ctx, hz, segundos) {
  const clave = `${hz.toFixed(3)}|${segundos}|${ctx.sampleRate}`;
  if (!cache.has(clave)) {
    const b = ctx.createBuffer(1, Math.floor(ctx.sampleRate * segundos), ctx.sampleRate);
    const datos = muestrasCuerda(hz, ctx.sampleRate, segundos);
    for (let i = 0; i < datos.length; i++) datos[i] *= 0.6; // un poco más bajo que la música
    b.copyToChannel(datos, 0);
    if (cache.size > 60) cache.clear();
    cache.set(clave, b);
  }
  return cache.get(clave);
}

// Toca una nota (número MIDI). retraso en segundos (para rasguear acordes).
export function tocarNota(midi, { la = 440, segundos = 2.5, retraso = 0 } = {}) {
  const hz = frecuencia(midi, la);
  if (salidaExterna) return salidaExterna((ctx) => buffer(ctx, hz, segundos), retraso);
  const ctx = preparar();
  const fuente = ctx.createBufferSource();
  fuente.buffer = buffer(ctx, hz, segundos);
  fuente.connect(salida);
  fuente.start(ctx.currentTime + retraso);
  return Promise.resolve(fuente);
}
