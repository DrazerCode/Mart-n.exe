// tiempo-ensayo.js: el único TiempoEnsayo de la app (ver tiempo.js).
import { llamar } from "../go.js";
import { TiempoEnsayo } from "./tiempo.js";

export const tiempoEnsayo = new TiempoEnsayo((tramos) => {
  window.dispatchEvent(new CustomEvent("ensayo", { detail: tramos })); // la mascota celebra los 20 minutos
  return llamar("musica.Servicio.AnotarEnsayo", tramos);
});
