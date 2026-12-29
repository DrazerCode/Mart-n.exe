// descubridor.js: el Descubridor en el teléfono, con lo mismo que se ve en el PC ese día:
// mezclas, música nueva, discos de la semana, redescubre, para arriesgarse, favoritas
// olvidadas y guardados. Las muestras de 30 s suenan donde suena la música.
import { iconos } from "../js/iconos.js";
import { duracionLarga } from "../js/formato.js";
import { $, app, texto, cuenta, fondo, portadaURL, avisar, leer, leerDisco, hacer, tocar, abrirHoja, opcionesDeGrupo, puntos } from "./comun.js";
import { abrirDetalle, abrirDisco, mosaico, filaCancion, clicEnFila } from "./coleccion.js";

let mezclas = [];
let tuyos = {};   // redescubre, arriesgar, olvidadas
let nueva = {};   // hoy, semana, guardados
let vueltaVista = null;
let relojBuscando = null;

const info = (d, segura) => `<button class="info" data-info="${segura ? "Segura" : "Arriesgada"} · ${d.afinidad}% afinidad" aria-label="${segura ? "Segura" : "Arriesgada"}, ${d.afinidad}% afinidad">${iconos.info}</button>`;
const negrita = (motivo, fuerte) => (fuerte ? texto(motivo).replace(texto(fuerte), `<strong>${texto(fuerte)}</strong>`) : texto(motivo));
const seccion = (icono, titulo, cuerpo, hay) => (hay ? `<section class="bloque"><h2>${icono}${titulo}</h2>${cuerpo}</section>` : "");
const carril = (html) => `<div class="carril">${html}</div>`;

const tarjetaMezcla = (m, i) => `
  <article class="ficha" data-mezcla="${i}">
    <div class="ficha-tapa">${mosaico(m.portadas, iconos.aleatorio, "grande")}<button class="ficha-tocar" data-tocar aria-label="Reproducir">${iconos.reproducir}</button></div>
    <b>${texto(m.titulo)}</b><small>${cuenta(m.canciones.length)} · ${duracionLarga(m.duracionMs)}</small>
  </article>`;

const tarjetaNueva = (d) => `
  <article class="ficha ficha-panel" data-nueva="${d.id}">
    ${info(d, d.segura)}
    <div class="ficha-tapa" ${fondo(d.portada)}>${d.muestra ? `<button class="ficha-tocar" data-muestra="${texto(d.muestra)}" aria-label="Escuchar muestra">${iconos.reproducir}</button>` : ""}</div>
    <b>${texto(d.titulo)}</b><small>${texto(d.artista)}${d.anio ? ` · ${d.anio}` : ""}</small>
    <p>${negrita(d.motivo, d.puente)}</p>
    <div class="ficha-botones">
      ${d.enlaces?.youtube ? `<a href="${texto(d.enlaces.youtube)}" target="_blank" rel="noreferrer" aria-label="Abrir en YouTube Music">${iconos.externo}</a>` : ""}
      <button data-estado="${d.estado === "guardado" ? "" : "guardado"}" aria-pressed="${d.estado === "guardado"}" aria-label="Guardar">${iconos.pendiente}</button>
      <button data-estado="descartado" aria-label="No me interesa">${iconos.quitar}</button>
    </div>
  </article>`;

const tarjetaTuya = (d, segura) => {
  const url = portadaURL(d);
  return `
  <article class="ficha ficha-panel" data-tuyo="${d.id}">
    ${info(d, segura)}
    <div class="ficha-tapa" ${fondo(url)}>${url ? "" : iconos.nota}<button class="ficha-tocar" data-tocar aria-label="Reproducir">${iconos.reproducir}</button></div>
    <b>${texto(d.titulo)}</b><small>${texto(d.artista)}${d.anio ? ` · ${d.anio}` : ""}</small>
    <p>${negrita(d.motivo, d.motivoFuerte)}</p>
    <div class="ficha-botones"><span class="chip">${texto(d.etiqueta)}</span><button data-mas aria-label="Más opciones">${puntos}</button></div>
  </article>`;
};

