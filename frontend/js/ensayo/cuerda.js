// cuerda.js: hace sonar notas como una cuerda pulsada (Afinador: nota de referencia;
// Acordes: varias cuerdas en un solo sonido).
// Método Karplus-Strong: un ruido corto que se repite cada período y se va suavizando
// (promedio de muestras vecinas), como la cuerda que pierde brillo al vibrar.
//
// Cómo suena (0.8.5): como un archivo WAV en un elemento <audio>, el mismo camino que usa
// cualquier página para sonar, sin Web Audio. En Windows, el AudioContext no se oía en la
// pantalla del Afinador (0.8.1 a 0.8.4), con o sin micrófono. El <audio> va a la salida
// elegida en la app (setSinkId) y con su volumen. Solo si la música está en un parlante
// de red (HomePod, Cast…) la nota va por el motor, que es el único que llega ahí.
import { frecuencia } from "./afinaciones.js";

// La app dice por dónde sonar (paginas/ensayo.js). Todo opcional.
//   dispositivo(): id de la salida elegida ("" = la de Windows)
//   volumen(): 0 a 1
//   porMotor(): una función (crear, retraso) => Promise si hay que ir por el motor, o null
let opciones = {};
export function ponerSalida(o) { opciones = o || {}; }

const cacheWav = new Map(); // "hz|duración" → URL del WAV

// Los primeros 44 bytes de un WAV de 16 bits, mono, con «cuantas» muestras. Con
// extra > 0 deja además ese espacio al final para las muestras.
export function cabeceraWav(cuantas, tasa, extra = 0) {
  const datos = new DataView(new ArrayBuffer(44 + extra));
  const texto = (pos, t) => [...t].forEach((c, i) => datos.setUint8(pos + i, c.charCodeAt(0)));
  texto(0, "RIFF");
  datos.setUint32(4, 36 + cuantas * 2, true);
  texto(8, "WAVE");
  texto(12, "fmt ");
  datos.setUint32(16, 16, true);
  datos.setUint16(20, 1, true); // PCM
  datos.setUint16(22, 1, true); // mono
  datos.setUint32(24, tasa, true);
  datos.setUint32(28, tasa * 2, true);
  datos.setUint16(32, 2, true);
  datos.setUint16(34, 16, true);
  texto(36, "data");
  datos.setUint32(40, cuantas * 2, true);
  return datos;
}

// WAV completo (función pura: se prueba en cuerda.test.js).
export function wav(muestras, tasa) {
  const datos = cabeceraWav(muestras.length, tasa, muestras.length * 2);
  muestras.forEach((v, i) => datos.setInt16(44 + i * 2, Math.max(-1, Math.min(1, v)) * 32767, true));
  return datos.buffer;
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

const VOLUMEN = 0.6; // un poco más bajo que la música

// Varias cuerdas en un solo sonido: cada una entra «separacion» segundos después de la
// anterior (rasgueo) y sigue sonando con las demás. Con una sola, es la nota del Afinador.
export function muestrasCuerdas(hzs, tasa, segundos = 2.5, separacion = 0) {
  if (hzs.length === 1) return muestrasCuerda(hzs[0], tasa, segundos);
  const datos = new Float32Array(Math.floor(tasa * segundos));
  hzs.forEach((hz, i) => {
    const desde = Math.floor(i * separacion * tasa);
    muestrasCuerda(hz, tasa, segundos - i * separacion).forEach((v, k) => {
      if (desde + k < datos.length) datos[desde + k] += v;
    });
  });
  let max = 0;
  for (let i = 0; i < datos.length; i++) max = Math.max(max, Math.abs(datos[i]));
  if (max > 0) for (let i = 0; i < datos.length; i++) datos[i] /= max;
  return datos;
}

function urlWav(hzs, segundos, separacion) {
  const clave = `${hzs.map((hz) => hz.toFixed(3)).join(",")}|${segundos}|${separacion}`;
  if (!cacheWav.has(clave)) {
    if (cacheWav.size > 40) { cacheWav.forEach((u) => URL.revokeObjectURL(u)); cacheWav.clear(); }
    const tasa = 44100;
    const datos = muestrasCuerdas(hzs, tasa, segundos, separacion);
    for (let i = 0; i < datos.length; i++) datos[i] *= VOLUMEN;
    cacheWav.set(clave, URL.createObjectURL(new Blob([wav(datos, tasa)], { type: "audio/wav" })));
  }
  return cacheWav.get(clave);
}

async function conElemento(hzs, segundos, separacion = 0) {
  const audio = new Audio(urlWav(hzs, segundos, separacion));
  audio.volume = Math.max(0, Math.min(1, opciones.volumen?.() ?? 1));
  const id = opciones.dispositivo?.() || "";
  if (id && audio.setSinkId) await audio.setSinkId(id).catch(() => {});
  await audio.play();
  return audio;
}

function conMotor(tocar, hzs, segundos, retraso, separacion = 0) {
  return tocar((ctx) => {
    const b = ctx.createBuffer(1, Math.floor(ctx.sampleRate * segundos), ctx.sampleRate);
    const datos = muestrasCuerdas(hzs, ctx.sampleRate, segundos, separacion);
    for (let i = 0; i < datos.length; i++) datos[i] *= VOLUMEN;
    b.copyToChannel(datos, 0);
    return b;
  }, retraso);
}

// Toca una nota (número MIDI). retraso en segundos.
export function tocarNota(midi, { la = 440, segundos = 2.5, retraso = 0 } = {}) {
  const hzs = [frecuencia(midi, la)];
  const motor = opciones.porMotor?.();
  if (motor) return conMotor(motor, hzs, segundos, retraso);
  if (retraso > 0) return new Promise((ok, mal) => setTimeout(() => conElemento(hzs, segundos).then(ok, mal), retraso * 1000));
  return conElemento(hzs, segundos);
}

// Toca un acorde: las notas MIDI en el orden en que se pulsan. Rasgueado (separacion corta)
// o nota por nota (larga). Un acorde nuevo corta al anterior, como al cambiar la mano.
let ultimo = null; // { parar() } del acorde que suena
let turno = 0;
export async function tocarAcorde(midis, { la = 440, segundos = 3, separacion = 0.035 } = {}) {
  callarAcorde();
  if (!midis.length) return;
  const mio = turno;
  const hzs = midis.map((m) => frecuencia(m, la));
  const dura = segundos + (hzs.length - 1) * separacion;
  const motor = opciones.porMotor?.();
  const sonido = motor ? await conMotor(motor, hzs, dura, 0, separacion) : await conElemento(hzs, dura, separacion);
  // <audio> se pausa; lo que va por el motor (AudioBufferSourceNode) se detiene.
  const parar = () => { if (sonido?.pause) sonido.pause(); else sonido?.stop?.(); };
  if (mio !== turno) parar(); else ultimo = { parar };
}
export function callarAcorde() {
  turno++;
  ultimo?.parar();
  ultimo = null;
}
