// abrir-cancionero.js: abrir una canción de la Colección en el Cancionero desde cualquier parte.
import { ir } from "../rutas.js";

let pedida = null;

export function abrirEnCancionero(cancion) {
  pedida = cancion;
  ir("#/musica/ensayo/cancionero");
}
// Una canción que ya está en el Cancionero (también las propias, sin archivo).
export function abrirHoja(id) {
  pedida = { hoja: id };
  ir("#/musica/ensayo/cancionero");
}
// La pantalla la toma al dibujarse (una sola vez).
export function tomarPedida() {
  const c = pedida;
  pedida = null;
  return c;
}
