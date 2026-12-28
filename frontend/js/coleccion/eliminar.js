// eliminar.js: eliminar una canción de la Colección (basurero de la fila y clic derecho).
//
// El archivo va a la Papelera de reciclaje. En una unidad que no tiene (USB, red) se avisa
// que se borra para siempre y el botón lo dice. El trabajo lo hace Go (biblioteca/eliminar.go).
import { llamar } from "../go.js";
import { iconos } from "../iconos.js";
import { avisar, preguntar } from "../aviso.js";
import { reproductor } from "../motor-audio/reproductor.js";
import { olvidarFavorita } from "../favoritos.js";

const mensaje = (e) => { const m = e?.message || String(e); return m[0].toUpperCase() + m.slice(1); };

export async function eliminarCancion(c) {
  let papelera;
  try {
    papelera = await llamar("musica.Servicio.PapeleraPara", c.id);
  } catch (e) {
    return avisar(mensaje(e)); // p. ej. «La unidad de esa canción no está conectada»
  }
  const que = c.flacId ? "El MP3 y su FLAC" : "El archivo";
  const van = c.flacId ? "van" : "va";
  const borra = c.flacId ? "se borran" : "se borra";
  const si = await preguntar({
    titulo: `¿Eliminar «${c.titulo}»?`,
    texto: (papelera ? `${que} ${van} a la Papelera de reciclaje.` : `Esta unidad no tiene Papelera: ${que[0].toLowerCase() + que.slice(1)} ${borra} para siempre.`)
      + " Se pierden sus escuchas y estrellas, y sale de tus listas.",
    boton: papelera ? "Eliminar" : "Borrar para siempre",
    peligro: true,
  });
  if (!si) return;
  reproductor.quitarCancion(c.id); // primero, para que suelte el archivo
  try {
    await llamar("musica.Servicio.EliminarCancion", c.id, !papelera);
  } catch (e) {
    return avisar(mensaje(e));
  }
  olvidarFavorita(c.id);
  localStorage.removeItem(`karaoke.desfase.${c.id}`);
  avisar(papelera ? `«${c.titulo}» está en la Papelera` : `«${c.titulo}» eliminada`);
}

export const opcionEliminar = (c) => ({ texto: "Eliminar de la Colección…", icono: iconos.borrar, peligro: true, accion: () => eliminarCancion(c) });
