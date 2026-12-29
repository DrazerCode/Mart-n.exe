// coleccion.js: Colección en el teléfono: los discos (ordenar, filtrar por género y buscar,
// también canciones), las listas, y el detalle: una sola pantalla para un disco, una lista
// o una mezcla del Descubridor.
import { iconos } from "../js/iconos.js";
import { duracionLarga } from "../js/formato.js";
import { ORDENES, ordenar, olvidarAzar } from "../js/coleccion/ordenes.js";
import {
  $, app, texto, reloj, sinAcentos, cuenta, portadaURL, fondo, puntos, avisar, abrirHoja, corazon,
  leer, leerDisco, leerDiscos, hacer, tocar, aContinuacion, alFinal, nuevaLista, opcionesDeGrupo, menuCancion,
} from "./comun.js";

// ---------- Discos ----------
let discos = null;
let canciones = null; // toda la colección: se pide la primera vez que se busca
let orden = ORDENES[localStorage.getItem("remoto.orden")] ? localStorage.getItem("remoto.orden") : "artista";
let genero = "";

// La primera vez espera; después muestra lo que ya tenía y lo pone al día por detrás.
export async function discosDeLaColeccion() {
  const pedido = leerDiscos().then((nuevos) => {
    const cambio = !discos || JSON.stringify(nuevos) !== discos.crudo;
    if (cambio) {
      discos = nuevos;
      Object.defineProperty(discos, "crudo", { value: JSON.stringify(nuevos) }); // sin el número de «Al azar»
      canciones = null;
    }
    return cambio;
  });
  if (!discos) await pedido;
  else pedido.then((cambio) => cambio && !$("discos").hidden && pintarDiscos(), () => {});
  return discos;
}

async function cargarDiscos() {
  if (!discos) $("discos").innerHTML = `<p class="vacio">Cargando…</p>`;
  try {
    await discosDeLaColeccion();
    pintarDiscos();
  } catch {
    $("discos").innerHTML = `<p class="vacio">No se pudo leer la colección</p>`;
  }
}

const tarjetaDisco = (d) => {
  const url = portadaURL(d);
  return `<button class="tarjeta" data-disco="${d.id}">
    <div class="tapa" ${fondo(url)}>${url ? "" : iconos.nota}</div>
    <b>${texto(d.titulo || "Sin título")}</b><span>${texto(d.artista)}</span>
  </button>`;
};

const MAX_CANCIONES = 30;
let halladas = []; // canciones que calzan con lo buscado
function pintarDiscos() {
  $("orden").innerHTML = `${iconos.ordenar}<span>${ORDENES[orden].nombre}</span>`;
  $("genero").innerHTML = `${iconos.filtro}<span>${texto(genero || "Género")}</span>`;
  $("genero").setAttribute("aria-pressed", String(!!genero));
  const q = sinAcentos($("buscar").value.trim());
  let lista = genero ? discos.filter((d) => d.genero === genero) : discos;
  if (q) lista = lista.filter((d) => sinAcentos(`${d.titulo} ${d.artista} ${d.anio || ""} ${d.genero}`).includes(q));
  halladas = q.length > 1 && canciones ? canciones.filter((c) => (!genero || c.genero === genero) && sinAcentos(c.titulo).includes(q)).slice(0, MAX_CANCIONES) : [];
  $("discos").innerHTML = ordenar(lista, orden).map(tarjetaDisco).join("")
    + (halladas.length ? `<h2 class="subtitulo">Canciones</h2><ol class="pistas" id="halladas">${halladas.map((c, i) => filaCancion(c, i)).join("")}</ol>` : "")
    || `<p class="vacio">${q ? `Nada con «${texto($("buscar").value.trim())}»` : "La colección está vacía"}</p>`;
}

$("buscar").addEventListener("input", async () => {
  if (discos) pintarDiscos();
  if (!canciones && $("buscar").value.trim().length > 1) {
    canciones = [];
    try { canciones = (await leer("canciones")) || []; pintarDiscos(); } catch { canciones = null; }
  }
});
$("orden").onclick = () => abrirHoja("Ordenar", Object.entries(ORDENES).map(([clave, o]) => ({
  texto: o.nombre,
  marcada: clave === orden,
  hacer: () => {
    if (clave === "azar") olvidarAzar(discos || []);
    orden = clave;
    localStorage.setItem("remoto.orden", clave);
    if (discos) pintarDiscos();
  },
})));
$("genero").onclick = () => {
  const generos = [...new Set((discos || []).map((d) => d.genero).filter(Boolean))].sort((a, b) => a.localeCompare(b, "es"));
  abrirHoja("Género", ["", ...generos].map((g) => ({ texto: g || "Todos", marcada: g === genero, hacer: () => { genero = g; pintarDiscos(); } })));
};
$("discos").addEventListener("click", (e) => {
  const b = e.target.closest("[data-disco]");
  if (b) return abrirDisco(Number(b.dataset.disco));
  clicEnFila(e, halladas);
});

