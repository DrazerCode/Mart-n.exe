// premio.js: avisar lo que se gana en la Vitrina al terminar un juego.
import { avisar } from "../aviso.js";
import { numero } from "../formato.js";
import { llamar } from "../go.js";
import { mostrarPremios } from "../mascota/logro.js";
import { consolaDe, ganados, premiosDe, repisaDe, totalTerminados } from "./vitrina.js";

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

// Lo que RetroAchievements marcó como terminado (evento «videojuegos:logros»). Con «antes», la
// vitrina sin esos juegos, se sabe qué se ganó. Si llegan muchos de una vez, como al poner la
// cuenta, basta con decir cuántos: serían demasiados avisos.
const MUCHOS = 3;
export async function llegaronTerminados({ terminados = [], antes = [] } = {}) {
  if (!terminados.length) return;
  avisar(terminados.length === 1 ? `«${terminados[0].titulo}» quedó como terminado` : `${numero(terminados.length)} juegos quedaron como terminados`);
  if (terminados.length > MUCHOS) return;
  const ahora = await llamar("videojuegos.Servicio.Vitrina").catch(() => null);
  for (const p of ahora ? premiosDe(antes, ahora, terminados.map((t) => t.consola)) : []) mostrarPremios(consolaDe(p.id), p.ganados);
}
