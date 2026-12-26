// editar-cancion.js: opción de menú para editar los metadatos de una sola canción, sin tocar las demás
// de su disco. Sirve, por ejemplo, para sacar una que quedó en el disco equivocado.
import { iconos } from "../iconos.js";
import { ir } from "../rutas.js";

// desde: "agregar" para que «Volver» lleve ahí.
export const rutaMetadatos = (disco, cancion, desde = "") => `#/musica/metadatos/${disco}${cancion ? `/${cancion}${desde ? `/${desde}` : ""}` : ""}`;

export const opcionEditarCancion = (c) => ({
  texto: "Editar solo esta canción", icono: iconos.editar, accion: () => ir(rutaMetadatos(c.discoId, c.id)),
});
