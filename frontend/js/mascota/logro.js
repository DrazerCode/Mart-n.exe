// logro.js: el aviso de «Logro obtenido», sobre la barra de reproducción: un accesorio, con
// «Ponérselo», una mascota secreta o una medalla con su premio. Se muestra de a uno.
import { avisar } from "../aviso.js";
import { ir } from "../rutas.js";
import { cuantos, numero } from "../formato.js";
import { ACCESORIOS, LOGROS, NOMBRES } from "./catalogo.js";
import { htmlDibujo } from "./dibujo.js";
import { gesticular } from "./mascota.js";
import { etapaDe, vestir } from "./reglas.js";
import { aspecto, hacer, vida } from "./vida.js";
import { abrirAlbum, abrirPestana } from "../paginas/mascota.js";
import { verConsola, verVitrina } from "../paginas/vitrina.js";
import { EPOCAS } from "../videojuegos/epocas.js";
import { META, META_ACCESORIO, META_ESPECIAL, accesorioDe, htmlAccesorio, htmlConsola, htmlSuelta, vitrinaDelAdorno } from "../videojuegos/vitrina.js";

const DURA = 8_000;
let caja = null, reloj = 0, alCerrar = () => {};
export const hayLogro = () => Boolean(caja);
function cerrar() {
  clearTimeout(reloj);
  caja?.remove();
  caja = null;
  alCerrar();
}

function mostrar({ dibujo, titulo, nombre, texto, boton, accion }, despues) {
  alCerrar = despues;
  caja = document.createElement("div");
  caja.className = "logro";
  caja.setAttribute("role", "status");
  caja.innerHTML = `<span class="logro-foto">${dibujo}</span>
    <span class="logro-texto"><b>${titulo}</b><strong>${nombre}</strong><small>${texto}</small></span>
    <button>${boton}</button>`;
  caja.querySelector("button").onclick = () => { accion(); cerrar(); };
  document.querySelector(".columna").append(caja);
  gesticular("celebra", 2600);
  const partir = () => { clearTimeout(reloj); reloj = setTimeout(cerrar, DURA); };
  caja.onmouseenter = () => clearTimeout(reloj);
  caja.onmouseleave = partir;
  partir();
}

// despues() se llama al cerrarse, por si hay otro esperando.
export function mostrarLogro(nuevos, despues) {
  const [uno] = nuevos, solo = nuevos.length === 1, adulta = etapaDe(vida.estado.vida.dia) === "adulto";
  const a = ACCESORIOS[uno], ahora = aspecto();
  // Las crías todavía no se visten: el accesorio se ve puesto en el dibujo de adulta.
  const conEl = { ...ahora, forma: adulta ? ahora.forma : "chucao", ropa: Object.fromEntries(nuevos.map((x) => [ACCESORIOS[x].sitio, x])) };
  mostrar({
    dibujo: htmlDibujo(vida.estado.vida.dia ? conEl : { ...conEl, quien: "maqui" }, "celebra"),
    titulo: "Logro obtenido", nombre: solo ? a.nombre : cuantos(nuevos.length, "accesorio", "accesorios"),
    texto: solo ? a.texto : nuevos.map((x) => ACCESORIOS[x].nombre).join(", "),
    boton: solo && adulta ? "Ponérselo" : "Ver",
    accion: () => {
      if (solo && adulta) {
        if (vida.estado.ropa[a.sitio] !== uno) hacer(vestir, uno);
        return gesticular("carino", 2600);
      }
      abrirPestana("accesorios");
      ir("#/mascota");
    },
  }, despues);
}
export const mostrarSecreta = (quien, { texto }, despues) => mostrar({
  dibujo: htmlDibujo({ quien, forma: "chucao" }, "celebra"),
  titulo: "Mascota secreta", nombre: NOMBRES[quien], texto: `${texto}. Viene en el próximo huevo.`, boton: "Ver",
  accion: () => { abrirAlbum(quien); ir("#/mascota"); },
}, despues);

// Uno o varios niveles de los logros. Los premios se dicen juntos.
export function mostrarMedallas({ ganados, raciones }, despues) {
  const distintos = [...new Set(ganados.map((g) => g.id))], solo = distintos.length === 1;
  const { id, meta } = ganados.at(-1); // si es uno solo con dos niveles de una vez, se dice el más alto
  const doradas = ganados.filter((g) => g.nivel === LOGROS[g.id].metas.length - 1).length;
  const premio = [raciones && `+${cuantos(raciones, "ración", "raciones")}`, doradas && cuantos(doradas, "medalla dorada", "medallas doradas")].filter(Boolean).join(" y ");
  mostrar({
    dibujo: htmlDibujo(aspecto(), "celebra"),
    titulo: "Logro obtenido", nombre: solo ? LOGROS[id].nombre : cuantos(distintos.length, "logro", "logros"),
    texto: `${solo ? `${numero(meta)} ${LOGROS[id].que}` : distintos.map((x) => LOGROS[x].nombre).join(", ")}. ${premio}`,
    boton: "Ver", accion: () => { abrirPestana("logros"); ir("#/mascota"); },
  }, despues);
}

// Lo que se gana en la Vitrina de Videojuegos (videojuegos/premio.js), de a uno.
const PREMIOS = {
  consola: ({ id, nombre }) => ({ dibujo: htmlConsola(id, "chica"), titulo: "Consola para tu vitrina", nombre, texto: cuantos(META, "juego terminado", "juegos terminados") }),
  accesorio: ({ id, nombre }) => ({ dibujo: htmlAccesorio(id, true), titulo: "Accesorio para tu vitrina", nombre: accesorioDe(id).nombre, texto: `${nombre}, ${cuantos(META_ACCESORIO, "juego terminado", "juegos terminados")}` }),
  especial: ({ id, nombre }) => ({ dibujo: htmlConsola(id, "chica", META_ESPECIAL), titulo: "Edición especial", nombre, texto: cuantos(META_ESPECIAL, "juego terminado", "juegos terminados") }),
  adorno: (_, a) => ({ dibujo: htmlSuelta(a), titulo: "Adorno para tu vitrina", nombre: a.nombre, texto: a.epoca ? `${a.meta} juegos terminados, ${EPOCAS[a.epoca]}` : `${cuantos(a.meta, "juego terminado", "juegos terminados")} en total` }),
};
export function mostrarPremios(consola, [uno, ...otros]) {
  if (!uno) return;
  const p = PREMIOS[uno.que](consola, uno.adorno);
  if (hayLogro()) return avisar(`${p.titulo}: ${p.nombre}`); // hay otro logro a la vista
  mostrar({ ...p, boton: "Ver", accion: () => { if (uno.que === "adorno") verVitrina(vitrinaDelAdorno(uno.adorno)); else verConsola(consola.id); ir("#/videojuegos/vitrina"); } }, () => mostrarPremios(consola, otros));
}