const filaGuardado = (d) => `
  <li data-nueva="${d.id}"><span class="mini-tapa" ${fondo(d.portada)}></span>
    <span class="txt"><b>${texto(d.titulo)}</b><small>${texto(d.artista)}${d.tipo === "disco" ? " · disco" : ""}</small></span>
    ${d.enlaces?.youtube ? `<a class="mas" href="${texto(d.enlaces.youtube)}" target="_blank" rel="noreferrer" aria-label="Abrir en YouTube Music">${iconos.externo}</a>` : ""}
    <button class="mas" data-estado="" aria-label="Quitar de guardados">${iconos.quitar}</button></li>`;

function pintar() {
  const { hoy = [], semana = [], guardados = [] } = nueva;
  const { redescubre = [], arriesgar = [], olvidadas = [] } = tuyos;
  const aviso = nueva.buscando ? "Buscando música nueva para ti…" : nueva.problema || "";
  const carriles = [...$("descubridor").querySelectorAll(".carril")].map((c) => c.scrollLeft);
  $("descubridor").innerHTML = [
    seccion(iconos.aleatorio, "Tus mezclas", carril(mezclas.map(tarjetaMezcla).join("")), mezclas.length),
    aviso ? `<p class="vacio">${texto(aviso)}</p>` : "",
    seccion(iconos.nuevo, "Música nueva para hoy", carril((hoy || []).map(tarjetaNueva).join("")), hoy?.length),
    seccion(iconos.coleccion, "Discos de la semana", carril((semana || []).map(tarjetaNueva).join("")), semana?.length),
    seccion(iconos.escudo, "Redescubre", carril((redescubre || []).map((d) => tarjetaTuya(d, true)).join("")), redescubre?.length),
    seccion(iconos.dado, "Para arriesgarse", carril((arriesgar || []).map((d) => tarjetaTuya(d, false)).join("")), arriesgar?.length),
    seccion(iconos.recuerdo, "Favoritas olvidadas", `<ol class="pistas" id="olvidadas">${(olvidadas || []).map((c, i) => filaCancion(c, i)).join("")}</ol>`, olvidadas?.length),
    seccion(iconos.pendiente, "Guardados para conseguir", `<ol class="guardados">${(guardados || []).map(filaGuardado).join("")}</ol>`, guardados?.length),
  ].join("") || `<p class="vacio">Escucha un poco más de tu colección y aquí aparecerán recomendaciones</p>`;
  // Al volver a dibujar, cada carril queda donde estaba.
  $("descubridor").querySelectorAll(".carril").forEach((c, i) => { c.scrollLeft = carriles[i] || 0; });
  pintarMuestra();
}

async function cargarNueva() {
  clearTimeout(relojBuscando);
  nueva = (await leer("nueva")) || {};
  // El PC busca por detrás (la primera vez del día): se vuelve a preguntar mientras se mira.
  if (nueva.buscando) relojBuscando = setTimeout(() => { if (!$("vista-descubridor").hidden) cargarNueva().then(pintar, () => {}); }, 5000);
}

export async function mostrarDescubridor() {
  const vuelta = app.est?.vuelta ?? 0;
  if (vueltaVista === null) $("descubridor").innerHTML = `<p class="vacio">Cargando…</p>`;
  const [m, t, n] = await Promise.allSettled([leer(`mezclas/${vuelta}`), leer(`descubrir/${vuelta}`), cargarNueva()]);
  if (m.status === "fulfilled") mezclas = m.value || [];
  if (t.status === "fulfilled") tuyos = t.value || {};
  if ([m, t, n].every((x) => x.status === "rejected")) {
    if (vueltaVista === null) $("descubridor").innerHTML = `<p class="vacio">El Descubridor necesita conexión con el PC</p>`;
    return;
  }
  vueltaVista = vuelta;
  pintar();
}

