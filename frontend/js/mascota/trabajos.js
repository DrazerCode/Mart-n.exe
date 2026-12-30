// trabajos.js: las tareas de fondo que la mascota acompaña, cada una con su animación y sus frases.
// Una tarea nueva se agrega en TAREAS. leer(datos) recibe lo que avisa Go y devuelve { va, total }, o
// null si no está andando. Sin pantalla ni Go: se prueba con node --test. Las escucha tareas.js.
import { cuantos } from "../formato.js";

const dondeVa = (e, va) => (e.andando && e.total ? { va, total: e.total } : null);
let habia = 0; // cuántas canciones había por medir al empezar: Go solo dice cuántas quedan

export const TAREAS = {
  agregar: {
    nombre: "Agregando música", anim: "ordena", evento: "musica:agregar-avance", ir: "#/musica/agregar", callada: 5 * 60_000,
    frases: ["Llegó un cargamento.", "Esta va en el estante de arriba.", "Queda la última caja."],
    leer: (e) => (e.id ? { va: Math.round(e.avance * 100), total: 100, enPorcentaje: true } : null),
  },
  letras: {
    nombre: "Buscando letras", anim: "busca", evento: "musica:letras", ir: "#/ajustes",
    frases: ["Escarbo por aquí…", "Esta la tenía en la punta de la lengua.", "Casi termino."],
    leer: (e) => dondeVa(e, e.hechas),
    logro: (e) => (e.encontradas ? `¡Encontré ${cuantos(e.encontradas, "letra", "letras")}!` : ""),
  },
  portadas: {
    nombre: "Mejorando carátulas", anim: "pinta", evento: "musica:portadas", ir: "#/musica/metadatos/automatico",
    frases: ["Le doy el primer brochazo.", "Este morado queda bien.", "Una más y cuelgo todo."],
    leer: (e) => dondeVa(e, e.hechos),
    logro: (e) => (e.mejoradas ? `¡${cuantos(e.mejoradas, "disco", "discos")} con carátula nueva!` : ""),
  },
  arreglo: {
    nombre: "Revisando datos", anim: "lupa", evento: "musica:arreglo", ir: "#/musica/metadatos/automatico",
    frases: ["Aquí dice 2040. No creo.", "Dos artistas con el mismo nombre…", "Me falta poco."],
    leer: (e) => dondeVa(e, e.hechos),
    logro: (e) => (e.cambio ? "¡Terminé de revisar los datos!" : ""),
  },
  volumen: {
    nombre: "Nivelando el volumen", anim: "escucha", evento: "musica:volumen", ir: "#/musica/sonido", callada: 5 * 60_000,
    frases: ["Shh, estoy escuchando.", "Esta venía muy fuerte.", "Suena parejito."],
    leer: (e) => {
      if (!e.pendientes) { habia = 0; return null; }
      habia = Math.max(habia, e.pendientes);
      return { va: habia - e.pendientes, total: habia };
    },
  },
  acordes: {
    nombre: "Sacando acordes", anim: "escucha", evento: "musica:acordes", ir: "#/musica/ensayo/cancionero",
    frases: ["Shh, estoy escuchando.", "Eso sonó a sol mayor.", "Ya casi la saco entera."],
    leer: (e) => dondeVa(e, e.hechas),
  },
};

// Lo que cambia al llegar un aviso. andando: { id: { va, total, enPorcentaje } }. Sin pantalla ni Go.
export function alAvisar(andando, id, datos) {
  const t = TAREAS[id], va = t.leer(datos), estaba = id in andando, sigue = { ...andando };
  delete sigue[id];
  if (va) return { andando: { ...sigue, [id]: va }, fin: null };
  return { andando: sigue, fin: estaba ? { id, texto: (!datos.problema && t.logro?.(datos)) || "", problema: Boolean(datos.problema) } : null };
}
// Se listan en el orden de TAREAS. La frase cambia al tercio y a los dos tercios.
export const comoLista = (andando) => Object.keys(TAREAS).filter((id) => andando[id]).map((id) => {
  const { nombre, anim, frases, ir } = TAREAS[id], x = andando[id];
  return { id, nombre, anim, ir, ...x, frase: frases[Math.min(2, Math.floor((3 * x.va) / x.total))] };
});
// Qué se ve en esta vuelta del reloj. Con música, una de cada cuatro es de trabajo y el resto baila.
export function turnoDe(lista, vuelta, suena) {
  if (!lista.length) return { trabaja: "", descansa: false };
  return { trabaja: lista[Math.floor(vuelta / (suena ? 4 : 1)) % lista.length].anim, descansa: suena && vuelta % 4 !== 0 };
}
