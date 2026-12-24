// tiempo-ensayo.js: el único TiempoEnsayo de la app (ver tiempo.js).
import { llamar } from "../go.js";
import { TiempoEnsayo } from "./tiempo.js";

export const tiempoEnsayo = new TiempoEnsayo((tramos) => llamar("musica.Servicio.AnotarEnsayo", tramos));