export function buscarEnColeccion(t) {
  genero = "";
  $("buscar").value = t;
  elegirSeccion("discos");
}

// ---------- Listas ----------
let listas = [];
const iconoLista = (l) => ({ pendientes: iconos.pendiente, favoritas: iconos.corazon, inteligente: iconos.inteligente, marca: iconos.marca })[l.tipo] || iconos.lista;
export function mosaico(portadas, icono, clase = "") {
  const p = (portadas || []).filter(Boolean);
  const partes = p.length >= 4 ? p.slice(0, 4) : p.slice(0, 1);
  return `<div class="mosaico ${clase} ${partes.length === 4 ? "cuatro" : ""}">${partes.map((x) => `<i ${fondo(`portada/${x}/300`)}></i>`).join("") || icono}</div>`;
}

export async function cargarListas() {
  try {
    listas = (await leer("listas")) || [];
  } catch {
    $("listas").innerHTML = `<p class="vacio">No se pudieron leer las listas</p>`;
    return;
  }
  $("listas").innerHTML = listas.map((l) => `
    <button class="fila-lista" data-lista="${l.id}">${mosaico(l.portadas, iconoLista(l))}
      <span><b>${texto(l.nombre)}</b><small>${cuenta(l.canciones)}${l.canciones ? ` · ${duracionLarga(l.duracionMs)}` : ""}</small></span>
    </button>`).join("")
    + `<button class="fila-lista" id="nueva-lista"><div class="mosaico">${iconos.mas}</div><span><b>Nueva lista…</b></span></button>`;
  $("nueva-lista").onclick = () => nuevaLista([], cargarListas);
}
$("listas").addEventListener("click", (e) => {
  const l = listas.find((x) => x.id === Number(e.target.closest("[data-lista]")?.dataset.lista));
  if (l) abrirLista(l);
});

function abrirLista(l) {
  abrirDetalle({
    clave: `lista:${l.id}`,
    titulo: l.nombre,
    datos: (cs) => `${cuenta(cs.length)}${cs.length ? ` · ${duracionLarga(cs.reduce((s, c) => s + (c.duracionMs || 0), 0))}` : ""}`,
    portadas: l.portadas,
    icono: iconoLista(l),
    lista: l,
    cargar: async () => (await leer(`lista/${l.id}`)) || [],
  });
}

