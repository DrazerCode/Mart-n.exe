// Videojuegos › Vitrina: las consolas que se ganan terminando juegos. Al pulsar una se agranda y
// muestra lo que se ha hecho en ella. Las consolas y la meta están en videojuegos/vitrina.js.
import { llamar } from "../go.js";
import { ventana } from "../aviso.js";
import { cuantos, hace, numero, texto } from "../formato.js";
import { iconos } from "../iconos.js";
import { colorDeCaja, tiempoJugado } from "../videojuegos/catalogo.js";
import { mostrarFecha } from "../videojuegos/fechas.js";
import { EPOCAS } from "../videojuegos/epocas.js";
import { ADORNOS, ADORNOS_EPOCA, EPOCAS_ID, META, META_ESPECIAL, TODAS, VITRINA, VITRINAS, alternarEspecial, conEspecial, consolaDe, cuantasGanadas, ganada, htmlAdorno, htmlConsola, htmlSuelta, mover, pasar, repisaDe, repisasDe, siguiente, terminadosDe, totalTerminados, vitrinaDe } from "../videojuegos/vitrina.js";

const CLAVE = "vitrina.cual"; // se vuelve a la última que se miró
let abrir = ""; // la consola que se pidió ver desde otra parte
export const verVitrina = (id) => localStorage.setItem(CLAVE, id);
export const verConsola = (id) => { abrir = id; verVitrina(vitrinaDe(id)); };

export const paginaVitrina = () => `
  <div class="juegos">
    <header class="cabecera-coleccion"><div><h2 class="titulo-pagina">Vitrina</h2><p class="apagado" id="resumen">&nbsp;</p></div></header>
    <div class="pestanas vt-pestanas" role="tablist" id="vt-pestanas"></div>
    <div class="vt-pasar">
      <button class="boton-redondo" data-paso="-1" title="Vitrina anterior" aria-label="Vitrina anterior">${iconos.volver}</button>
      <div class="vitrina" id="vitrina" role="tabpanel"></div>
      <button class="boton-redondo" data-paso="1" title="Vitrina siguiente" aria-label="Vitrina siguiente">${iconos.flecha}</button>
    </div>
  </div>`;

const luces = (n) => `<span class="vt-luces" aria-label="${n} de ${META}">${Array.from({ length: META }, (_, i) => `<i class="${i < n ? "si" : ""}"></i>`).join("")}</span>`;

export function activarVitrina(raiz) {
  const $ = (id) => raiz.querySelector("#" + id);
  let salio = false, repisas = [], cual = localStorage.getItem(CLAVE);
  if (!VITRINAS.some((v) => v.id === cual)) cual = VITRINAS[0].id;

  // Cuánto se ha conseguido en cada una: consolas ganadas o, en la de las épocas, adornos.
  function avance(id) {
    const cosas = id === EPOCAS_ID ? ADORNOS_EPOCA.map((a) => terminadosDe(repisas, a.epoca) >= a.meta)
      : VITRINA.find((g) => g.id === id).consolas.map((c) => ganada(repisas, c.id));
    return `${cosas.filter(Boolean).length} de ${cosas.length}`;
  }
  function pintar() {
    const total = totalTerminados(repisas), falta = ADORNOS.find((a) => total < a.meta);
    $("resumen").textContent = [`${cuantasGanadas(repisas)} de ${cuantos(TODAS.length, "consola", "consolas")}`, total && cuantos(total, "terminado", "terminados"), falta && `${falta.nombre}, con ${falta.meta}`].filter(Boolean).join(" · ");
    $("vt-pestanas").innerHTML = VITRINAS.map((v) => `<button role="tab" data-vitrina="${v.id}" aria-selected="${v.id === cual}">${v.nombre} <span class="apagado">${avance(v.id)}</span></button>`).join("");
    raiz.querySelectorAll("[data-vitrina]").forEach((b) => { b.onclick = () => mostrar(b.dataset.vitrina, true); });
    $("vitrina").innerHTML = cual === EPOCAS_ID ? htmlEpocas() : htmlConsolas(VITRINA.find((g) => g.id === cual), total);
    raiz.querySelectorAll("[data-consola]").forEach((b) => { b.onclick = () => ver(b.dataset.consola); });
  }
  function mostrar(id, conFoco = false) {
    cual = id;
    verVitrina(id);
    pintar();
    if (conFoco) raiz.querySelector(`[data-vitrina="${id}"]`).focus({ preventScroll: true }); // se volvieron a dibujar
  }
  raiz.querySelectorAll("[data-paso]").forEach((b) => { b.onclick = () => mostrar(pasar(cual, Number(b.dataset.paso))); });

  const htmlConsolas = (grupo, total) => repisasDe(grupo).map((consolas, i) => `
    <section class="vt-repisa">
      <div class="vt-adornos">${ADORNOS.filter((a) => a.vitrina === grupo.id && a.repisa === i && total >= a.meta).map(htmlAdorno).join("")}</div>
      <div class="vt-fila">${consolas.map((c) => {
        const n = repisaDe(repisas, c.id).terminados.length, si = ganada(repisas, c.id);
        return `<button class="vt-consola ${si ? "" : "por-ganar"}" data-consola="${c.id}">${htmlConsola(c.id, "", n)}
          <span class="vt-placa"><b>${c.nombre}</b>${si ? `<small>${cuantos(n, "terminado", "terminados")}</small>` : luces(n)}</span></button>`;
      }).join("")}</div>
    </section>`).join("");
  // Lo que se gana con los juegos retro (arriba) y con los modernos (abajo).
  const htmlEpocas = () => Object.entries(EPOCAS).map(([epoca, nombre]) => {
    const n = terminadosDe(repisas, epoca);
    return `<section class="vt-repisa vt-epoca"><h3>${nombre}</h3><div class="vt-fila">${ADORNOS_EPOCA.filter((a) => a.epoca === epoca).map((a) => `
      <div class="vt-consola ${n >= a.meta ? "" : "por-ganar"}">${htmlSuelta(a)}
        <span class="vt-placa"><b>${a.nombre}</b><small>${n >= a.meta ? cuantos(a.meta, "terminado", "terminados") : `${n} de ${a.meta}`}</small></span></div>`).join("")}</div></section>`;
  }).join("");

  async function cargar() {
    const l = await llamar("videojuegos.Servicio.Vitrina").catch(() => []);
    if (salio) return;
    repisas = l || [];
    pintar();
    if (abrir) ver(abrir);
    abrir = "";
  }

  const soltar = mover($("vitrina"));
  cargar();
  function ver(id) { fichaConsola(consolaDe(id), repisaDe(repisas, id), ganada(repisas, id), pintar); }
  return () => { salio = true; soltar(); };
}

