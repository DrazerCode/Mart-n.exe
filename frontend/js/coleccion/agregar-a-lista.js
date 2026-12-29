// agregar-a-lista.js: las opciones «Agregar a Favoritas», «Agregar a Pendientes», «Agregar a lista…» y «Marcas…» que
// aparecen en todos los menús de clic derecho (canciones, discos, historial, inicio).
//
//   menuContextual(e, [...otras, ...opcionesDeListas(() => canciones, "«Quillay»")])
//
// obtener: función que devuelve (o promete) las canciones; así un disco solo pide sus
// canciones a Go si de verdad se elige la opción.
// cancion (opcional): si es una sola, para que «Favoritas» diga agregar o quitar.
import { llamar } from "../go.js";
import { iconos } from "../iconos.js";
import { opcionFavorita } from "../favoritos.js";
import { opcionMarcas } from "../marcas.js";
import { avisar, menuEn, pedirTexto } from "../aviso.js";

const ids = (canciones) => canciones.map((c) => (typeof c === "object" ? c.id : c));

export function opcionesDeListas(obtener, nombre, cancion = null) {
  return [
    "-",
    opcionFavorita(obtener, cancion),
    { texto: "Agregar a Pendientes", icono: iconos.pendiente, accion: () => agregarAPendientes(obtener, nombre) },
    { texto: "Agregar a lista…", icono: iconos.lista, accion: (donde) => elegirLista(donde, obtener, nombre) },
    opcionMarcas(obtener, nombre),
  ];
}

export async function agregarAPendientes(obtener, nombre) {
  const listas = await llamar("musica.Servicio.Listas");
  const p = listas.find((l) => l.tipo === "pendientes");
  if (p) agregar(p, obtener, nombre);
}

// Segundo menú, en el mismo lugar: «Nueva lista…» y las listas manuales.
// Con una sola canción, las listas que ya la tienen llevan ✓.
async function elegirLista(donde, obtener, nombre) {
  const [listas, canciones] = await Promise.all([llamar("musica.Servicio.Listas"), obtener()]);
  const dentro = canciones.length === 1
    ? new Set(await llamar("musica.Servicio.ListasDeCancion", ids(canciones)[0]).catch(() => []))
    : new Set();
  const elegibles = listas.filter((l) => l.tipo === "manual" || l.tipo === "pendientes"); // Favoritas y las marcas tienen su propia opción
  menuEn(donde, [
    { texto: "Nueva lista…", icono: iconos.mas, accion: () => crearListaCon(canciones) },
    ...(elegibles.length ? ["-"] : []),
    ...elegibles.map((l) => ({
      texto: l.nombre,
      icono: l.tipo === "pendientes" ? iconos.pendiente : iconos.lista,
      marca: dentro.has(l.id),
      detalle: dentro.has(l.id) ? "" : String(l.canciones),
      accion: () => agregar(l, () => canciones, nombre),
    })),
  ]);
}

async function agregar(lista, obtener, nombre) {
  const canciones = await obtener();
  if (!canciones.length) return;
  const n = await llamar("musica.Servicio.AgregarALista", lista.id, ids(canciones));
  if (n === 0) avisar(canciones.length === 1 ? `Ya estaba en «${lista.nombre}»` : `Ya estaban todas en «${lista.nombre}»`);
  else if (canciones.length === 1) avisar(`${nombre} agregada a «${lista.nombre}»`);
  else avisar(`${n} ${n === 1 ? "canción agregada" : "canciones agregadas"} a «${lista.nombre}»`);
}

// Pide un nombre y crea una lista con esas canciones. Devuelve el id (o null si se canceló).
export async function crearListaCon(canciones, nombrePropuesto = "") {
  const nombre = await pedirTexto({ titulo: "Nueva lista", valor: nombrePropuesto, boton: "Crear" });
  if (!nombre) return null;
  const id = await llamar("musica.Servicio.CrearLista", nombre, ids(canciones));
  const n = canciones.length;
  avisar(n ? `Lista «${nombre}» creada con ${n} ${n === 1 ? "canción" : "canciones"}` : `Lista «${nombre}» creada`);
  return id;
}
