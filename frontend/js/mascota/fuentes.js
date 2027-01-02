// fuentes.js: lo que la mascota mira para avisar, y lo que hace el botón de cada aviso.
// Cada fuente devuelve { texto, boton, hacer, gesto, alDecir } o null si no hay nada que decir.
// Una fuente nueva se agrega aquí y sus días de descanso en avisos.js.
import { llamar } from "../go.js";
import { cuantos } from "../formato.js";
import { ir } from "../rutas.js";
import { reproductor } from "../motor-audio/reproductor.js";
import { paraReproducir } from "../coleccion/canciones.js";
import { esFavorita, marcarFavoritas } from "../favoritos.js";
import { verPorTraducir } from "../paginas/catalogo.js";
import { cupoDeepL, haceCuanto } from "./avisos.js";
import { recienTerminado } from "../coleccion/periodos.js";
import { abrirRecital } from "../presentacion/recital.js";

const MUSICA = "musica.Servicio.";
const CUPO = "deepl.cupo", CADA_CUPO = 6 * 3600_000; // cada cuánto se le pregunta a DeepL
const VECES_FAVORITA = 10; // en los últimos 30 días

export async function tocarDisco(disco) {
  const canciones = await llamar(`${MUSICA}Canciones`, disco.id);
  if (canciones.length) reproductor.reproducir(paraReproducir(canciones, disco));
}

export const discoOlvidado = async (vuelta = 0) =>
  ((await llamar(`${MUSICA}Descubrir`, vuelta)).redescubre || [])[0] || null;

const RESUMEN = "presentacion.avisada", MINIMO_RESUMEN = 30; // escuchas: con menos no hay mucho que contar

export const FUENTES = {
  // En enero, el año que terminó; en julio, el semestre. Se ofrece una sola vez.
  async resumen() {
    const p = recienTerminado();
    if (!p || localStorage.getItem(RESUMEN) === p.nombre) return null;
    if ((await llamar(`${MUSICA}LoMasEscuchado`, p.desde, p.hasta)).escuchas < MINIMO_RESUMEN) return null;
    return {
      texto: p.tipo === "anio" ? `Tu ${p.nombre} en música está listo.` : "Tu semestre en música está listo.", boton: "Ver", gesto: "celebra",
      alDecir: () => localStorage.setItem(RESUMEN, p.nombre), hacer: () => abrirRecital(p),
    };
  },
  async descubridor() {
    const n = (await llamar(`${MUSICA}MusicaNueva`)).hoy?.filter((d) => !d.estado && !d.tengo).length;
    return n ? { texto: `Hoy hay ${cuantos(n, "canción nueva", "canciones nuevas")} para ti.`, boton: "Ver", hacer: () => ir("#/musica/descubridor") } : null;
  },
  async favorita() {
    const c = ((await llamar(`${MUSICA}Inicio`)).masEscuchadas || []).find((x) => x.veces >= VECES_FAVORITA && !esFavorita(x));
    return c ? { texto: `«${c.titulo}» sonó ${c.veces} veces este mes.`, boton: "A favoritas", gesto: "carino", hacer: () => marcarFavoritas([c], true) } : null;
  },
  async olvidado() {
    if (reproductor.sonando) return null; // no se interrumpe lo que suena
    const d = await discoOlvidado();
    if (!d) return null;
    const texto = d.ultimaVez ? `Hace ${haceCuanto(d.ultimaVez, Date.now())} que no suena «${d.titulo}».` : `«${d.titulo}» nunca ha sonado aquí.`;
    return { texto, boton: "Escuchar", hacer: () => tocarDisco(d) };
  },
  async revisar() {
    const n = (await llamar(`${MUSICA}Arreglos`)).revisar?.length;
    return n ? { texto: `${n === 1 ? "Quedó" : "Quedaron"} ${cuantos(n, "disco", "discos")} con dudas.`, boton: "Revisar", gesto: "duda", hacer: () => ir("#/musica/metadatos/automatico") } : null;
  },
  async pendientes() {
    if (reproductor.sonando) return null;
    const l = (await llamar(`${MUSICA}Listas`)).find((x) => x.tipo === "pendientes");
    if (!l?.canciones) return null;
    return {
      texto: `Tienes ${cuantos(l.canciones, "pendiente", "pendientes")} por escuchar.`, boton: "Escuchar",
      hacer: async () => reproductor.reproducir(await llamar(`${MUSICA}CancionesDeLista`, l.id)),
    };
  },
  // Solo si la búsqueda automática está apagada: encendida, ya las busca sola.
  async letras() {
    if ((await llamar(`${MUSICA}EstadoLetras`)).activo) return null;
    const n = (await llamar(`${MUSICA}TodasLasCanciones`)).filter((c) => !c.tieneLetra).length;
    return n ? { texto: `A ${cuantos(n, "canción", "canciones")} ${n === 1 ? "le" : "les"} falta la letra.`, boton: "Buscarlas", hacer: () => llamar(`${MUSICA}PonerLetrasAutomaticas`, true) } : null;
  },
  // Un mes nuevo en DeepL: se pueden seguir traduciendo los logros de los juegos. Una vez por mes.
  async traducir() {
    const { faltan } = await llamar("videojuegos.Servicio.Traducciones");
    if (!faltan) return null;
    let antes = null;
    try { antes = JSON.parse(localStorage.getItem(CUPO)); } catch {}
    if (!antes?.renovado) {
      if (Math.abs(Date.now() - (antes?.mirado || 0)) < CADA_CUPO) return null;
      const d = await llamar(`${MUSICA}EstadoDeepL`);
      if (!d.clave || d.problema) return null;
      antes = cupoDeepL(antes, d.usados);
    }
    const anotar = (renovado) => localStorage.setItem(CUPO, JSON.stringify({ usados: antes.usados, renovado, mirado: Date.now() }));
    anotar(antes.renovado); // sigue pendiente hasta que se diga
    return antes.renovado ? { texto: `DeepL renovó sus caracteres. ${faltan === 1 ? "Queda" : "Quedan"} ${cuantos(faltan, "juego", "juegos")} con logros en inglés.`, boton: "Ver", alDecir: () => anotar(false), hacer: () => { verPorTraducir(); ir("#/videojuegos/catalogo"); } } : null;
  },
};
