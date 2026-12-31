// premio.js: avisar cuando una consola entra a la Vitrina.
import { llamar } from "../go.js";
import { mostrarConsola } from "../mascota/logro.js";
import { META, consolaDe, repisaDe } from "./vitrina.js";

const terminados = async (id) => repisaDe(await llamar("videojuegos.Servicio.Vitrina"), id).terminados.length;

// Hace el cambio y, si con él se llegó a la meta, lo celebra. Se cuenta antes y después porque
// terminar otra edición del mismo juego no suma.
export async function conPremio(id, cambio) {
  const consola = consolaDe(id);
  const antes = consola ? await terminados(id).catch(() => META) : META;
  const r = await cambio();
  if (antes < META && await terminados(id).catch(() => 0) >= META) mostrarConsola(consola);
  return r;
}
