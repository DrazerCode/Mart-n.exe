// captura.js: AudioWorklet que toma el sonido final de la app (ya ecualizado,
// nivelado y con crossfade) para mandarlo a un parlante AirPlay.
// Corre en el hilo de audio del navegador: junta ~0,05 s, lo pasa a 16 bits
// estéreo intercalado y se lo entrega a motor.js (que lo manda a Go).
const TROZO = 2205; // cuadros (0,05 s a 44,1 kHz)

class Captura extends AudioWorkletProcessor {
  constructor() {
    super();
    this.buf = new Int16Array(TROZO * 2);
    this.n = 0;
  }

  process(entradas) {
    const canales = entradas[0];
    const izq = canales[0], der = canales[1] || canales[0];
    const cuadros = izq ? izq.length : 128;
    for (let i = 0; i < cuadros; i++) {
      this.buf[this.n * 2] = izq ? a16(izq[i]) : 0;
      this.buf[this.n * 2 + 1] = der ? a16(der[i]) : 0;
      if (++this.n === TROZO) {
        this.port.postMessage(this.buf.buffer, [this.buf.buffer]);
        this.buf = new Int16Array(TROZO * 2);
        this.n = 0;
      }
    }
    return true; // seguir vivo aunque no llegue sonido (pausa = silencio)
  }
}

function a16(x) {
  const v = Math.max(-1, Math.min(1, x));
  return v < 0 ? v * 0x8000 : v * 0x7fff;
}

registerProcessor("captura", Captura);
