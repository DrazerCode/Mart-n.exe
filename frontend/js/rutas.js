// rutas.js: la "dirección" de la página actual vive después del # :
//   #/musica              → inicio de Música
//   #/musica/coleccion    → sección Colección de Música
//   #/musica/coleccion/12 → dentro de Colección, el disco 12 (el "detalle")
//   #/musica/coleccion/12/345 → lo mismo, con su canción 345 a la vista
//   #/musica/coleccion/artista:Los%20Jaivas → Colección filtrada por ese artista
//   #/musica/metadatos/12/345 → metadatos del disco 12, solo la canción 345
//   …/12/345/agregar     → lo mismo, y «Volver» lleva a Agregar
//   #/ajustes             → Ajustes
// Cambiar la dirección dibuja la página correspondiente.

export function leerRuta() {
  const [area = "musica", seccion = "", detalle = "", cancion = "", desde = ""] = location.hash.replace(/^#\/?/, "").split("/");
  return { area, seccion, detalle, cancion, desde };
}

const ARTISTA = "artista:";
export const rutaArtista = (nombre) => `#/musica/coleccion/${ARTISTA}${encodeURIComponent(nombre)}`;
// El artista que pide el detalle de la ruta, o null si es otra cosa.
export const artistaDeRuta = (detalle) => (detalle.startsWith(ARTISTA) ? decodeURIComponent(detalle.slice(ARTISTA.length)) : null);

export function ir(direccion) {
  if (location.hash === direccion) window.dispatchEvent(new HashChangeEvent("hashchange"));
  else location.hash = direccion;
}
