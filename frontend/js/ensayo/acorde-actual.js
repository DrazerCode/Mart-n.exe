// acorde-actual.js: qué acorde suena ahora, según lo detectado en el audio (0.9.4).
//
// acordeActual.nombre es «Am» o "" y avisa con el evento "acorde" cuando cambia. Lo usan la
// barra de reproducción, el Cancionero y el modo escenario.
import { escuchar, llamar } from "../go.js";
import { reproductor } from "../motor-audio/reproductor.js";

const NADA = { estado: -1, tono: "", tramos: [] };

// Los de una canción. Estado 0 = se están detectando («musica:acordes» avisa cuando están).
export const acordesDetectados = (id, pedida = false) => llamar("musica.Servicio.AcordesDe", id, pedida).then((r) => r || NADA).catch(() => NADA);

// El tramo que suena en el segundo t: búsqueda binaria.
export function acordeEn(tramos, t) {
  let bajo = 0, alto = tramos.length - 1, r = -1;
  while (bajo <= alto) {
    const medio = (bajo + alto) >> 1;
    if (tramos[medio].t <= t) { r = medio; bajo = medio + 1; } else alto = medio - 1;
  }
  return r < 0 ? "" : tramos[r].a;
}

class AcordeActual extends EventTarget {
  tramos = [];
  tono = "";
  nombre = "";
  #cancion = 0;

  constructor() {
    super();
    reproductor.addEventListener("cambio", () => { if ((reproductor.actual?.id || 0) !== this.#cancion) this.#cargar(); });
    reproductor.addEventListener("tiempo", () => this.#mirar());
    escuchar("musica:acordes", (e) => { if (e?.cancion && e.cancion === this.#cancion && !this.tramos.length) this.#cargar(); });
    this.#cargar();
  }
  async #cargar() {
    const id = this.#cancion = reproductor.actual?.id || 0;
    this.#poner(NADA);
    if (!id) return;
    const r = await acordesDetectados(id);
    if (id === this.#cancion) this.#poner(r);
  }
  #poner(r) {
    this.tramos = r.tramos || [];
    this.tono = r.tono;
    this.#mirar(true);
  }
  #mirar(siempre = false) {
    const ahora = acordeEn(this.tramos, reproductor.motor.actual || 0);
    if (ahora === this.nombre && !siempre) return;
    this.nombre = ahora;
    this.dispatchEvent(new Event("acorde"));
  }
}
export const acordeActual = new AcordeActual();
