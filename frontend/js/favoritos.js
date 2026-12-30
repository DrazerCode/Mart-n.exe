// favoritos.js: el corazón que guarda una canción en la lista fija «Favoritas».
//
//   htmlCorazon(c, clase)     → HTML del corazón de la canción c
//   esFavorita(c)             → ¿está marcada?
//   marcarFavoritas(cs, si)   → marca o desmarca una o varias canciones
//   alternarFavorita(c)       → cambia la que se le pase (tecla F)
//   opcionFavorita(...)       → la opción para los menús de clic derecho
//
// No hay que conectar los corazones uno por uno: un solo oyente, abajo, atiende todos los
// que haya en la pantalla, y al cambiar una canción se repintan todos sus corazones
// (barra, tabla, cola…) sin volver a dibujar nada.
import { llamar } from "./go.js";
import { iconos } from "./iconos.js";
import { avisar } from "./aviso.js";
import { texto } from "./formato.js";

// Lo que se marcó en esta sesión. Manda sobre c.favorita, porque la cola y las tablas
// guardan copias de la canción que pueden ser de antes del cambio.
const marcadas = new Map(); // id → true | false

export const esFavorita = (c) => marcadas.get(c.id) ?? Boolean(c.favorita);

// La canción ya no existe: su número lo puede heredar otra.
export const olvidarFavorita = (id) => marcadas.delete(id);

const titulo = (si) => (si ? "Quitar de Favoritas" : "Agregar a Favoritas");

export function htmlCorazon(c, clase = "") {
  const si = esFavorita(c);
  return `<button class="corazon ${clase} ${si ? "lleno" : ""}" data-fav="${c.id}" data-titulo="${texto(c.titulo)}" aria-pressed="${si}" title="${titulo(si)}">${iconos.corazon}</button>`;
}

function pintar(id, si, saltar) {
  document.querySelectorAll(`[data-fav="${id}"]`).forEach((b) => {
    b.classList.toggle("lleno", si);
    b.classList.toggle("salta", si && saltar);
    b.setAttribute("aria-pressed", String(si));
    b.title = titulo(si);
  });
}

export async function marcarFavoritas(canciones, si) {
  if (!canciones.length) return;
  const antes = canciones.map((c) => [c.id, esFavorita(c)]);
  // Se ve al instante; si Go no pudo guardar, se vuelve atrás.
  for (const c of canciones) { marcadas.set(c.id, si); pintar(c.id, si, true); }
  try {
    await llamar("musica.Servicio.MarcarFavoritas", canciones.map((c) => c.id), si);
    const que = canciones.length === 1 ? `«${canciones[0].titulo}»` : `${canciones.length} canciones`;
    window.dispatchEvent(new CustomEvent("favoritas", { detail: { si } })); // el Remoto actualiza el teléfono; la mascota gana comida
    avisar(si ? `${que} en Favoritas` : `${que} fuera de Favoritas`);
  } catch {
    for (const [id, era] of antes) { marcadas.set(id, era); pintar(id, era, false); }
    avisar("No se pudo guardar en Favoritas");
  }
}

export const alternarFavorita = (c) => marcarFavoritas([c], !esFavorita(c));

// Opción de menú. Con una canción (`cancion`) dice lo que corresponde según esté o no;
// con un disco o una lista entera, siempre agrega.
export function opcionFavorita(obtener, cancion) {
  const si = cancion ? !esFavorita(cancion) : true;
  return { texto: titulo(!si), icono: iconos.corazon, accion: async () => marcarFavoritas(await obtener(), si) };
}

// En fase de captura y sin dejar pasar el clic: la fila que contiene al corazón no debe sonar.
document.addEventListener("click", (e) => {
  const b = e.target.closest?.("[data-fav]");
  if (!b) return;
  e.stopPropagation();
  const id = Number(b.dataset.fav);
  marcarFavoritas([{ id, titulo: b.dataset.titulo, favorita: b.classList.contains("lleno") }], !b.classList.contains("lleno"));
}, true);
