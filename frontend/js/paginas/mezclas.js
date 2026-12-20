// Mezclas del Descubridor (v0.8, etapa 3; musica.Servicio.Mezclas → biblioteca/mezclas.go).
// Listas que se arman solas cada día con tu colección: Tus favoritas, Por descubrir,
// Mezcla de <artista> y Mezcla <género>. Clic en la tarjeta: se abre debajo con sus
// canciones; ▶ la reproduce al tiro. «Guardar como lista» la deja como lista manual.
import { llamar } from "../go.js";
import { iconos } from "../iconos.js";
import { texto, numero, duracionLarga } from "../formato.js";
import { reproductor } from "../motor-audio/reproductor.js";
import { tablaPorCancion } from "../coleccion/canciones.js";
import { mosaico } from "../coleccion/listas.js";
import { confirmar, menuContextual } from "../aviso.js";
import { opcionesDeListas, crearListaCon } from "../coleccion/agregar-a-lista.js";
import { opcionKaraoke } from "../coleccion/preparar-karaoke.js";

const cuenta = (m) => `${numero(m.canciones.length)} canciones · ${duracionLarga(m.duracionMs)}`;
const ETIQUETA = { favoritas: "Mezcla de siempre", descubrir: "Mezcla para descubrir", artista: "Mezcla del día", genero: "Mezcla del día" };
const fecha = () => new Date().toLocaleDateString("es-CL", { day: "numeric", month: "short" }).replace(".", "");

export function htmlMezclas() {
  return `
    <section class="inicio-bloque" id="desc-bloque-mezclas" hidden>
      <h2 class="titulo-bloque titulo-icono"><span class="icono-bloque">${iconos.aleatorio}</span>Tus mezclas <span class="apagado">Se arman solas cada día con tu colección</span></h2>
      <div class="rejilla-mezclas" id="desc-mezclas"></div>
      <section class="panel mezcla-detalle" id="desc-mezcla" hidden></section>
    </section>`;
}

function tarjeta(m, i) {
  return `
    <article class="tarjeta-nueva tarjeta-mezcla panel" data-i="${i}" tabindex="0" style="--tinte:${texto(m.color || "var(--soft)")}">
      <div class="nueva-portada">${mosaico(m, "")}
        <button class="boton-redondo acento tocar-muestra" data-tocar title="Reproducir">${iconos.reproducir}</button>
      </div>
      <div class="fila-titulo">${texto(m.titulo)}</div>
      <div class="apagado mezcla-desc">${texto(m.descripcion)}</div>
      <div class="apagado mezcla-cuenta">${cuenta(m)}</div>
    </article>`;
}

