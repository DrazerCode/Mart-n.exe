// abrir-tablatura.js: abrir una tablatura en su editor desde el Cancionero.
import { ir } from "../rutas.js";

// La pantalla de Tablaturas abre la última que se vio: basta con anotar esta.
export function abrirTablatura(id) {
  let ajustes = {};
  try { ajustes = JSON.parse(localStorage.getItem("tablaturas") || "{}"); } catch { /* de fábrica */ }
  localStorage.setItem("tablaturas", JSON.stringify({ ...ajustes, abierta: id }));
  ir("#/musica/ensayo/tablaturas");
}
