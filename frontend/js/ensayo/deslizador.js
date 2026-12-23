// deslizador.js: mueve la letra sola, a velocidad pareja (Cancionero y modo escenario, v0.10).
//
// La velocidad va en píxeles por segundo. Si Martin mueve la letra con la rueda o el teclado,
// sigue desde donde quedó. Al llegar al final se detiene.
export const VELOCIDAD = { min: 3, max: 90 };
export const encajar = (v) => Math.min(VELOCIDAD.max, Math.max(VELOCIDAD.min, Math.round(v)));

// La que alcanza justo para recorrer lo que falta en lo que dura la canción.
export function velocidadPara(recorrido, segundos) {
  return encajar(segundos > 20 ? recorrido / (segundos * 0.9) : 16);
}

export class Deslizador {
  #cuadro = 0;
  #pos = 0;
  #antes = 0;

  // alCambiar(andando): para pintar el botón.
  constructor(caja, alCambiar = () => {}) {
    this.caja = caja;
    this.alCambiar = alCambiar;
    this.velocidad = 16;
  }
  get andando() { return this.#cuadro !== 0; }
  get recorrido() { return this.caja.scrollHeight - this.caja.clientHeight; }
  // Solo hace falta si la canción no cabe entera.
  get haceFalta() { return this.recorrido > 8; }

  alternar() { if (this.andando) this.parar(); else this.partir(); }
  partir() {
    if (this.andando || !this.haceFalta) return;
    if (this.caja.scrollTop >= this.recorrido - 2) this.caja.scrollTop = 0; // estaba al final: de nuevo
    this.#pos = this.caja.scrollTop;
    this.#antes = performance.now();
    this.#cuadro = requestAnimationFrame(this.#mover);
    this.alCambiar(true);
  }
  parar() {
    if (!this.andando) return;
    cancelAnimationFrame(this.#cuadro);
    this.#cuadro = 0;
    this.alCambiar(false);
  }
  #mover = (ahora) => {
    const paso = Math.min(0.5, Math.max(0, (ahora - this.#antes) / 1000)); // tras una pausa larga no salta
    this.#antes = ahora;
    if (Math.abs(this.caja.scrollTop - this.#pos) > 2) this.#pos = this.caja.scrollTop; // la movió Martin
    this.#pos += this.velocidad * paso;
    this.caja.scrollTop = this.#pos;
    if (this.#pos >= this.recorrido) { this.#cuadro = 0; this.alCambiar(false); return; }
    this.#cuadro = requestAnimationFrame(this.#mover);
  };
}
