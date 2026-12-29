// marcas.js: palabras propias para agrupar canciones («Anime», «En vivo»). En Go, una marca es un
// tipo de lista (internal/biblioteca/marcas.go).
//
//   marcasDe(c)            → los nombres de las marcas de la canción c
//   htmlMarcas(c, menos)   → sus etiquetitas, para poner junto al título (menos: una que no se muestra)
//   opcionMarcas(...)      → «Marcas…» para los menús de clic derecho (una canción, un disco, una lista)
//   crearMarcaCon(cs)      → pide un nombre y se la pone a esas canciones
//   refrescarMarcas()      → hay que llamarla después de cualquier cambio de marcas: repinta las
//                            etiquetitas de toda la pantalla y avisa con el evento «marcas»
import { llamar, escuchar } from "./go.js";
import { iconos } from "./iconos.js";
import { texto, numero } from "./formato.js";
import { avisar, menuEn, pedirTexto } from "./aviso.js";

// Las marcas al día. Mandan sobre c.marcas, porque la cola y las tablas guardan copias de la
// canción que pueden ser de antes del cambio. null = nada ha cambiado todavía en esta sesión.
let alDia = null; // id → [nombres]

export const marcasDe = (c) => (alDia ? alDia[c.id] : c.marcas) || [];

const chips = (nombres, menos) => nombres.filter((n) => n !== menos).map((n) => `<span class="chip-marca">${texto(n)}</span>`).join("");

export const htmlMarcas = (c, menos = "") => `<span data-marcas="${c.id}" data-menos="${texto(menos)}">${chips(marcasDe(c), menos)}</span>`;

export async function refrescarMarcas() {
  const primera = !alDia;
  try { alDia = (await llamar("musica.Servicio.MarcasPorCancion")) || {}; } catch { return; }
  document.querySelectorAll("[data-marcas]").forEach((e) => { e.innerHTML = chips(alDia[e.dataset.marcas] || [], e.dataset.menos); });
  window.dispatchEvent(new CustomEvent("marcas"));
  // Desde ahora hay que seguir también los cambios de la Colección (un archivo que se movió, por ejemplo).
  if (primera) escuchar("musica:cambio", refrescarMarcas);
}

const ids = (canciones) => canciones.map((c) => (typeof c === "object" ? c.id : c));

export const opcionMarcas = (obtener, nombre) => ({ texto: "Marcas…", icono: iconos.marca, accion: (donde) => elegirMarca(donde, obtener, nombre) });

// Segundo menú, en el mismo lugar. ✓ = la tienen todas; elegirla se la quita.
async function elegirMarca(donde, obtener, nombre) {
  const canciones = await obtener();
  if (!canciones.length) return;
  const marcas = await llamar("musica.Servicio.MarcasDe", ids(canciones)).catch(() => []);
  const n = canciones.length;
  menuEn(donde, [
    { texto: "Nueva marca…", icono: iconos.mas, accion: () => crearMarcaCon(canciones) },
    ...(marcas.length ? ["-"] : []),
    ...marcas.map((m) => ({
      texto: m.nombre,
      icono: iconos.marca,
      marca: m.puestas >= n,
      detalle: m.puestas >= n ? "" : m.puestas ? `${numero(m.puestas)} de ${numero(n)}` : numero(m.canciones),
      accion: () => poner(m, canciones, nombre, m.puestas < n),
    })),
  ]);
}

async function poner(m, canciones, nombre, si) {
  try {
    await llamar(`musica.Servicio.${si ? "AgregarALista" : "QuitarDeLista"}`, m.id, ids(canciones));
    avisar(`${nombre} ${si ? "con" : "sin"} la marca «${m.nombre}»`);
  } catch { avisar("No se pudo guardar la marca"); }
  refrescarMarcas();
}

// Devuelve el id de la marca (o null si se canceló). Si ya hay una con ese nombre, usa esa.
export async function crearMarcaCon(canciones) {
  const nombre = await pedirTexto({ titulo: "Nueva marca", boton: "Crear" });
  if (!nombre) return null;
  try {
    const antes = await llamar("musica.Servicio.MarcasDe", []).catch(() => []);
    const id = await llamar("musica.Servicio.CrearMarca", nombre, ids(canciones));
    const n = canciones.length;
    const ya = antes.find((m) => m.id === id);
    avisar(ya && !n ? `Ya tenías la marca «${ya.nombre}»` : n ? `Marca «${nombre}» en ${numero(n)} ${n === 1 ? "canción" : "canciones"}` : `Marca «${nombre}» creada`);
    refrescarMarcas();
    return id;
  } catch {
    avisar("No se pudo crear la marca");
    return null;
  }
}
