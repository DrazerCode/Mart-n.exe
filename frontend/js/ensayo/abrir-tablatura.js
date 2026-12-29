// abrir-tablatura.js: abrir una tablatura en su editor desde el Cancionero.
import { ir } from "../rutas.js";
import { guardarAjustes } from "./tablatura-ajustes.js";

// La pantalla de Tablaturas abre la última que se vio: basta con anotar esta.
export function abrirTablatura(id) {
  guardarAjustes({ abierta: id });
  ir("#/musica/ensayo/tablaturas");
}
