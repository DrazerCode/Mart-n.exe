// canciones.js: la tabla de canciones de un disco («Ver canciones» y la lista filtrada).
//
// Columnas: #, Canción, Estrellas, corazón (Favoritas), Letra, Acordes, Escuchas, Dur. Letra y Acordes se ven
// tenues cuando faltan (llegarán con Metadatos, Karaoke y Cancionero).
// Los encabezados ordenan con el ciclo de 3 toques (orden-columnas.js).
// Clic en una fila: suena el disco desde ahí, en el orden que se ve.
import { opcionKaraoke } from "./preparar-karaoke.js";
import { opcionEditarCancion } from "./editar-cancion.js";
import { texto, numero } from "../formato.js";
import { iconos } from "../iconos.js";
import { reproductor } from "../motor-audio/reproductor.js";
import { crearOrden } from "../orden-columnas.js";
import { confirmar, menuContextual } from "../aviso.js";
import { eliminarCancion, opcionEliminar } from "./eliminar.js";
import { opcionesDeListas } from "./agregar-a-lista.js";
import { abrirEnCancionero } from "../ensayo/abrir-cancionero.js";
import { htmlCorazon } from "../favoritos.js";
import { htmlMarcas } from "../marcas.js";
import { htmlEstrellas, conectarEstrellas, alCalificar, actualizarCalificacion } from "../estrellas.js";

export const reloj = (ms) => {
  const s = Math.round((ms || 0) / 1000);
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), seg = String(s % 60).padStart(2, "0");
  return h ? `${h}:${String(m).padStart(2, "0")}:${seg}` : `${m}:${seg}`;
};

// Cada canción lleva los datos del disco que necesita el reproductor.
export const paraReproducir = (canciones, disco) => canciones.map((c) => ({ ...c, discoId: disco.id, disco: disco.titulo, portada: disco.portada, color: disco.color, genero: disco.genero }));

// Dibuja la tabla en `caja`. Devuelve una función para limpiar al salir.
export function tablaCanciones(caja, disco, canciones) {
  const lista = paraReproducir(canciones, disco);
  const orden = crearOrden(lista, {
    pista: (c) => c.numDisco * 1000 + c.pista,
    titulo: (c) => c.titulo,
    estrellas: (c) => c.calificacion,
    escuchas: (c) => c.escuchas,
    duracion: (c) => c.duracionMs,
  });

  const pintar = () => {
    const filas = orden.filas();
    const sonando = reproductor.actual?.id;
    caja.innerHTML = `
      <div class="fila encabezados">
        ${orden.encabezado("pista", "#", "num")}${orden.encabezado("titulo", "Canción")}${orden.encabezado("estrellas", "Estrellas")}<span></span>
        <span class="col-fija">Letra</span><span class="col-fija">Acordes</span>
        ${orden.encabezado("escuchas", "Escuchas", "centro")}${orden.encabezado("duracion", "Dur.", "der")}<span></span>
      </div>
      ${filas.map((c, i) => `
        <div class="fila ${c.id === sonando ? "sonando" : ""}" data-i="${i}">
          <span class="num">${c.id === sonando ? iconos.volumen : c.pista || "·"}</span>
          <span class="titulo-cancion">${texto(c.titulo)}${c.flacId || c.flac ? ` <span class="marca-flac" title="${c.flacId ? "También en FLAC" : "FLAC"}">FLAC</span>` : ""}${htmlMarcas(c)}${c.artista !== disco.artista ? `<small>${texto(c.artista)}</small>` : ""}</span>
          ${htmlEstrellas(c)}
          ${htmlCorazon(c)}
          <span class="col-fija ${c.tieneLetra ? "" : "falta"}" title="${c.tieneLetra ? "Tiene letra" : "Sin letra"}">${iconos.letra}</span>
          <span class="col-fija ${c.tieneAcordes ? "" : "falta"}" title="${c.tieneAcordes ? "Tiene acordes" : "Sin acordes"}">${iconos.acordes}</span>
          <span class="centro apagado mono">${numero(c.escuchas)}</span>
          <span class="der apagado mono">${reloj(c.duracionMs)}</span>
          <span class="acciones">
            <button class="br-boton chico" data-accion="siguiente" title="Reproducir a continuación">${iconos.aContinuacion}</button>
            <button class="br-boton chico" data-accion="final" title="Agregar al final de la cola">${iconos.alFinal}</button>
            <button class="br-boton chico borra" data-accion="eliminar" title="Eliminar de la Colección">${iconos.borrar}</button>
          </span>
        </div>`).join("")}`;
    orden.activar(caja, pintar);
    conectarFilas(caja, filas);
  };
  pintar();
  reproductor.addEventListener("cambio", pintar);
  const dejar = alCalificar((id, n) => { if (actualizarCalificacion(lista, id, n)) pintar(); });
  return {
    filas: () => orden.filas(),
    quitar: () => { reproductor.removeEventListener("cambio", pintar); dejar(); },
  };
}