// Llegó un estado: cambió la elección del día («Actualizar», aquí o en el PC) o la muestra.
export function alCambiarEstado() {
  if ($("vista-descubridor").hidden) return;
  if (vueltaVista !== null && app.est?.vuelta !== undefined && app.est.vuelta !== vueltaVista) {
    vueltaVista = app.est.vuelta;
    mostrarDescubridor();
  }
  pintarMuestra();
}
function pintarMuestra() {
  document.querySelectorAll("[data-muestra]").forEach((b) => {
    const si = b.dataset.muestra === app.est?.muestra;
    if (b.classList.contains("sonando") === si) return;
    b.classList.toggle("sonando", si);
    b.innerHTML = si ? iconos.pausa : iconos.reproducir;
  });
}
export function pararMuestra() { if (app.est?.muestra) app.mandar("muestra", ""); }

$("desc-actualizar").innerHTML = iconos.actualizar;
$("desc-actualizar").onclick = () => { app.mandar("otraVuelta"); avisar("Buscando otra selección…"); };

const buscarNueva = (id) => [...(nueva.hoy || []), ...(nueva.semana || []), ...(nueva.guardados || [])].find((d) => d.id === id);
async function marcar(d, estado) {
  try {
    if (d.muestra && d.muestra === app.est?.muestra && estado === "descartado") pararMuestra();
    await hacer("marcarDescubrimiento", { id: d.id, estado });
    avisar(estado === "guardado" ? `«${d.titulo}» guardado para conseguir` : estado === "descartado" ? `No se volverá a recomendar ${d.artista}` : `«${d.titulo}» fuera de guardados`);
    await cargarNueva();
    pintar();
  } catch { avisar("No se pudo guardar"); }
}

function abrirMezcla(m) {
  abrirDetalle({
    clave: `mezcla:${m.clave}`, titulo: m.titulo, portadas: m.portadas, icono: iconos.aleatorio, mezcla: m,
    datos: () => `${cuenta(m.canciones.length)} · ${duracionLarga(m.duracionMs)}`,
    cargar: async () => m.canciones,
  });
}

$("descubridor").addEventListener("click", async (e) => {
  const en = (s) => e.target.closest(s);
  if (en("a")) return;
  if (en("[data-info]")) return avisar(en("[data-info]").dataset.info);
  if (en("[data-muestra]")) {
    const url = en("[data-muestra]").dataset.muestra;
    return app.mandar("muestra", url === app.est?.muestra ? "" : url);
  }
  if (en("[data-nueva]")) {
    const d = buscarNueva(Number(en("[data-nueva]").dataset.nueva));
    if (d && en("[data-estado]")) marcar(d, en("[data-estado]").dataset.estado);
    return;
  }
  if (en("[data-mezcla]")) {
    const m = mezclas[en("[data-mezcla]").dataset.mezcla];
    return en("[data-tocar]") ? tocar(m.canciones, { inicio: m.canciones[0]?.id, alAzar: false }) : abrirMezcla(m);
  }
  if (en("[data-tuyo]")) {
    const id = Number(en("[data-tuyo]").dataset.tuyo);
    const d = [...(tuyos.redescubre || []), ...(tuyos.arriesgar || [])].find((x) => x.id === id);
    if (en("[data-mas]")) return abrirHoja(d.titulo, opcionesDeGrupo(() => leerDisco(d), `«${d.titulo}»`));
    if (!en("[data-tocar]")) return abrirDisco(id);
    try {
      const cs = await leerDisco(d);
      tocar(cs, { inicio: cs[0]?.id, alAzar: false });
    } catch { avisar("No se pudo leer el disco"); }
    return;
  }
  if (en("#olvidadas")) clicEnFila(e, tuyos.olvidadas || []);
});
