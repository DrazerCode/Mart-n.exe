// tablatura-sonido.js: tocar una tablatura (v0.11), con el sonido de cuerda del Afinador (cuerda.js).
//
// Igual que el Metrónomo: no se lanza nota por nota con un temporizador, que se atrasa. Se arma el
// audio completo, con cada nota en su muestra exacta, y va como WAV en un <audio>; el cursor sale
// de su reloj. Con la música en un parlante de red, va por el motor.
//
// Lo que se oye son tres partes pegadas, sin huecos: la cuenta de entrada (si se pidió), la tablatura
// desde donde se parte y, si se repite, la vuelta entera una y otra vez. El metrónomo va dentro del
// mismo audio: no se puede correr.
import { frecuencia } from "./afinaciones.js";
import { cabeceraWav, muestrasCuerda } from "./cuerda.js";
import { SILENCIO, muestrasGolpe } from "./metronomo.js";

const MAS_LARGA = 4;     // segundos que suena una cuerda, como mucho
const APAGAR = 0.04;     // lo que tarda en callarse al terminar su duración
const VOLUMEN = 0.4;     // de cada nota: caben varias a la vez
const LARGA = 240;       // desde aquí (segundos), la mitad de muestras: ocupa menos memoria
const COLA = 0.3;        // después de la última nota
const HORA = 3600;       // cuánto se repite una vuelta, como el Metrónomo

export const tasaPara = (total) => (total > LARGA ? 22050 : 44100);

// Los golpes de un metrónomo { sonido, volumen } sumados en su lugar. Lo que se pasa del final
// sigue al principio.
function sumarGolpes(datos, golpes, { sonido, volumen }, tasa) {
  const hechos = new Map();
  for (const { s, nivel } of golpes) {
    if (nivel === SILENCIO) continue;
    if (!hechos.has(nivel)) hechos.set(nivel, muestrasGolpe(sonido, nivel, tasa));
    const inicio = Math.round(s * tasa);
    hechos.get(nivel).forEach((v, k) => { datos[(inicio + k) % datos.length] += v * volumen; });
  }
}
const limitar = (datos) => {
  let max = 0;
  for (let i = 0; i < datos.length; i++) max = Math.max(max, Math.abs(datos[i]));
  if (max > 0.9) for (let i = 0; i < datos.length; i++) datos[i] *= 0.9 / max;
  return datos;
};

export function mezclarEntrada({ golpes, total }, metronomo, tasa = 44100) {
  const datos = new Float32Array(Math.round(total * tasa));
  sumarGolpes(datos, golpes, metronomo, tasa);
  return limitar(datos);
}

// Todas las notas en un solo audio. repetir = que el final calce con el principio (sin él, queda
// una cola de silencio). metronomo = { sonido, volumen }, o null. respirar() se llama entre notas:
// deja que la pantalla se mueva, y si devuelve false se abandona (y se devuelve null).
export async function mezclar({ eventos, golpes = [], total }, { tasa = 44100, la = 440, repetir = false, metronomo = null, respirar = async () => true } = {}) {
  const datos = new Float32Array(repetir ? Math.max(1, Math.round(total * tasa)) : Math.ceil((total + COLA) * tasa));
  const largos = new Map(); // nota → lo más que dura: se calcula una vez
  for (const e of eventos) for (const n of e.notas) largos.set(n, Math.max(largos.get(n) || 0, Math.min(MAS_LARGA, e.dura)));
  const cuerdas = new Map();
  const apagar = Math.round(APAGAR * tasa);
  for (const e of eventos) {
    const inicio = Math.round(e.s * tasa);
    for (const n of e.notas) {
      // 0,3 s más, porque muestrasCuerda apaga el final de lo que entrega.
      if (!cuerdas.has(n)) cuerdas.set(n, muestrasCuerda(frecuencia(n, la), tasa, largos.get(n) + APAGAR + 0.3));
      const cuerda = cuerdas.get(n);
      const suena = Math.min(Math.round(e.dura * tasa), cuerda.length - apagar);
      for (let i = 0, k = inicio; i < suena + apagar; i++, k++) {
        if (k === datos.length) { if (!repetir) break; k = 0; }
        datos[k] += VOLUMEN * cuerda[i] * (i < suena ? 1 : 1 - (i - suena) / apagar);
      }
    }
    if (!(await respirar())) return null;
  }
  if (metronomo) sumarGolpes(datos, golpes, metronomo, tasa);
  return limitar(datos);
}

// Dónde va, según los segundos que lleva sonando: { entrada } mientras cuenta, y después { segundo }.
export function lugarDelAudio(lleva, { entrada, desde, vuelta, repetir }) {
  if (lleva < entrada) return { entrada: lleva, segundo: null };
  const s = desde + lleva - entrada;
  return { entrada: null, segundo: repetir ? s % vuelta : s };
}

// Con un for: Int16Array.from tarda casi 100 veces más, y en una tablatura larga eran 2 segundos.
function aEnteros(datos) {
  const enteros = new Int16Array(datos.length);
  for (let i = 0; i < datos.length; i++) enteros[i] = datos[i] * 32767;
  return enteros;
}

// salida: lo mismo que recibe metronomo.js (dispositivo, volumen, porMotor, alParar).
export class Toque {
  #salida;
  #turno = 0;
  #voz = null;      // lo que suena: { lugar(), callar(), ponerVolumen() }
  #hecho = null;    // el último audio armado: { clave, datos, enteros, tasa }