// Lista «Por canción» (Colección filtrada): canciones de varios discos juntas.
// Columnas: portada, Canción (y artista), Disco, Estrellas, corazón, Escuchas, Dur. Cada canción trae su disco
// (viene de TodasLasCanciones).
export function tablaPorCancion(caja, canciones) {
  const orden = crearOrden(canciones, {
    titulo: (c) => c.titulo,
    disco: (c) => c.disco,
    estrellas: (c) => c.calificacion,
    escuchas: (c) => c.escuchas,
    duracion: (c) => c.duracionMs,
  });
  const pintar = () => {
    const filas = orden.filas();
    const sonando = reproductor.actual?.id;
    caja.innerHTML = `
      <div class="fila encabezados por-cancion">
        <span></span>${orden.encabezado("titulo", "Canción")}${orden.encabezado("disco", "Disco")}${orden.encabezado("estrellas", "Estrellas")}<span></span>
        ${orden.encabezado("escuchas", "Escuchas", "centro")}${orden.encabezado("duracion", "Dur.", "der")}<span></span>
      </div>
      ${filas.length ? filas.map((c, i) => `
        <div class="fila por-cancion ${c.id === sonando ? "sonando" : ""}" data-i="${i}">
          <span class="num">${c.id === sonando ? iconos.volumen : `<span class="mini-portada chica">${c.portada ? `<img src="/medios/portada/${c.portada}/300" alt="" loading="lazy">` : ""}</span>`}</span>
          <span class="titulo-cancion">${texto(c.titulo)}${htmlMarcas(c)}<small>${texto(c.artista)}</small></span>
          <span class="titulo-cancion apagado">${texto(c.disco)}</span>
          ${htmlEstrellas(c)}
          ${htmlCorazon(c)}
          <span class="centro apagado mono">${numero(c.escuchas)}</span>
          <span class="der apagado mono">${reloj(c.duracionMs)}</span>
          <span class="acciones">
            <button class="br-boton chico" data-accion="siguiente" title="Reproducir a continuación">${iconos.aContinuacion}</button>
            <button class="br-boton chico" data-accion="final" title="Agregar al final de la cola">${iconos.alFinal}</button>
            <button class="br-boton chico borra" data-accion="eliminar" title="Eliminar de la Colección">${iconos.borrar}</button>
          </span>
        </div>`).join("") : `<p class="apagado vacio">Ninguna canción coincide.</p>`}`;
    orden.activar(caja, pintar);
    conectarFilas(caja, filas);
  };
  pintar();
  reproductor.addEventListener("cambio", pintar);
  const dejar = alCalificar((id, n) => { if (actualizarCalificacion(canciones, id, n)) pintar(); });
  return { filas: () => orden.filas(), quitar: () => { reproductor.removeEventListener("cambio", pintar); dejar(); } };
}

// Clic en una fila: suena la lista desde ahí. Botones y clic derecho: a continuación / al final.
function conectarFilas(caja, filas) {
  conectarEstrellas(caja);
  caja.querySelectorAll(".fila[data-i]").forEach((f) => {
    const c = filas[Number(f.dataset.i)];
    const aContinuacion = (boton) => { reproductor.reproducirAContinuacion([c]); confirmar(boton || f, `«${c.titulo}» sonará a continuación`); };
    const alFinal = (boton) => { reproductor.agregarAlFinal([c]); confirmar(boton || f, `«${c.titulo}» agregada al final de la cola`); };
    f.onclick = (e) => {
      const boton = e.target.closest("[data-accion]");
      if (boton?.dataset.accion === "siguiente") aContinuacion(boton);
      else if (boton?.dataset.accion === "final") alFinal(boton);
      else if (boton?.dataset.accion === "eliminar") eliminarCancion(c);
      else reproductor.reproducir(filas, Number(f.dataset.i));
    };
    f.oncontextmenu = (e) => menuContextual(e, [
      { texto: "Reproducir ahora", icono: iconos.reproducir, accion: () => reproductor.reproducir(filas, Number(f.dataset.i)) },
      { texto: "Reproducir a continuación", icono: iconos.aContinuacion, accion: () => aContinuacion() },
      { texto: "Agregar al final de la cola", icono: iconos.alFinal, accion: () => alFinal() },
      opcionKaraoke([c], `«${c.titulo}»`, f),
      { texto: "Abrir en el Cancionero", icono: iconos.ensayo || iconos.lista, accion: () => abrirEnCancionero(c) },
      opcionEditarCancion(c),
      ...opcionesDeListas(() => [c], `«${c.titulo}»`, c),
      "-",
      opcionEliminar(c),
    ]);
  });
}