export function activarMezclas(raiz, vuelta) {
  const $ = (id) => raiz.querySelector("#" + id);
  let mezclas = [];
  let abierta = null; // clave de la mezcla abierta (se mantiene al recargar si sigue estando)
  let tabla = null;
  let ultimo = "";

  function tocar(m, alAzar = false) {
    const l = m.canciones;
    if (!l.length) return;
    if (reproductor.aleatorio !== alAzar) reproductor.alternarAleatorio();
    reproductor.reproducir(l, alAzar ? Math.floor(Math.random() * l.length) : 0);
  }
  const guardar = (m) => crearListaCon(m.canciones, `${m.titulo} · ${fecha()}`);
  const menu = (m, donde) => [
    { texto: "Reproducir", icono: iconos.reproducir, accion: () => tocar(m) },
    { texto: "Aleatorio", icono: iconos.aleatorio, accion: () => tocar(m, true) },
    { texto: "Reproducir a continuación", icono: iconos.aContinuacion, accion: () => { reproductor.reproducirAContinuacion(m.canciones); confirmar(donde, `«${m.titulo}» sonará a continuación`); } },
    { texto: "Agregar al final de la cola", icono: iconos.alFinal, accion: () => { reproductor.agregarAlFinal(m.canciones); confirmar(donde, `«${m.titulo}» agregada al final de la cola`); } },
    opcionKaraoke(m.canciones, `«${m.titulo}»`, donde),
    "-",
    { texto: "Guardar como lista…", icono: iconos.lista, accion: () => guardar(m) },
    ...opcionesDeListas(() => m.canciones, `«${m.titulo}»`),
  ];

  function pintarDetalle() {
    const caja = $("desc-mezcla");
    tabla?.quitar(); tabla = null;
    const m = mezclas.find((x) => x.clave === abierta);
    $("desc-mezclas").querySelectorAll(".tarjeta-mezcla").forEach((t) => t.classList.toggle("abierta", mezclas[Number(t.dataset.i)]?.clave === abierta));
    caja.hidden = !m;
    if (!m) { caja.innerHTML = ""; return; }
    caja.innerHTML = `
      <div class="lista-cabecera">
        ${mosaico(m, "grande")}
        <div class="lista-info">
          <div class="etiqueta-lista">${ETIQUETA[m.tipo] || "Mezcla"}</div>
          <h3 class="lista-nombre">${texto(m.titulo)}</h3>
          <div class="apagado">${texto(m.descripcion)}</div>
          <div class="apagado">${cuenta(m)}</div>
          <div class="botones">
            <button class="boton-pildora acento" data-accion="reproducir">${iconos.reproducir}Reproducir</button>
            <button class="boton-redondo" data-accion="aleatorio" title="Aleatorio">${iconos.aleatorio}</button>
            <button class="boton-redondo" data-accion="continuacion" title="Reproducir a continuación">${iconos.aContinuacion}</button>
            <button class="boton-redondo" data-accion="final" title="Agregar al final de la cola">${iconos.alFinal}</button>
            <span class="separador" aria-hidden="true"></span>
            <button class="boton-pildora" data-accion="guardar">${iconos.lista}Guardar como lista</button>
            <button class="boton-redondo" data-accion="cerrar" title="Cerrar">${iconos.quitar}</button>
          </div>
        </div>
      </div>
      <div class="tabla-canciones" id="desc-mezcla-tabla"></div>`;
    const en = (accion, fn) => { caja.querySelector(`[data-accion="${accion}"]`).onclick = fn; };
    // La tabla puede estar ordenada por columna: se reproduce en el orden que se ve.
    const enOrden = () => ({ ...m, canciones: tabla?.filas() || m.canciones });
    en("reproducir", (e) => { confirmar(e.currentTarget); tocar(enOrden()); });
    en("aleatorio", (e) => { confirmar(e.currentTarget); tocar(m, true); });
    en("continuacion", (e) => { reproductor.reproducirAContinuacion(enOrden().canciones); confirmar(e.currentTarget, `«${m.titulo}» sonará a continuación`); });
    en("final", (e) => { reproductor.agregarAlFinal(enOrden().canciones); confirmar(e.currentTarget, `«${m.titulo}» agregada al final de la cola`); });
    en("guardar", (e) => { confirmar(e.currentTarget); guardar(enOrden()); });
    en("cerrar", () => { abierta = null; pintarDetalle(); });
    tabla = tablaPorCancion($("desc-mezcla-tabla"), m.canciones);
  }

  function abrir(m) {
    abierta = abierta === m.clave ? null : m.clave;
    pintarDetalle();
    if (abierta) $("desc-mezcla").scrollIntoView({ behavior: "smooth", block: "nearest" });
  }

  function dibujar() {
    $("desc-bloque-mezclas").hidden = !mezclas.length;
    $("desc-mezclas").innerHTML = mezclas.map(tarjeta).join("");
    $("desc-mezclas").querySelectorAll(".tarjeta-mezcla").forEach((t) => {
      const m = mezclas[Number(t.dataset.i)];
      t.querySelector("[data-tocar]").onclick = (e) => { e.stopPropagation(); confirmar(e.currentTarget); tocar(m); };
      t.onclick = () => abrir(m);
      t.onkeydown = (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); abrir(m); } };
      t.oncontextmenu = (e) => menuContextual(e, menu(m, t));
    });
    if (!mezclas.some((m) => m.clave === abierta)) abierta = null;
    pintarDetalle();
  }

  const cargar = () => llamar("musica.Servicio.Mezclas", vuelta()).then((r) => {
    const json = JSON.stringify(r);
    if (json === ultimo || !raiz.isConnected) return;
    ultimo = json;
    mezclas = r || [];
    dibujar();
  }).catch(() => {});

  cargar();
  return { cargar, hay: () => mezclas.length > 0, quitar: () => tabla?.quitar() };
}