  constructor(salida = {}) { this.#salida = salida; }

  activo = false;
  alTerminar = null; // cuando llega al final

  // { entrada, segundo }: uno de los dos (null = todavía no suena).
  get lugar() { return this.#voz ? this.#voz.lugar() : null; }

  // desde: segundo del guion, o una función que lo dice justo antes de sonar. Lo que esté sonando
  // sigue hasta que lo nuevo está listo, así un cambio de velocidad no deja un hueco; ahí se llama
  // a alSonar. entrada = de entradaDe(), y conEntrada, con qué { sonido, volumen } se cuenta.
  async tocar(guion, { desde = () => 0, la = 440, repetir = false, metronomo = null, entrada = null, conEntrada = null, alSonar = null } = {}) {
    const turno = ++this.#turno;
    this.activo = true;
    const sigue = () => turno === this.#turno;
    let voz = null;
    try {
      const hecho = await this.#armar(guion, { la, repetir, metronomo }, sigue);
      if (!hecho || !sigue()) return;
      const partida = Math.max(0, Math.min(guion.total, desde()));
      const { tasa } = hecho;
      const cuenta = entrada ? mezclarEntrada(entrada, conEntrada, tasa) : new Float32Array(0);
      const pieza = { ...hecho, cuenta, corte: Math.min(hecho.datos.length - 1, Math.round(partida * tasa)), repetir };
      const reloj = { entrada: cuenta.length / tasa, desde: partida, vuelta: hecho.datos.length / tasa, repetir };
      const motor = this.#salida.porMotor?.();
      voz = motor ? await this.#conMotor(motor, pieza, reloj, turno) : await this.#conElemento(pieza, reloj, turno, () => desde() - partida);
      if (!sigue()) return voz.callar();
      this.#voz?.callar();
      this.#voz = voz;
      alSonar?.();
    } catch (e) {
      if (!sigue()) return;
      this.detener();
      throw e;
    }
  }

  detener() {
    this.#turno++;
    this.activo = false;
    const voz = this.#voz;
    this.#voz = null;
    voz?.callar();
    if (voz?.porMotor) this.#salida.alParar?.();
  }

  // El volumen de la música puede cambiar mientras suena.
  seguirVolumen() { this.#voz?.ponerVolumen?.(); }

  #fin(turno) {
    if (turno !== this.#turno) return;
    this.detener();
    this.alTerminar?.();
  }

  async #armar(guion, opciones, sigue) {
    const clave = JSON.stringify([guion, opciones]);
    if (this.#hecho?.clave === clave) return this.#hecho;
    const tasa = tasaPara(guion.total);
    let vuelta = performance.now();
    const datos = await mezclar(guion, { ...opciones, tasa, respirar: async () => {
      if (performance.now() - vuelta > 12) { await new Promise((ok) => setTimeout(ok)); vuelta = performance.now(); }
      return sigue();
    } });
    return datos && (this.#hecho = { clave, datos, enteros: aEnteros(datos), tasa });
  }

  // avanzo(): cuánto siguió lo que sonaba mientras esto se cargaba; se parte de ahí.
  async #conElemento({ enteros, tasa, cuenta, corte, repetir }, reloj, turno, avanzo) {
    // La vuelta se repite sin copiarla: es el mismo Blob varias veces.
    const veces = repetir ? Math.ceil((HORA * tasa) / enteros.length) : 0;
    const largo = cuenta.length + (enteros.length - corte) + veces * enteros.length;
    const vuelta = new Blob([enteros]);
    const partes = [cabeceraWav(largo, tasa), aEnteros(cuenta), enteros.subarray(corte), ...new Array(veces).fill(vuelta)];
    const url = URL.createObjectURL(new Blob(partes, { type: "audio/wav" }));
    const audio = new Audio();
    const ponerVolumen = () => { audio.volume = Math.max(0, Math.min(1, this.#salida.volumen?.() ?? 1)); };
    const callar = () => { audio.onended = null; audio.pause(); audio.removeAttribute("src"); audio.load(); URL.revokeObjectURL(url); };
    try {
      ponerVolumen();
      const listo = new Promise((ok, mal) => {
        audio.addEventListener("canplay", ok, { once: true });
        audio.addEventListener("error", () => mal(new Error(audio.error?.message || "audio ilegible")), { once: true });
      });
      audio.src = url;
      await listo;
      const id = this.#salida.dispositivo?.() || "";
      if (id && audio.setSinkId) await audio.setSinkId(id).catch(() => {});
      let salta = cuenta.length ? 0 : avanzo();
      if (salta < 0 && repetir) salta += reloj.vuelta; // pasó a la vuelta siguiente
      if (salta > 0.01) {
        const puesto = new Promise((ok) => { audio.addEventListener("seeked", ok, { once: true }); });
        audio.currentTime = salta;
        await puesto;
      }
      audio.onended = () => this.#fin(turno);
      await audio.play();
    } catch (e) { callar(); throw e; }
    return { lugar: () => lugarDelAudio(audio.currentTime, reloj), callar, ponerVolumen };
  }

  async #conMotor(tocar, { datos, tasa, cuenta, corte, repetir }, reloj, turno) {
    let inicio = 0;
    const primera = cuenta.length + datos.length - corte;
    const fuente = await tocar((ctx) => {
      const b = ctx.createBuffer(1, primera + (repetir ? datos.length : 0), tasa); // Web Audio ajusta la tasa al tocar
      b.copyToChannel(cuenta, 0);
      b.copyToChannel(datos.subarray(corte), 0, cuenta.length);
      if (repetir) b.copyToChannel(datos, 0, primera);
      inicio = ctx.currentTime;
      return b;
    });
    if (repetir) Object.assign(fuente, { loopStart: primera / tasa, loopEnd: (primera + datos.length) / tasa, loop: true });
    fuente.addEventListener("ended", () => this.#fin(turno));
    return { porMotor: true, lugar: () => lugarDelAudio(fuente.context.currentTime - inicio, reloj), callar: () => fuente.stop() };
  }
}