// ---------- Discos | Listas ----------
let seccion = localStorage.getItem("remoto.seccion") === "listas" ? "listas" : "discos";
function elegirSeccion(s) {
  seccion = s;
  localStorage.setItem("remoto.seccion", s);
  document.querySelectorAll("[data-seccion]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.seccion === s)));
  $("seccion-discos").hidden = s !== "discos";
  $("listas").hidden = s !== "listas";
  if (s === "discos") cargarDiscos(); else cargarListas();
}
document.querySelectorAll("[data-seccion]").forEach((b) => { b.onclick = () => elegirSeccion(b.dataset.seccion); });
export const mostrarColeccion = () => elegirSeccion(seccion);

// ---------- Detalle: un disco, una lista o una mezcla ----------
let detalle = null; // { clave, titulo, datos, portadas, icono, cargar, disco?, lista?, mezcla? }
let pistas = [];
let alAbrir = () => {};
export const alAbrirDetalle = (fn) => { alAbrir = fn; };

export async function abrirDisco(id) {
  let d;
  try { d = (await discosDeLaColeccion()).find((x) => x.id === Number(id)); } catch { /* sin conexión */ }
  if (!d) return avisar("No se pudo abrir el disco");
  abrirDetalle({
    clave: `disco:${d.id}`,
    titulo: d.titulo || "Sin título",
    datos: () => [d.artista, d.anio || "", d.genero].filter(Boolean).join(" · "),
    portadas: [d.portada],
    icono: iconos.nota,
    disco: d,
    cargar: () => leerDisco(d),
  });
}

export async function abrirDetalle(d) {
  detalle = d;
  pistas = [];
  const varias = (d.portadas || []).filter(Boolean).length >= 4;
  const una = !varias && d.portadas?.[0];
  $("detalle-portada").innerHTML = una ? "" : mosaico(d.portadas, d.icono, "grande");
  $("detalle-portada").style.backgroundImage = una ? `url("portada/${una}/600")` : "";
  $("detalle-titulo").textContent = d.titulo;
  $("detalle-datos").textContent = d.datos([]);
  $("detalle-pistas").innerHTML = "";
  alAbrir();
  await recargarDetalle();
}

async function recargarDetalle() {
  const d = detalle;
  let nuevas;
  try { nuevas = await d.cargar(); } catch { nuevas = null; }
  if (detalle !== d) return; // se abrió otro mientras llegaba
  if (!nuevas) { $("detalle-pistas").innerHTML = `<li class="vacio">No se pudieron leer las canciones</li>`; return; }
  pistas = nuevas;
  $("detalle-datos").textContent = d.datos(pistas);
  pintarPistas();
}

export function filaCancion(c, i, { numero = "", sinArtista = false, detalle: extra = "" } = {}) {
  const url = portadaURL(c);
  const bajo = extra || (sinArtista ? "" : [c.artista, c.disco].filter(Boolean).join(" · "));
  return `<li data-i="${i}" data-cancion="${c.id}" class="${app.est?.cancion?.id === c.id ? "sonando" : ""}">
    <button class="tocar">${numero ? `<span class="num mono">${numero}</span>` : `<span class="mini-tapa" ${fondo(url)}></span>`}
      <span><b>${texto(c.titulo || "Sin título")}</b>${bajo ? `<small>${texto(bajo)}</small>` : ""}</span>
      <small class="mono">${reloj((c.duracionMs || 0) / 1000)}</small></button>
    ${corazon(c)}
    <button class="mas" aria-label="Más opciones">${puntos}</button>
  </li>`;
}

// Clic en una fila de canción: suena toda la lista desde ahí; «⋯» abre su menú.
export function clicEnFila(e, lista, opciones) {
  const c = lista[e.target.closest("li[data-i]")?.dataset.i];
  if (!c) return;
  if (e.target.closest(".mas")) return menuCancion(c, opciones?.(c));
  tocar(lista, { inicio: c.id });
}

function pintarPistas() {
  const { disco } = detalle;
  const variosCD = new Set(pistas.map((c) => c.numDisco || 1)).size > 1;
  $("detalle-pistas").innerHTML = pistas.map((c, i) => filaCancion(c, i, disco ? {
    numero: `${variosCD ? `${c.numDisco || 1}.` : ""}${c.pista || i + 1}`,
    sinArtista: true,
    detalle: c.artista !== disco.artista ? c.artista : "",
  } : {})).join("") || `<li class="vacio">Sin canciones</li>`;
}

export function marcarSonando(id) {
  document.querySelectorAll("li[data-cancion]").forEach((li) => li.classList.toggle("sonando", Number(li.dataset.cancion) === id));
}

$("detalle-pistas").addEventListener("click", (e) => clicEnFila(e, pistas, (c) => {
  const l = detalle.lista;
  const quitar = l && (l.tipo === "manual" || l.tipo === "pendientes");
  return {
    enDisco: !!detalle.disco,
    extra: quitar ? [{ icono: iconos.quitar, texto: `Quitar de «${l.nombre}»`, hacer: async () => {
      try {
        await hacer("quitarDeLista", { id: l.id, canciones: [c.id] });
        avisar(`«${c.titulo}» fuera de «${l.nombre}»`);
        recargarDetalle();
      } catch { avisar("No se pudo quitar"); }
    } }] : [],
  };
}));

const que = () => `«${detalle.titulo}»`;
$("detalle-tocar").onclick = () => tocar(pistas, { inicio: pistas[0]?.id, alAzar: false });
$("detalle-azar").onclick = () => tocar(pistas, { alAzar: true });
$("detalle-siguiente").onclick = () => pistas.length && aContinuacion(pistas, que());
$("detalle-final").onclick = () => pistas.length && alFinal(pistas, que());
$("detalle-mas").onclick = () => abrirHoja(detalle.titulo, [
  ...opcionesDeGrupo(async () => pistas, que()).slice(2),
  ...(detalle.mezcla ? [{ icono: iconos.guardar, texto: "Guardar como lista…", hacer: () => nuevaLista(pistas) }] : []),
]);
