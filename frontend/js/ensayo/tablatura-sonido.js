// tablatura-sonido.js: tocar una tablatura (v0.11), con el sonido de cuerda del Afinador (cuerda.js).
//
// Igual que el Metrónomo: no se lanza nota por nota con un temporizador, que se atrasa. Se arma el
// audio completo, con cada nota en su muestra exacta, y va como WAV en un <audio>; el cursor sale
// de su reloj. Con la música en un parlante de red, va por el motor.
import { frecuencia } from "./afinaciones.js";
import { cabeceraWav, muestrasCuerda } from "./cuerda.js";

const MAS_LARGA = 4;     // segundos que suena una cuerda, como mucho
const APAGAR = 0.04;     // lo que tarda en callarse al terminar su duración
const VOLUMEN = 0.4;     // de cada nota: caben varias a la vez
const LARGA = 240;       // desde aquí (segundos), la mitad de muestras: ocupa menos memoria
const COLA = 0.3;        // después de la última nota

export const tasaPara = (total) => (total > LARGA ? 22050 : 44100);

// Todas las notas en un solo audio. respirar() se llama entre notas: deja que la pantalla se
// mueva, y si devuelve false se abandona (y se devuelve null).
export async function mezclar({ eventos, total }, { tasa = 44100, la = 440, respirar = async () => true } = {}) {
  const datos = new Float32Array(Math.ceil((total + COLA) * tasa));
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
      const fin = Math.min(suena + apagar, datos.length - inicio);
      for (let i = 0; i < fin; i++) datos[inicio + i] += VOLUMEN * cuerda[i] * (i < suena ? 1 : 1 - (i - suena) / apagar);
    }
    if (!(await respirar())) return null;
  }
  let max = 0;
  for (let i = 0; i < datos.length; i++) max = Math.max(max, Math.abs(datos[i]));
  if (max > 0.9) for (let i = 0; i < datos.length; i++) datos[i] *= 0.9 / max;
  return datos;
}

// salida: lo mismo que recibe metronomo.js (dispositivo, volumen, porMotor, alParar).
export class Toque {
  #salida;
  #turno = 0;
  #voz = null;      // lo que suena: { segundos(), callar() }
  #hecho = null;    // el último audio armado: { clave, datos, tasa }

  constructor(salida = {}) { this.#salida = salida; }

  activo = false;
  alTerminar = null; // cuando llega al final

  // Segundo por el que va (null = todavía no suena).
  get segundo() { return this.#voz ? this.#voz.segundos() : null; }

  async tocar(guion, desde = 0, la = 440) {
    this.detener();
    const turno = this.#turno;
    this.activo = true;
    const sigue = () => turno === this.#turno;
    try {
      const { datos, tasa } = (await this.#armar(guion, la, sigue)) || {};
      if (!datos || !sigue()) return;
      const motor = this.#salida.porMotor?.();
      const voz = motor ? await this.#conMotor(motor, datos, tasa, desde) : await this.#conElemento(datos, tasa, desde);
      if (!sigue()) return voz.callar();
      this.#voz = voz;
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

  async #armar(guion, la, sigue) {
    const clave = JSON.stringify([guion, la]);
    if (this.#hecho?.clave === clave) return this.#hecho;
    const tasa = tasaPara(guion.total);
    let vuelta = performance.now();
    const datos = await mezclar(guion, { tasa, la, respirar: async () => {
      if (performance.now() - vuelta > 12) { await new Promise((ok) => setTimeout(ok)); vuelta = performance.now(); }
      return sigue();
    } });
    if (!datos) return null;
    return (this.#hecho = { clave, datos, tasa });
  }

  async #conElemento(datos, tasa, desde) {
    const enteros = Int16Array.from(datos, (v) => v * 32767);
    const url = URL.createObjectURL(new Blob([cabeceraWav(enteros.length, tasa), enteros], { type: "audio/wav" }));
    const audio = new Audio();
    const ponerVolumen = () => { audio.volume = Math.max(0, Math.min(1, this.#salida.volumen?.() ?? 1)); };
    const callar = () => { audio.onended = null; audio.pause(); audio.removeAttribute("src"); audio.load(); URL.revokeObjectURL(url); };
    const espera = (evento) => new Promise((ok, mal) => {
      audio.addEventListener(evento, ok, { once: true });
      audio.addEventListener("error", () => mal(new Error(audio.error?.message || "audio ilegible")), { once: true });
    });
    try {
      ponerVolumen();
      const listo = espera("canplay");
      audio.src = url;
      await listo;
      const id = this.#salida.dispositivo?.() || "";
      if (id && audio.setSinkId) await audio.setSinkId(id).catch(() => {});
      if (desde > 0) { const puesto = espera("seeked"); audio.currentTime = desde; await puesto; }
      const turno = this.#turno;
      audio.onended = () => this.#fin(turno);
      await audio.play();
    } catch (e) { callar(); throw e; }
    return { segundos: () => audio.currentTime, callar, ponerVolumen };
  }

  async #conMotor(tocar, datos, tasa, desde) {
    let inicio = 0;
    const turno = this.#turno;
    const fuente = await tocar((ctx) => {
      const parte = datos.subarray(Math.min(datos.length - 1, Math.round(desde * tasa)));
      const b = ctx.createBuffer(1, parte.length, tasa); // Web Audio ajusta la tasa al tocar
      b.copyToChannel(parte, 0);
      inicio = ctx.currentTime - desde;
      return b;
    });
    fuente.addEventListener("ended", () => this.#fin(turno));
    return { porMotor: true, segundos: () => fuente.context.currentTime - inicio, callar: () => fuente.stop() };
  }
}
