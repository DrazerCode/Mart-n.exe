// rutas.js: la "dirección" de la página actual vive después del # :
//   #/musica              → inicio de Música
//   #/musica/coleccion    → sección Colección de Música
//   #/musica/coleccion/12 → dentro de Colección, el disco 12 (el "detalle")
//   #/ajustes             → Ajustes
// Cambiar la dirección dibuja la página correspondiente.

export function leerRuta() {
  const [area = "musica", seccion = "", detalle = ""] = location.hash.replace(/^#\/?/, "").split("/");
  return { area, seccion, detalle };
}

export function ir(direccion) {
  if (location.hash === direccion) window.dispatchEvent(new HashChangeEvent("hashchange"));
  else location.hash = direccion;
}
