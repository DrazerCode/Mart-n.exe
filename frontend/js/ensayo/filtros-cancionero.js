// filtros-cancionero.js: qué canciones del Cancionero se ven (v0.10). Sin pantalla: se prueba sola.
//
// Los acordes se comparan como suenan con el tono elegido y sin la cejilla puesta: con
// «Solo estos» salen las canciones que se tocan con las posturas que Martin escribió.
import { leerAcorde } from "./acordes.js";
import { transponer, transponerTono } from "./cancion.js";

export const SIN_FILTROS = { artista: "", genero: "", tono: "", acordes: "", modo: "todos" };

const plano = (s) => String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
const claveDe = (nombre) => { const a = leerAcorde(nombre); return a && `${a.raiz}|${a.tipo}`; }; // el bajo da igual
const tonoDe = (h) => transponerTono(h.tono, h.transporte);

// «Am, F C/G» → claves; lo que no se entiende (a medio escribir) no cuenta.
export const leerPedidos = (texto) => String(texto || "").split(/[\s,·-]+/).filter(Boolean).map(claveDe).filter(Boolean);

export function filtrar(hojas, { busca = "", grupo = "todas", artista = "", genero = "", tono = "", acordes = "", modo = "todos" } = {}) {
  const palabras = plano(busca).split(/\s+/).filter(Boolean);
  const pedidos = leerPedidos(acordes);
  return hojas.filter((h) => {
    if (grupo !== "todas" && !h.cancioneros.includes(grupo)) return false;
    if (artista && h.artista !== artista) return false;
    if (genero && h.genero !== genero) return false;
    if (tono && tonoDe(h) !== tono) return false;
    if (palabras.length) {
      const donde = plano(`${h.titulo} ${h.artista}`);
      if (!palabras.every((p) => donde.includes(p))) return false;
    }
    if (pedidos.length) {
      const posturas = new Set(h.acordes.map((a) => claveDe(transponer(a, h.transporte - h.cejilla))).filter(Boolean));
      if (!posturas.size) return false;
      if (modo === "solo" ? [...posturas].some((p) => !pedidos.includes(p)) : pedidos.some((p) => !posturas.has(p))) return false;
    }
    return true;
  }).sort((a, b) => a.titulo.localeCompare(b.titulo, "es") || a.id - b.id);
}

export function valoresDe(hojas) {
  const distintos = (f) => [...new Set(hojas.map(f).filter(Boolean))].sort((a, b) => a.localeCompare(b, "es"));
  return { artistas: distintos((h) => h.artista), generos: distintos((h) => h.genero), tonos: distintos(tonoDe) };
}
export const cuantosFiltros = (f) => ["artista", "genero", "tono"].filter((k) => f[k]).length + (leerPedidos(f.acordes).length ? 1 : 0);
