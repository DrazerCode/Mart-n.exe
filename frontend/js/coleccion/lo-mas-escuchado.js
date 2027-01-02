// lo-mas-escuchado.js: el bloque «Lo más escuchado» del inicio de Música (Martin, 31-12-2026): canciones, artistas
// y discos lado a lado, por mes, semestre o año de calendario, con flechas para ver los anteriores.
// El período elegido se recuerda en este aparato (localStorage «inicio.periodo»).
import { llamar } from "../go.js";
import { numero, texto } from "../formato.js";
import { iconos } from "../iconos.js";
import { confirmar, menuContextual } from "../aviso.js";
import { htmlCorazon } from "../favoritos.js";
import { ir } from "../rutas.js";
import { reproductor } from "../motor-audio/reproductor.js";
import { opcionesDeListas } from "./agregar-a-lista.js";
import { abrirRecital } from "../presentacion/recital.js";
import { PERIODOS, periodo } from "./periodos.js";
import { opcionKaraoke } from "./preparar-karaoke.js";

export const htmlLoMasEscuchado = () => `
  <section class="inicio-bloque panel" id="bloque-top" hidden>
    <div class="top-cabecera">
      <h2 class="titulo-bloque">Lo más escuchado</h2>
      <button class="boton-redondo top-antes" data-mover="1" title="Período anterior">${iconos.flecha}</button>
      <span class="top-nombre" role="status"></span>
      <button class="boton-redondo" data-mover="-1" title="Período siguiente">${iconos.flecha}</button>
      <span class="rc-opciones" role="group" aria-label="Período">${Object.entries(PERIODOS).map(([id, n]) => `<button data-periodo="${id}">${n}</button>`).join("")}</span>
      <button class="boton chico top-ver" hidden></button>
    </div>
    <div class="top-columnas"></div>
  </section>`;

const portada = (d) => (d.portada
  ? `<img src="/medios/portada/${d.portada}/300" alt="" loading="lazy">`
  : `<div class="sin-portada" style="background:${d.color || "var(--soft)"}">${iconos.nota}</div>`);

export function activarLoMasEscuchado(raiz) {
  const bloque = raiz.querySelector("#bloque-top"), columnas = bloque.querySelector(".top-columnas");
  let tipo = localStorage.getItem("inicio.periodo"), atras = 0, elegido = false, datos = null, pintado = "", vuelta = 0;
  if (!Object.hasOwn(PERIODOS, tipo)) tipo = "mes";

  const pedir = async (k) => { const p = periodo(tipo, k); return { ...(await llamar("musica.Servicio.LoMasEscuchado", p.desde, p.hasta)), ...p }; };

  async function cargar() {
    const esta = ++vuelta;
    let k = elegido ? atras : 0, r = await pedir(k).catch(() => null);
    // El 1 de enero los tres empiezan vacíos: mientras no suene nada, se ve el anterior.
    if (r && !elegido && !r.escuchas && r.primera && r.primera < r.desde) r = await pedir(k = 1).catch(() => null);
    if (!r || esta !== vuelta || !raiz.isConnected) return;
    atras = k;
    datos = r;
    pintar();
  }

  const fila = (clase, i, d, titulo, detalle, extra = "") => `
    <div class="fila-top ${clase}" data-i="${i}" title="${texto(titulo)}${detalle ? ` · ${texto(detalle)}` : ""}">
      <span class="num mono">${i + 1}</span><div class="mini-portada">${portada(d)}</div>
      <div class="fila-textos"><div class="fila-titulo">${texto(titulo)}</div>${detalle ? `<div class="apagado">${texto(detalle)}</div>` : ""}</div>
      ${extra}<span class="apagado mono" aria-label="${numero(d.veces)} ${d.veces === 1 ? "vez" : "veces"}">${numero(d.veces)}</span>
    </div>`;

  function pintar() {
    if (!datos) return;
    bloque.hidden = !datos.primera;
    bloque.querySelector(".top-nombre").textContent = datos.nombre;
    bloque.querySelector('[data-mover="1"]').disabled = datos.primera >= datos.desde;
    bloque.querySelector('[data-mover="-1"]').disabled = !atras;
    bloque.querySelectorAll("[data-periodo]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.periodo === tipo)));
    const ver = bloque.querySelector(".top-ver");
    ver.hidden = tipo === "mes" || !datos.escuchas;
    ver.textContent = tipo === "anio" ? `Ver mi ${datos.nombre}` : "Ver mi semestre";
    const { canciones, artistas, discos } = datos, sonando = reproductor.actual?.id;
    const columna = (nombre, id, filas) => (filas.length ? `<div><h3>${nombre}</h3><div class="lista-top" data-lista="${id}">${filas.join("")}</div></div>` : "");
    const html = datos.escuchas
      ? columna("Canciones", "canciones", canciones.map((c, i) => fila(c.id === sonando ? "sonando" : "", i, c, c.titulo, c.artista, htmlCorazon(c))))
        + columna("Artistas", "artistas", artistas.map((a, i) => fila("artista", i, a, a.nombre, "")))
        + columna("Discos", "discos", discos.map((d, i) => fila("", i, d, d.titulo, d.artista)))
      : `<p class="apagado">Todavía no suena nada.</p>`;
    if (html === pintado) return; // rehacer las portadas traba el desplazamiento
    pintado = html;
    columnas.innerHTML = html;
    const filas = (id, hacer) => columnas.querySelectorAll(`[data-lista="${id}"] .fila-top`).forEach((f) => hacer(f, Number(f.dataset.i)));
    filas("canciones", (f, i) => {
      const c = canciones[i];
      f.onclick = () => reproductor.reproducir(canciones, i); // suenan las del ranking en orden, desde la elegida
      f.oncontextmenu = (e) => menuContextual(e, [
        { texto: "Reproducir ahora", icono: iconos.reproducir, accion: () => reproductor.reproducir(canciones, i) },
        { texto: "Reproducir a continuación", icono: iconos.aContinuacion, accion: () => { reproductor.reproducirAContinuacion([c]); confirmar(f, `«${c.titulo}» sonará a continuación`); } },
        { texto: "Agregar al final de la cola", icono: iconos.alFinal, accion: () => { reproductor.agregarAlFinal([c]); confirmar(f, `«${c.titulo}» agregada al final de la cola`); } },
        opcionKaraoke([c], `«${c.titulo}»`, f),
        { texto: "Ver el disco", icono: iconos.coleccion, accion: () => ir(`#/musica/coleccion/${c.discoId}`) },
        ...opcionesDeListas(() => [c], `«${c.titulo}»`, c),
      ]);
    });
    filas("artistas", (f, i) => { f.onclick = () => ir(`#/musica/coleccion/artista:${encodeURIComponent(artistas[i].nombre)}`); });
    filas("discos", (f, i) => { f.onclick = () => ir(`#/musica/coleccion/${discos[i].id}`); });
  }

  bloque.querySelector(".top-ver").onclick = () => abrirRecital({ ...datos, tipo });
  bloque.querySelectorAll("[data-periodo]").forEach((b) => {
    b.onclick = () => { tipo = b.dataset.periodo; localStorage.setItem("inicio.periodo", tipo); elegido = false; cargar(); };
  });
  bloque.querySelectorAll("[data-mover]").forEach((b) => {
    b.onclick = () => { atras = Math.max(0, atras + Number(b.dataset.mover)); elegido = true; cargar(); };
  });
  reproductor.addEventListener("cambio", pintar);
  return { cargar, parar: () => { vuelta++; reproductor.removeEventListener("cambio", pintar); } };
}
