// menu.js: lo que ofrece la mascota al tocarla. Son tres opciones, según dónde esté Martin.
import { llamar } from "../go.js";
import { iconos } from "../iconos.js";
import { ir, leerRuta } from "../rutas.js";
import { reproductor } from "../motor-audio/reproductor.js";
import { elegirDisco } from "../motor-audio/continuar.js";
import { abrirHoja } from "../ensayo/abrir-cancionero.js";
import { opcionKaraoke } from "../coleccion/preparar-karaoke.js";
import { tocarDisco } from "./fuentes.js";
import { abrirPlato } from "../paginas/mascota.js";
import { vida } from "./vida.js";

const MUSICA = "musica.Servicio.";
const alAzar = (lista) => lista[Math.floor(Math.random() * lista.length)];

// decir(texto, gesto): lo que responde la mascota.
export function opcionesDe(decir) {
  const { area, seccion, detalle } = leerRuta();
  if (area === "musica" && seccion === "ensayo") return enEnsayo(decir);
  if (area === "musica" && seccion === "coleccion" && /^\d+$/.test(detalle)) return enDisco(Number(detalle), decir);
  return enInicio(decir);
}

const enInicio = (decir) => [
  { texto: "Sorpréndeme", icono: iconos.dado, accion: async () => {
    // Una que sonó mucho y hace tiempo que no; si no hay, cualquiera.
    const olvidada = alAzar((await llamar(`${MUSICA}Descubrir`, 0)).olvidadas || []);
    const c = olvidada || alAzar(await llamar(`${MUSICA}TodasLasCanciones`));
    if (!c) return decir("Todavía no hay música aquí.", "duda");
    reproductor.reproducir([c]);
    decir(olvidada ? `Va «${c.titulo}», que hace rato no suena.` : `Va «${c.titulo}».`, "celebra");
  } },
  { texto: "Qué hay de nuevo", icono: iconos.descubridor, accion: () => ir("#/musica/descubridor") },
  darleDeComer(decir),
];
const darleDeComer = (decir) => ({ texto: "Darle de comer", icono: iconos.corazon, accion: () => {
  if (vida.estado.vida.dia < 1) return decir("Todavía es un huevo.", "quieto");
  abrirPlato();
  ir("#/mascota");
} });

const enDisco = (id, decir) => [
  { texto: "Poner algo parecido", icono: iconos.reproducir, accion: async () => {
    const discos = await llamar(`${MUSICA}Discos`);
    const este = discos.find((d) => d.id === id);
    const d = elegirDisco(discos, este && { ...este, discoId: id });
    if (!d) return decir("No encontré otro parecido.", "duda");
    await tocarDisco(d);
    decir(`Va «${d.titulo}», de ${d.artista}.`, "celebra");
  } },
  { ...opcionKaraoke(() => llamar(`${MUSICA}Canciones`, id), "El disco") },
  { texto: "Revisar sus datos", icono: iconos.editar, accion: () => ir(`#/musica/metadatos/${id}`) },
];

const enEnsayo = (decir) => [
  { texto: "Afinar", icono: iconos.ensayo, accion: () => ir("#/musica/ensayo/afinador") },
  { texto: "Metrónomo", icono: iconos.metronomo, accion: () => ir("#/musica/ensayo/metronomo") },
  { texto: "La que más ensayas", icono: iconos.letra, accion: async () => {
    const h = ((await llamar(`${MUSICA}Inicio`)).masEnsayadas || [])[0];
    if (!h) return decir("Aún no ensayas ninguna este mes.", "duda");
    abrirHoja(h.hoja);
    decir(`Dale, «${h.titulo}».`, "celebra");
  } },
];
