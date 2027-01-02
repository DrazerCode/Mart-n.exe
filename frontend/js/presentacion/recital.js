// recital.js: la presentación del semestre o del año (Martin, 02-01-2027). Tu mascota en el escenario, los datos en la
// pantalla gigante y, al final, un afiche para guardar. Qué se muestra lo decide guion.js.
//
// Avanza sola (cada pantalla dura lo suyo) o con las flechas, el espacio o un clic; Esc la cierra. La canción número uno
// suena por el mismo camino que las muestras del Descubridor: deja en pausa lo que sonaba y no cuenta como escucha.
import { llamar, pantallaCompleta } from "../go.js";
import { avisar } from "../aviso.js";
import { cuantos, horas, numero, texto } from "../formato.js";
import { iconos } from "../iconos.js";
import { reproductor, urlPortada } from "../motor-audio/reproductor.js";
import { Dibujo } from "../mascota/dibujo.js";
import { aspecto as aspectoDeElla, vida } from "../mascota/vida.js";
import { archivoDe, compartirAfiche, copiarAfiche, dibujarAfiche, guardarAfiche, sePuede } from "./afiche.js";
import { guionDe } from "./guion.js";

const DURA = { artistas: 11000, cancion: 18000, afiche: 0 }, NORMAL = 7500; // ms; 0 = se queda
const PUBLICO = 34;

const tapa = (d) => `<div class="rt-tapa" style="background:${d.color || "#4C5E2B"}">${d.portada ? `<img src="${urlPortada(d, 600)}" alt="">` : iconos.nota}</div>`;
const veces = (n) => `<p class="rt-veces"><b>${numero(n)}</b> ${n === 1 ? "vez" : "veces"}</p>`;
const con = (d, que, titulo, detalle = "", extra = "") => `${tapa(d)}<div class="rt-datos"><p>${que}</p><h2 data-encajar>${texto(titulo)}</h2>${detalle ? `<p>${texto(detalle)}</p>` : ""}${veces(d.veces)}${extra}</div>`;

const PANTALLA = {
  entrada: (d, p) => `<div class="rt-centro"><h1 data-encajar>${p.titulo}</h1><p class="rt-dorado">${p.cuando}</p></div>`,
  cuanto: (d) => `<div class="rt-cifras">${[[horas(d.segundos), "de música"], [numero(d.distintas), d.distintas === 1 ? "canción" : "canciones"], [numero(d.dias), d.dias === 1 ? "día" : "días"]]
    .map(([n, que]) => `<div><b>${n}</b><span>${que}</span></div>`).join("")}</div>`,
  artistas: ({ artistas: [a, ...otros] }) => con(a, "Tu artista", a.nombre, "", otros.length ? `<ol start="2">${otros.map((o) => `<li>${texto(o.nombre)}</li>`).join("")}</ol>` : ""),
  disco: ({ discos: [d] }) => con(d, "Tu disco", d.titulo, d.artista),
  genero: (d, p, g) => `<div class="rt-centro"><p>Lo que más sonó</p><h1 data-encajar>${texto(g.nombre)}</h1><p class="rt-dorado">${cuantos(g.veces, "vez", "veces")}</p></div>`,
  cancion: ({ canciones: [c] }) => con(c, "Tu canción número uno", c.titulo, c.artista),
};

let abierto = false;

