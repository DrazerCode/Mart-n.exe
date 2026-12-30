// tareas.js: junta cómo van las tareas de fondo que la mascota acompaña (trabajos.js). Go avisa cada una
// con los mismos eventos que usan Ajustes y Arreglo automático.
//
//   escucharTareas()       → empieza a escuchar (mascota.js, una vez)
//   tareas.lista           → las que andan ahora: [{ id, nombre, anim, va, total, frase, ir }]
//   tareas "cambio"        → cambió algo
//   tareas "fin"           → terminó una: detail = { id, texto, problema }
import { escuchar, llamar } from "../go.js";
import { TAREAS, alAvisar, comoLista } from "./trabajos.js";

export const tareas = new EventTarget();
tareas.lista = [];
let andando = {};
const relojes = {};

function poner(r) {
  andando = r.andando;
  tareas.lista = comoLista(andando);
  tareas.dispatchEvent(new Event("cambio"));
  if (r.fin) tareas.dispatchEvent(new CustomEvent("fin", { detail: r.fin }));
}
function quitar(id) {
  if (!(id in andando)) return;
  const { [id]: _, ...resto } = andando;
  poner({ andando: resto, fin: null });
}

export function escucharTareas() {
  for (const [id, t] of Object.entries(TAREAS)) {
    escuchar(t.evento, (e) => {
      const estaba = id in andando, r = alAvisar(andando, id, e);
      if (estaba || id in r.andando) poner(r);
      // Las que no avisan que pararon se dan por paradas si no dicen nada en un buen rato.
      clearTimeout(relojes[id]);
      if (t.callada && id in andando) relojes[id] = setTimeout(quitar, t.callada, id);
    });
  }
  // «Agregar» no avisa que quedó en pausa o vacía: al cambiar la cola se le pregunta.
  escuchar("musica:agregar", async () => {
    if (!("agregar" in andando)) return;
    const c = await llamar("musica.Servicio.ColaAudio").catch(() => null);
    if (c && !c.activos?.length) quitar("agregar");
  });
}
