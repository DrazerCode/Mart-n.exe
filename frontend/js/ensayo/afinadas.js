// afinadas.js: qué cuerdas ya quedaron afinadas (Afinador de la app y del Remoto). Sin pantalla.
//
// Una cuerda se marca cuando suma 0,4 s en tono. Una lectura suelta fuera no borra lo sumado:
// al pulsar, toda cuerda parte un poco alta, y el micrófono a veces se equivoca.
// Ya marcada, se queda así aunque se vuelva a tocar; solo se desmarca si suena desafinada un
// rato seguido, que es lo que pasa al mover la clavija.
import { TOLERANCIA } from "./afinaciones.js";

const PARA_MARCAR = 400;     // ms en tono
const LEJOS = 15;            // cents desde los que se considera desafinada
const PARA_DESMARCAR = 1500; // ms seguidos lejos
const HUECO = 150;           // ms: entre dos lecturas no se cuenta más que esto

export class Afinadas {
  #marcadas = new Set();
  #cuerda = null;
  #antes = 0;
  #bien = 0;
  #mal = 0;

  has(i) { return this.#marcadas.has(i); }
  vaciar() {
    this.#marcadas.clear();
    this.#cuerda = null;
  }
  // Recibe cada lectura: la cuerda, a cuántos cents está y la hora (ms). Devuelve true si
  // justo ahora quedó afinada.
  leer(cuerda, cents, ahora) {
    if (cuerda !== this.#cuerda) {
      this.#cuerda = cuerda;
      this.#bien = this.#mal = 0;
      this.#antes = ahora;
    }
    const paso = Math.min(HUECO, ahora - this.#antes);
    this.#antes = ahora;
    const lejos = Math.abs(cents);
    if (lejos <= TOLERANCIA) this.#bien += paso;
    else if (lejos > LEJOS) this.#bien = Math.max(0, this.#bien - paso);
    this.#mal = lejos > LEJOS ? this.#mal + paso : 0;
    if (this.#marcadas.has(cuerda)) {
      if (this.#mal >= PARA_DESMARCAR) { this.#marcadas.delete(cuerda); this.#bien = 0; }
      return false;
    }
    if (this.#bien < PARA_MARCAR) return false;
    this.#marcadas.add(cuerda);
    return true;
  }
}