const htmlTerminado = (t) => `
  <li>
    <span class="vt-mini" style="--caja:${colorDeCaja(t.titulo)}">${t.portada ? `<img src="/juegos/portada/${t.portada}" alt="" loading="lazy">` : ""}</span>
    <b>${texto(t.titulo)}</b>
    <span>${t.fisico ? "Físico" : ""}</span>
    <span>${t.segundos ? tiempoJugado(t.segundos) : ""}</span>
    <span>${mostrarFecha(t.fecha)}</span>
  </li>`;

function fichaConsola(c, r, si, alCambiar) {
  const n = r.terminados.length, falta = siguiente(n), otra = () => (conEspecial(c.id, n) ? "Colores originales" : "Edición especial");
  const dia = (f) => new Date(f * 1000).toLocaleDateString("es-CL", { day: "numeric", month: "short", year: "numeric" }).replaceAll(".", "").replaceAll(" de ", " ");
  const datos = [
    [numero(r.terminados.length), r.terminados.length === 1 ? "terminado" : "terminados"],
    [numero(r.jugados), `${r.jugados === 1 ? "jugado" : "jugados"} de ${numero(Math.max(r.total, r.jugados))}`],
    [tiempoJugado(r.segundos), "de juego"],
    [r.primera ? dia(r.primera) : "Nunca", "primera vez"],
    [r.ultima ? hace(r.ultima) : "Nunca", "última vez"],
  ];
  let soltar;
  return ventana(`
    <div class="vc-escena ${si ? "" : "por-ganar"}">
      ${htmlConsola(c.id, "grande", n)}
      <div><h3>${c.nombre}</h3>
        <p>${c.sale}<br>${c.tipo}${c.millones ? `<br>${c.millones.toLocaleString("es-CL")} millones vendidas${c.junto ? `, ${c.junto}` : ""}` : ""}</p>
        ${falta ? `<p class="vc-falta">${falta}</p>` : ""}${n >= META_ESPECIAL ? `<button class="boton" data-especial>${otra()}</button>` : ""}</div>
      <button class="boton-redondo" data-cancelar title="Cerrar" aria-label="Cerrar">${iconos.quitar}</button>
    </div>
    <div class="vc-datos">${datos.map(([v, n]) => `<div><b>${v}</b><span>${n}</span></div>`).join("")}</div>
    ${r.terminados.length ? `<ul class="vc-lista" tabindex="0" aria-label="Juegos terminados">${r.terminados.map(htmlTerminado).join("")}</ul>` : ""}`, (d) => {
    d.classList.add("ventana-consola");
    soltar = mover(d);
    const boton = d.querySelector("[data-especial]");
    if (boton) boton.onclick = () => {
      alternarEspecial(c.id);
      d.querySelector(".consola-pixel").outerHTML = htmlConsola(c.id, "grande", n);
      boton.textContent = otra();
      alCambiar();
    };
  }).finally(() => soltar());
}
