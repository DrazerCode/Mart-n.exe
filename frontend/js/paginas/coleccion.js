// Colección › Discos (versión provisional de la Etapa 3).
//
// Muestra los discos en una grilla de portadas; al pulsar uno se ven sus
// canciones y se pueden reproducir. En la Etapa 4 la grilla se reemplaza por el
// Cover Flow, con filtros, "Ordenar" y "Ver canciones" como en las maquetas.
import { llamar, escuchar } from "../go.js";
import { texto, numero } from "../formato.js";
import { iconos } from "../iconos.js";
import { reproductor } from "../motor-audio/reproductor.js";
import { crearOrden } from "../orden-columnas.js";

const reloj = (ms) => {
  const s = Math.round((ms || 0) / 1000);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
};

const portada = (d, lado = 300) =>
  d.portada
    ? `<img src="/medios/portada/${d.portada}/${lado}" alt="" loading="lazy">`
    : `<div class="sin-portada" style="background:${d.color || "var(--soft)"}">${iconos.nota}</div>`;

export function paginaColeccion(seccion) {
  return `
    <h2 class="titulo-pagina">${seccion.nombre}</h2>
    <div class="opciones" role="tablist">
      ${seccion.pestanas.map((p, i) => `<button role="tab" aria-pressed="${i === 0}" data-pestana="${i}">${p}</button>`).join("")}
    </div>
    <div id="coleccion" class="coleccion"></div>`;
}

export function activarColeccion(raiz, ruta) {
  const caja = raiz.querySelector("#coleccion");
  let pestana = 0;
  let quitarMarca = null; // deja de marcar "la que suena" al salir del disco

  raiz.querySelectorAll("[data-pestana]").forEach((b) => {
    b.onclick = () => {
      pestana = Number(b.dataset.pestana);
      raiz.querySelectorAll("[data-pestana]").forEach((o) => o.setAttribute("aria-pressed", String(o === b)));
      dibujar();
    };
  });

  async function dibujar() {
    if (pestana !== 0) { caja.innerHTML = ""; return; } // Listas: v0.2
    if (ruta.detalle) return dibujarDisco(Number(ruta.detalle));
    const discos = await llamar("musica.Servicio.Discos").catch(() => []);
    caja.innerHTML = `<div class="grilla-discos">${discos
      .map((d) => `
        <a class="tarjeta-disco" href="#/musica/coleccion/${d.id}" title="${texto(d.titulo)}">
          <div class="tarjeta-portada">${portada(d)}</div>
          <div class="tarjeta-titulo">${texto(d.titulo)}</div>
          <div class="tarjeta-artista">${texto(d.artista)}${d.anio ? " · " + d.anio : ""}</div>
        </a>`)
      .join("")}</div>`;
  }

  async function dibujarDisco(id) {
    const [discos, canciones] = await Promise.all([
      llamar("musica.Servicio.Discos").catch(() => []),
      llamar("musica.Servicio.Canciones", id).catch(() => []),
    ]);
    const d = discos.find((x) => x.id === id);
    if (!d) { caja.innerHTML = ""; return; }

    // Cada canción lleva los datos del disco que necesita el reproductor.
    const lista = canciones.map((c) => ({ ...c, disco: d.titulo, portada: d.portada }));
    const orden = crearOrden(lista, {
      pista: (c) => c.numDisco * 1000 + c.pista,
      titulo: (c) => c.titulo,
      escuchas: (c) => c.escuchas,
      duracion: (c) => c.duracionMs,
    });
    const total = lista.reduce((s, c) => s + c.duracionMs, 0);

    caja.innerHTML = `
      <a class="volver" href="#/musica/coleccion">${iconos.volver}Discos</a>
      <div class="cabeza-disco">
        <div class="disco-portada">${portada(d, 600)}</div>
        <div class="disco-datos">
          <h3>${texto(d.titulo)}</h3>
          <div class="apagado">${texto(d.artista)}${d.anio ? " · " + d.anio : ""}${d.genero ? " · " + texto(d.genero) : ""}</div>
          <div class="apagado">${numero(lista.length)} canciones · ${reloj(total)}</div>
          <div class="botones">
            <button class="boton principal con-icono" id="disco-reproducir">${iconos.reproducir}Reproducir</button>
            <button class="boton con-icono" id="disco-aleatorio">${iconos.aleatorio}Aleatorio</button>
            <button class="boton con-icono" id="disco-continuacion" title="Reproducir a continuación">${iconos.aContinuacion}</button>
            <button class="boton con-icono" id="disco-final" title="Agregar al final de la cola">${iconos.alFinal}</button>
          </div>
        </div>
      </div>
      <div class="tabla-canciones" id="tabla"></div>`;

    const tabla = caja.querySelector("#tabla");
    const pintar = () => {
      const filas = orden.filas();
      const sonando = reproductor.actual?.id;
      tabla.innerHTML = `
        <div class="fila encabezados">
          ${orden.encabezado("pista", "#", "num")}${orden.encabezado("titulo", "Canción")}
          ${orden.encabezado("escuchas", "Escuchas", "der")}${orden.encabezado("duracion", "Dur.", "der")}<span></span>
        </div>
        ${filas.map((c, i) => `
          <div class="fila ${c.id === sonando ? "sonando" : ""}" data-i="${i}">
            <span class="num">${c.id === sonando ? iconos.volumen : c.pista || "·"}</span>
            <span class="titulo-cancion">${texto(c.titulo)}${c.artista !== d.artista ? `<small>${texto(c.artista)}</small>` : ""}</span>
            <span class="der apagado">${numero(c.escuchas)}</span>
            <span class="der apagado mono">${reloj(c.duracionMs)}</span>
            <span class="acciones">
              <button class="br-boton chico" data-accion="siguiente" title="Reproducir a continuación">${iconos.aContinuacion}</button>
              <button class="br-boton chico" data-accion="final" title="Agregar al final de la cola">${iconos.alFinal}</button>
            </span>
          </div>`).join("")}`;
      orden.activar(tabla, pintar);
      tabla.querySelectorAll(".fila[data-i]").forEach((f) => {
        f.onclick = (e) => {
          const c = filas[Number(f.dataset.i)];
          const accion = e.target.closest("[data-accion]")?.dataset.accion;
          if (accion === "siguiente") reproductor.reproducirAContinuacion([c]);
          else if (accion === "final") reproductor.agregarAlFinal([c]);
          else reproductor.reproducir(filas, Number(f.dataset.i)); // la cola sigue el orden que se ve
        };
      });
    };
    pintar();

    caja.querySelector("#disco-reproducir").onclick = () => {
      if (reproductor.aleatorio) reproductor.alternarAleatorio();
      reproductor.reproducir(orden.filas(), 0);
    };
    caja.querySelector("#disco-aleatorio").onclick = () => {
      if (!reproductor.aleatorio) reproductor.alternarAleatorio();
      const filas = orden.filas();
      reproductor.reproducir(filas, Math.floor(Math.random() * filas.length));
    };
    caja.querySelector("#disco-continuacion").onclick = () => reproductor.reproducirAContinuacion(orden.filas());
    caja.querySelector("#disco-final").onclick = () => reproductor.agregarAlFinal(orden.filas());

    quitarMarca?.();
    reproductor.addEventListener("cambio", pintar);
    quitarMarca = () => reproductor.removeEventListener("cambio", pintar);
  }

  dibujar();
  const dejarDeEscuchar = escuchar("musica:cambio", () => dibujar());
  return () => { dejarDeEscuchar(); quitarMarca?.(); };
}
