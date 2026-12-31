// premio.js: avisar lo que se gana en la Vitrina al terminar un juego.
import { llamar } from "../go.js";
import { mostrarPremios } from "../mascota/logro.js";
import { consolaDe, ganados, repisaDe, totalTerminados } from "./vitrina.js";

const cuenta = async (id) => {
  const repisas = await llamar("videojuegos.Servicio.Vitrina");
  return { n: repisaDe(repisas, id).terminados.length, total: totalTerminados(repisas) };
};

// Hace el cambio y celebra lo que se ganó con él. Se cuenta antes y después porque terminar otra
// edición del mismo juego no suma. Una consola que no está en la Vitrina no gana nada.
export async function conPremio(id, cambio) {
  const consola = consolaDe(id);
  const antes = consola && await cuenta(id).catch(() => null);
  const r = await cambio();
  const ahora = antes && await cuenta(id).catch(() => null);
  if (ahora) mostrarPremios(consola, ganados(antes, ahora));
  return r;
}