// p: { tipo, desde, hasta, nombre } de periodos.js.
export async function abrirRecital(p) {
  if (abierto) return;
  abierto = true;
  const d = await llamar("musica.Servicio.Presentacion", p.desde, p.hasta).catch(() => null);
  const guion = d ? guionDe(d) : [];
  if (!guion.length) { abierto = false; return void avisar(d ? "No sonó nada en ese período" : "No se pudo leer lo que escuchaste"); }

  const anual = p.tipo === "anio", que = { titulo: anual ? `Tu ${p.nombre}` : "Tu semestre", cuando: anual ? "De enero a diciembre" : p.nombre };
  const ella = vida.estado ? aspectoDeElla() : { quien: "maqui", forma: "chucao", ropa: {}, cantos: 0 };
  const volverA = document.activeElement, sonaba = reproductor.sonando;
  const quieto = matchMedia("(prefers-reduced-motion: reduce)").matches;
  let en = -1, reloj = 0, suena = false, afiche = null;

  const caja = document.createElement("div");
  caja.className = "recital";
  caja.setAttribute("role", "dialog");
  caja.setAttribute("aria-label", que.titulo);
  caja.innerHTML = `
    <i class="rt-luz"></i><i class="rt-luz dos"></i><i class="rt-piso"></i>
    <div class="rt-escena"><div class="rt-pantalla" aria-live="polite"></div><span class="ms-dibujo rt-ella" aria-hidden="true"></span></div>
    <div class="rt-publico" aria-hidden="true">${Array.from({ length: PUBLICO }, (_, i) => `<i style="--alto:${(i * 7) % 4}"></i>`).join("")}</div>
    <div class="rt-avance" aria-hidden="true">${guion.map(() => "<i><b></b></i>").join("")}</div>
    <button class="boton-redondo rt-cerrar" title="Cerrar" aria-label="Cerrar">${iconos.quitar}</button>
    <button class="boton-redondo rt-antes" title="Anterior" aria-label="Anterior">${iconos.flecha}</button>
    <button class="boton-redondo rt-despues" title="Siguiente" aria-label="Siguiente">${iconos.flecha}</button>`;
  document.body.append(caja);
  pantallaCompleta(true);
  const $ = (s) => caja.querySelector(s);
  const pantalla = $(".rt-pantalla"), dibujo = new Dibujo($(".rt-ella"));
  dibujo.vestir(ella);

  // Todo se mide en --u, la 720.ª parte del alto útil; la mascota, en puntos enteros para que no se deforme.
  function medir() {
    const u = Math.min(innerWidth / 1280, innerHeight / 720);
    caja.style.setProperty("--u", `${u}px`);
    caja.style.setProperty("--p", Math.max(2, Math.round(10 * u)));
    encajar();
  }
  // Un nombre largo se achica hasta caber en su espacio.
  function encajar() {
    for (const h of pantalla.querySelectorAll("[data-encajar]")) {
      h.style.fontSize = "";
      const tope = parseFloat(getComputedStyle(h).maxHeight);
      for (let n = parseFloat(getComputedStyle(h).fontSize); n > 14 && (h.scrollHeight > tope + 2 || h.scrollWidth > h.clientWidth + 1); n *= 0.94) h.style.fontSize = `${n}px`;
    }
  }

  async function musica(si) {
    if (si === suena) return;
    suena = si;
    if (!si) return reproductor.pararMuestra();
    await reproductor.motor.tocarMuestra(`/medios/audio/${d.canciones[0].id}`).catch(() => {});
    if (!suena) reproductor.pararMuestra(); // se cerró mientras cargaba
  }

  function mostrar(i) {
    if (i < 0 || i >= guion.length || i === en) return;
    en = i;
    const g = guion[i], dura = quieto ? 0 : DURA[g.id] ?? NORMAL;
    clearTimeout(reloj);
    caja.dataset.pantalla = g.id;
    caja.style.setProperty("--luz", g.color || "#DAA339");
    dibujo.poner(g.baile);
    pantalla.innerHTML = g.id === "afiche" ? `<div class="rt-afiche"></div><div class="rt-botones"></div>` : PANTALLA[g.id](d, que, g);
    if (g.id === "afiche") ponerAfiche(); else encajar();
    caja.querySelectorAll(".rt-avance i").forEach((b, k) => {
      b.className = k < i ? "hecha" : k === i ? "va" : "";
      b.style.setProperty("--dura", `${dura}ms`);
    });
    $(".rt-antes").disabled = !i;
    $(".rt-despues").disabled = i === guion.length - 1;
    musica(g.id === "cancion" || (g.id === "afiche" && guion[i - 1].id === "cancion"));
    if (dura) reloj = setTimeout(() => mostrar(en + 1), dura);
  }

  async function ponerAfiche() {
    const baile = guion.find((g) => g.id === "cancion")?.baile || guion.find((g) => g.id === "artistas").baile;
    const titulo = anual ? `Mi ${p.nombre}` : "Mi semestre";
    afiche ||= dibujarAfiche({ titulo, periodo: que.cuando, d, aspecto: ella, baile });
    const lienzo = await afiche;
    if (guion[en].id !== "afiche" || !caja.isConnected) return;
    lienzo.setAttribute("role", "img");
    lienzo.setAttribute("aria-label", "Afiche");
    $(".rt-afiche").replaceChildren(lienzo);
    // El archivo se prepara antes del clic: el panel de Windows solo se abre justo después de uno.
    const nombre = anual ? titulo : `${titulo}, ${p.nombre}`, archivo = await archivoDe(lienzo, nombre).catch(() => null);
    if (guion[en].id !== "afiche" || !caja.isConnected) return;
    const puede = archivo ? sePuede(archivo) : {};
    const botones = [
      ["guardar", "Guardar afiche", iconos.descargar, async () => { if (await guardarAfiche(lienzo, nombre)) avisar("Afiche guardado"); }, "No se pudo guardar el afiche"],
      puede.compartir && ["compartir", "Compartir", iconos.compartir, () => compartirAfiche(archivo, nombre), "No se pudo compartir el afiche"],
      puede.copiar && ["copiar", "Copiar", iconos.copiar, async () => { await copiarAfiche(archivo); avisar("Afiche copiado"); }, "No se pudo copiar el afiche"],
    ].filter(Boolean);
    $(".rt-botones").innerHTML = botones.map(([id, n, icono]) => `<button class="boton" data-afiche="${id}">${icono}${n}</button>`).join("");
    for (const [id, , , hacer, fallo] of botones) $(`[data-afiche="${id}"]`).onclick = (e) => { e.stopPropagation(); hacer().catch(() => avisar(fallo)); };
  }

  function teclas(e) {
    if (e.ctrlKey || e.altKey || e.metaKey || e.key === "Tab" || e.key === "F11" || (["Enter", " "].includes(e.key) && e.target.matches?.(".recital button"))) return;
    const accion = { Escape: cerrar, ArrowRight: () => mostrar(en + 1), ArrowLeft: () => mostrar(en - 1), " ": () => mostrar(en + 1), Enter: () => mostrar(en + 1), PageDown: () => mostrar(en + 1), PageUp: () => mostrar(en - 1) }[e.key];
    e.preventDefault(); // con el recital abierto no andan los atajos de atrás
    e.stopImmediatePropagation();
    accion?.();
  }

  function cerrar() {
    if (!abierto) return;
    abierto = false;
    clearTimeout(reloj);
    musica(false);
    if (sonaba && !reproductor.sonando) reproductor.alternar();
    dibujo.parar();
    document.removeEventListener("keydown", teclas, true);
    window.removeEventListener("resize", medir);
    window.removeEventListener("hashchange", cerrar);
    caja.remove();
    pantallaCompleta(false);
    if (volverA?.isConnected) volverA.focus();
  }

  caja.onclick = (e) => {
    const b = e.target.closest("button");
    if (!b) return e.target.closest(".rt-afiche, .rt-botones") ? undefined : mostrar(en + 1);
    if (b.matches(".rt-cerrar")) cerrar();
    else if (b.matches(".rt-antes")) mostrar(en - 1);
    else if (b.matches(".rt-despues")) mostrar(en + 1);
  };
  document.addEventListener("keydown", teclas, true);
  window.addEventListener("resize", medir);
  window.addEventListener("hashchange", cerrar);
  medir();
  mostrar(0);
  $(".rt-despues").focus({ preventScroll: true });
}
