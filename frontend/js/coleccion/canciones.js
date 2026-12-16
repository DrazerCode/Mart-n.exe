// canciones.js: la tabla de canciones de un disco («Ver canciones» y la lista filtrada).
//
// Columnas: #, Canción, Letra, Acordes, Escuchas, Dur. Letra y Acordes se ven
// tenues cuando faltan (llegarán con Metadatos, Karaoke y Cancionero).
// Los encabezados ordenan con el ciclo de 3 toques (orden-columnas.js).
// Clic en una fila: suena el disco desde ahí, en el orden que se ve.
import { texto, numero } from "../formato.js";
import { iconos } from "../iconos.js";
import { reproductor } from "../motor-audio/reproductor.js";
import { crearOrden } from "../orden-columnas.js";

export const reloj = (ms) => {
  const s = Math.round((ms || 0) / 1000);
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), seg = String(s % 60).padStart(2, "0");
  return h ? `${h}:${String(m).padStart(2, "0")}:${seg}` : `${m}:${seg}`;
};

// Cada canción lleva los datos del disco que necesita el reproductor.
export const paraReproducir = (canciones, disco) => canciones.map((c) => ({ ...c, disco: disco.titulo, portada: disco.portada }));

// Dibuja la tabla en `caja`. Devuelve una función para limpiar al salir.
export function tablaCanciones(caja, disco, canciones) {
  const lista = paraReproducir(canciones, disco);
  const orden = crearOrden(lista, {
    pista: (c) => c.numDisco * 1000 + c.pista,
    titulo: (c) => c.titulo,
    escuchas: (c) => c.escuchas,
    duracion: (c) => c.duracionMs,
  });

  const pintar = () => {
    const filas = orden.filas();
    const sonando = reproductor.actual?.id;
    caja.innerHTML = `
      <div class="fila encabezados">
        ${orden.encabezado("pista", "#", "num")}${orden.encabezado("titulo", "Canción")}
        <span class="col-fija">Letra</span><span class="col-fija">Acordes</span>
        ${orden.encabezado("escuchas", "Escuchas", "centro")}${orden.encabezado("duracion", "Dur.", "der")}<span></span>
      </div>
      ${filas.map((c, i) => `
        <div class="fila ${c.id === sonando ? "sonando" : ""}" data-i="${i}">
          <span class="num">${c.id === sonando ? iconos.volumen : c.pista || "·"}</span>
          <span class="titulo-cancion">${texto(c.titulo)}${c.artista !== disco.artista ? `<small>${texto(c.artista)}</small>` : ""}</span>
          <span class="col-fija ${c.tieneLetra ? "" : "falta"}" title="${c.tieneLetra ? "Tiene letra" : "Sin letra"}">${iconos.letra}</span>
          <span class="col-fija ${c.tieneAcordes ? "" : "falta"}" title="${c.tieneAcordes ? "Tiene acordes" : "Sin acordes"}">${iconos.acordes}</span>
          <span class="centro apagado mono">${numero(c.escuchas)}</span>
          <span class="der apagado mono">${reloj(c.duracionMs)}</span>
          <span class="acciones">
            <button class="br-boton chico" data-accion="siguiente" title="Reproducir a continuación">${iconos.aContinuacion}</button>
            <button class="br-boton chico" data-accion="final" title="Agregar al final de la cola">${iconos.alFinal}</button>
          </span>
        </div>`).join("")}`;
    orden.activar(caja, pintar);
    caja.querySelectorAll(".fila[data-i]").forEach((f) => {
      f.onclick = (e) => {
        const c = filas[Number(f.dataset.i)];
        const accion = e.target.closest("[data-accion]")?.dataset.accion;
        if (accion === "siguiente") reproductor.reproducirAContinuacion([c]);
        else if (accion === "final") reproductor.agregarAlFinal([c]);
        else reproductor.reproducir(filas, Number(f.dataset.i));
      };
    });
  };
  pintar();
  reproductor.addEventListener("cambio", pintar);
  return {
    filas: () => orden.filas(),
    quitar: () => reproductor.removeEventListener("cambio", pintar),
  };
}
