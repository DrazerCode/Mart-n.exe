// microfono.js: abre el micrófono y entrega, unas 25 veces por segundo, la frecuencia
// que se escucha (o null si no hay una nota clara). La detección está en deteccion.js.
//
// El micrófono se abre SIN cancelación de eco, supresión de ruido ni control automático
// de volumen: esos filtros de Windows están pensados para la voz y deforman la nota.
import { centrar, detectarTono, muestrasNecesarias, volumen } from "./deteccion.js";

// Los navegadores solo lo entregan en páginas https o locales.
export const hayMicrofono = () => !!navigator.mediaDevices?.getUserMedia;

export async function listarMicrofonos() {
  if (!navigator.mediaDevices?.enumerateDevices) return [];
  return (await navigator.mediaDevices.enumerateDevices())
    .filter((d) => d.kind === "audioinput" && d.deviceId !== "communications")
    .map((d, i) => ({ id: d.deviceId, nombre: d.label || `Micrófono ${i + 1}` }));
}

export class Escucha {
  constructor(alLeer) {
    this.alLeer = alLeer; // ({ hz, claridad, nivel } | null) => void
    this.alNivel = null;  // (volumen) => void: cuánto entra por el micrófono, haya nota o no
    this.rango = { fmin: 30, fmax: 1500 };
    this.activo = false;
  }

  // Abre el micrófono (id de dispositivo, o "" para el de Windows).
  async abrir(dispositivo = "") {
    this.cerrar();
    const audio = { echoCancellation: false, noiseSuppression: false, autoGainControl: false };
    if (dispositivo && dispositivo !== "default") audio.deviceId = { exact: dispositivo };
    this.flujo = await navigator.mediaDevices.getUserMedia({ audio });
    try {
      // AudioContext propio, solo para analizar: no se conecta a los parlantes.
      // (En la 0.8.3 se probó usar el del motor y en Windows falló: el micrófono quedaba
      // abierto sin poder leerlo y la app enmudecía.)
      this.ctx = new AudioContext();
      if (this.ctx.state === "suspended") await this.ctx.resume().catch(() => {});
      this.fuente = this.ctx.createMediaStreamSource(this.flujo);
      this.analizador = this.ctx.createAnalyser();
      this.fuente.connect(this.analizador);
    } catch (e) {
      this.cerrar(); // nunca dejar el micrófono abierto si algo falló
      throw e;
    }
    this.ajustarVentana();
    this.activo = true;
    this.temporizador = setInterval(() => this.leer(), 40);
    return this.flujo.getAudioTracks()[0]?.getSettings?.().deviceId || dispositivo;
  }

  // El largo de la ventana depende de la nota más grave a escuchar (el bajo pide más).
  ajustarVentana() {
    if (!this.analizador) return;
    const n = muestrasNecesarias(this.rango.fmin, this.ctx.sampleRate);
    this.analizador.fftSize = Math.min(32768, 2 ** Math.ceil(Math.log2(n)));
    this.datos = new Float32Array(this.analizador.fftSize);
  }

  ponerRango(rango) {
    this.rango = rango;
    this.ajustarVentana();
  }

  leer() {
    if (!this.activo || document.hidden) return;
    this.analizador.getFloatTimeDomainData(this.datos);
    centrar(this.datos);
    const nivel = volumen(this.datos);
    this.alNivel?.(nivel);
    const r = detectarTono(this.datos, this.ctx.sampleRate, this.rango);
    this.alLeer(r ? { ...r, nivel } : null);
  }

  cerrar() {
    if (this.activo) this.alNivel?.(0);
    this.activo = false;
    clearInterval(this.temporizador);
    this.flujo?.getTracks().forEach((t) => t.stop());
    // El analizador no va conectado a la salida: el micrófono nunca suena por los parlantes.
    this.fuente?.disconnect();
    this.ctx?.close().catch(() => {});
    this.flujo = this.ctx = this.fuente = this.analizador = null;
  }
}
