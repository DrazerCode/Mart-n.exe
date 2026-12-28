// guardado.js: qué canciones se guardan en el teléfono, sus marcas verdes y la pantalla «En este iPhone».
//
// Hay dos grupos: las elegidas a mano (un disco o una lista, con el botón de descargar) y las
// automáticas (favoritas, lo más escuchado, las que tienen acordes y las listas marcadas).
// Bajarlas y borrarlas es trabajo de Guardadas.swift; aquí solo se decide cuáles.
import { iconos } from "./js/iconos.js";
import { numero, peso } from "./js/formato.js";
import { pedir } from "./puente.js";
import { aparato, bajada, estado, guardada, yaEstaba } from "./estado.js";
import { $, abrirHoja, avisar, cuenta, esDelPC, fondo, leer, portadaURL, texto } from "./remoto/comun.js";
import { abrirDisco } from "./remoto/coleccion.js";

const MAS_ESCUCHADAS = 50;
const leerAjuste = (clave, deFabrica) => { try { return JSON.parse(localStorage.getItem(clave)) ?? deFabrica; } catch { return deFabrica; } };
const guardarAjustes = () => {
  localStorage.setItem("guardado.reglas", JSON.stringify(reglas));
  localStorage.setItem("guardado.manuales", JSON.stringify([...manuales]));
  localStorage.setItem("guardado.automaticas", JSON.stringify([...automaticas]));
};
const reglas = leerAjuste("guardado.reglas", { favoritas: false, escuchadas: false, acordes: false, listas: [] });
const manuales = new Set(leerAjuste("guardado.manuales", []));      // ids elegidos a mano
let automaticas = new Set(leerAjuste("guardado.automaticas", []));  // ids que entraron por una regla
let catalogo = new Map(); // id → canción
let listas = [];

// ---------- Ponerse al día con el PC ----------
let leidoEn = 0;
let enCurso = null;
export function sincronizar({ ya = false } = {}) {
  if (!estado.conectado || (!ya && Date.now() - leidoEn < 5 * 60e3)) return enCurso;
  enCurso = (enCurso || Promise.resolve()).then(ponerAlDia).catch(() => { /* se cortó: queda como estaba */ });
  return enCurso;
}
async function ponerAlDia() {
  const todas = (await leer("canciones")) || [];
  const canciones = todas.filter(esDelPC); // las que solo están en el aparato no se bajan
  if (!estado.conectado || !canciones.length) return;
  catalogo = new Map(todas.map((c) => [c.id, c]));
  listas = (await leer("listas")) || [];
  // Leer cada lista la deja copiada en el teléfono (Servidor.swift), para verla sin PC.
  const deLista = new Map();
  for (const l of listas) deLista.set(l.id, (await leer(`lista/${l.id}`)) || []);
  if (!estado.conectado) return; // lo leído pudo ser la copia vieja: no se borra nada por ella

  const quiero = new Set();
  const sumar = (cs) => cs.forEach((c) => quiero.add(c.id));
  if (reglas.favoritas) sumar(listas.filter((l) => l.tipo === "favoritas").flatMap((l) => deLista.get(l.id)));
  if (reglas.escuchadas) sumar(canciones.filter((c) => c.escuchas > 0).sort((a, b) => b.escuchas - a.escuchas).slice(0, MAS_ESCUCHADAS));
  if (reglas.acordes) sumar(canciones.filter((c) => c.tieneAcordes));
  for (const id of reglas.listas) sumar(deLista.get(id) || []);

  const sobran = [...automaticas].filter((id) => !quiero.has(id) && !manuales.has(id));
  automaticas = quiero;
  guardarAjustes();
  leidoEn = Date.now();
  if (sobran.length) pedir("quitar", { ids: sobran });
  // También las elegidas a mano que falten (se cortó la descarga, o la app se instaló de nuevo).
  pedir("guardar", { canciones: [...new Set([...manuales, ...quiero])].map((id) => catalogo.get(id)).filter((c) => c && !guardada(c.id)) });
  if (!$("vista-guardado").hidden) pintarGuardado();
}

async function conCatalogo() {
  if (!catalogo.size) catalogo = new Map(((await leer("canciones")) || []).map((c) => [c.id, c]));
  return catalogo;
}

// ---------- Avisos de Swift ----------
export function cambioGuardadas({ pesos, ...descarga }) {
  estado.pesos = pesos;
  estado.descarga = descarga;
  pintarMarcas();
  if (!$("vista-guardado").hidden) pintarGuardado();
}

export function cambioBiblioteca(b) {
  estado.biblioteca = { ...b, iguales: new Set(b.iguales) };
  catalogo = new Map(); // se vuelve a leer con las canciones nuevas
  pintarMarcas();
  if (!$("vista-guardado").hidden) mostrarGuardado();
}

// ---------- Marcas verdes ----------
// Las filas y tarjetas las dibujan las pantallas del Remoto; aquí se les agrega la marca.
let porDisco = new Map(); // disco → cuántas de sus canciones están guardadas
let soloGuardados = null; // el filtro «En el iPhone»; null = solo cuando no está el PC
const filtrando = () => soloGuardados ?? !estado.conectado;
export function cambioConexion() { soloGuardados = null; pintarMarcas(); }

let pedidoMarcas = 0;
export function pintarMarcas() {
  cancelAnimationFrame(pedidoMarcas);
  pedidoMarcas = requestAnimationFrame(async () => {
    try { await conCatalogo(); } catch { /* sin catálogo todavía */ }
    porDisco = new Map();
    for (const c of catalogo.values()) {
      const d = guardada(c.id) && c.discoId;
      if (d) porDisco.set(d, (porDisco.get(d) || 0) + 1);
    }
    marcar();
    pintarDetalle();
  });
}
function marcar() {
  document.querySelectorAll("li[data-cancion]").forEach((li) => {
    li.classList.toggle("guardada", guardada(li.dataset.cancion));
    li.classList.toggle("bajando-ahora", estado.descarga.trabajando && estado.descarga.fila[0] === Number(li.dataset.cancion));
  });
  document.querySelectorAll(".tarjeta[data-disco]").forEach((t) => t.classList.toggle("guardada", porDisco.has(Number(t.dataset.disco))));
  $("discos").classList.toggle("solo-guardados", filtrando());
  $("solo-guardados").setAttribute("aria-pressed", String(filtrando()));
  const tarjetas = $("discos").querySelectorAll(".tarjeta");
  $("sin-guardados").hidden = !filtrando() || !tarjetas.length || !!$("discos").querySelector(".tarjeta.guardada, .pistas .guardada");
}
$("solo-guardados").innerHTML = `${iconos.descargar}<span>En el ${aparato}</span>`;
$("solo-guardados").onclick = () => { soloGuardados = !filtrando(); marcar(); };
$("sin-guardados").textContent = `Nada guardado en el ${aparato}`;
new MutationObserver(() => { marcar(); pintarDetalle(); }).observe(document.body, { subtree: true, childList: true });

// ---------- El botón de guardar de un disco o una lista ----------
const idsDelDetalle = () => [...$("detalle-pistas").querySelectorAll("li[data-cancion]")].map((li) => Number(li.dataset.cancion));
let visto = "";
function pintarDetalle() {
  if ($("vista-detalle").hidden) return;
  const ids = idsDelDetalle();
  const listas = ids.filter(guardada).length;
  const faltan = ids.filter((id) => estado.descarga.fila.includes(id)).length;
  const clave = [ids.length, ids.every(yaEstaba), listas, faltan, ids[0], estado.conectado].join();
  if (clave === visto) return; // el observador de arriba vuelve a llamar por lo que se cambia aquí
  visto = clave;
  const todas = ids.length > 0 && listas === ids.length;
  const b = $("detalle-guardar");
  b.hidden = !ids.length || ids.every(yaEstaba) || (!estado.conectado && !ids.some(bajada));
  $("detalle-mas").hidden = ids[0] < 0; // todo lo de ese menú es del PC
  b.innerHTML = iconos.descargar;
  b.classList.toggle("lleno", todas);
  b.setAttribute("aria-label", todas ? `Quitar del ${aparato}` : `Guardar en el ${aparato}`);
  $("detalle-bajando").hidden = !faltan;
  $("detalle-bajando").innerHTML = faltan ? `${iconos.descargar}<div><p><span>${estado.conectado ? `Guardando en el ${aparato}` : "En pausa, sin PC"}</span><span class="mono">${listas} / ${ids.length}</span></p><div class="avance"><i style="width:${(listas / ids.length) * 100}%"></i></div></div>` : "";
}
$("detalle-guardar").onclick = async () => {
  const ids = idsDelDetalle();
  const nombre = `«${$("detalle-titulo").textContent}»`;
  const enTelefono = ids.filter((id) => bajada(id) || estado.descarga.fila.includes(id));
  if (ids.some((id) => !enTelefono.includes(id) && !yaEstaba(id)) && estado.conectado) {
    const c = await conCatalogo();
    ids.forEach((id) => manuales.add(id));
    guardarAjustes();
    pedir("guardar", { canciones: ids.filter((id) => !yaEstaba(id)).map((id) => c.get(id)).filter(Boolean) });
    return avisar(`Guardando ${nombre}`);
  }
  abrirHoja(nombre, [{ icono: iconos.borrar, texto: `Quitar del ${aparato}`, hacer: () => {
    ids.forEach((id) => manuales.delete(id));
    guardarAjustes();
    const fuera = enTelefono.filter((id) => !automaticas.has(id));
    pedir("quitar", { ids: fuera });
    avisar(fuera.length === enTelefono.length ? `${nombre} fuera del ${aparato}` : `${cuenta(enTelefono.length - fuera.length)} siguen por «Guardar automáticamente»`);
  } }]);
};

// ---------- La pantalla «En este iPhone» ----------
$("guardado-titulo").textContent = `En este ${aparato}`;
export async function mostrarGuardado() {
  pintarGuardado();
  try {
    await conCatalogo();
    listas = (await leer("listas")) || [];
  } catch { /* sin PC y sin copia */ }
  pintarGuardado();
}

const enGB = (bytes) => (bytes >= 1e9 ? `${(bytes / 1e9).toLocaleString("es-CL", { maximumFractionDigits: 1 })} GB` : peso(bytes) || "0 MB");
function pintarGuardado() {
  const ids = Object.keys(estado.pesos).map(Number);
  const suma = (cuales) => cuales.reduce((s, id) => s + estado.pesos[id], 0);
  const total = suma(ids);
  const auto = suma(ids.filter((id) => automaticas.has(id) && !manuales.has(id)));
  const { fila, total: pedidas } = estado.descarga;

  const REGLAS = [
    ["favoritas", iconos.corazon, "Favoritas", reglas.favoritas],
    ["escuchadas", iconos.recuerdo, "Lo más escuchado", reglas.escuchadas],
    ["acordes", iconos.pua, "Cancionero", reglas.acordes],
    ...listas.filter((l) => l.tipo !== "favoritas").map((l) => [`lista:${l.id}`, iconos.lista, l.nombre, reglas.listas.includes(l.id)]),
  ];

  const discos = new Map();
  for (const id of ids) {
    const c = catalogo.get(id);
    const d = c?.discoId || 0;
    if (!discos.has(d)) discos.set(d, { id: d, titulo: c ? c.disco || "Sin disco" : "Ya no están en el PC", artista: c?.artista || "", portada: c?.portada, n: 0, bytes: 0 });
    discos.get(d).n++;
    discos.get(d).bytes += estado.pesos[id];
  }

  $("guardado").innerHTML = `
    <section class="caja">
      <p class="espacio"><b>${enGB(total)}</b><span>${numero(ids.length)} ${ids.length === 1 ? "canción" : "canciones"}</span></p>
      <div class="reparto"><i style="flex:${auto}"></i><i style="flex:${total - auto}"></i></div>
      <p class="leyenda"><span>Automático</span><span>Elegido por ti</span></p>
      ${fila.length ? `<div class="bajando">${iconos.descargar}<div><p><span>${estado.conectado ? "Guardando" : "En pausa, sin PC"}</span><span class="mono">${pedidas - fila.length} / ${pedidas}</span></p><div class="avance"><i style="width:${((pedidas - fila.length) / pedidas) * 100}%"></i></div></div></div>` : ""}
    </section>
    <section class="caja reglas musica-propia"><button id="permiso">${iconos.nota}<span>Música del ${aparato}</span><small>${{ si: cuenta(estado.biblioteca.total), falta: "Permitir", no: "Sin permiso" }[estado.biblioteca.permiso] || ""}</small></button></section>
    <h2>Guardar automáticamente</h2>
    <section class="caja reglas">${REGLAS.map(([id, icono, nombre, si]) => `<button role="switch" aria-checked="${si}" data-regla="${id}">${icono}<span>${texto(nombre)}</span><i></i></button>`).join("")}</section>
    ${discos.size ? `<h2>Discos</h2><div class="guardado-discos">${[...discos.values()].sort((a, b) => a.artista.localeCompare(b.artista, "es")).map((d) => `
      <button data-disco="${d.id}"><span class="mini-tapa" ${fondo(portadaURL(d))}></span><span><b>${texto(d.titulo)}</b><small>${[texto(d.artista), cuenta(d.n)].filter(Boolean).join(" · ")}</small></span><small class="mono">${peso(d.bytes)}</small></button>`).join("")}</div>` : ""}`;
}
$("guardado").addEventListener("click", (e) => {
  const d = Number(e.target.closest("[data-disco]")?.dataset.disco);
  if (d) return abrirDisco(d);
  if (e.target.closest("#permiso")) return estado.biblioteca.permiso === "si" ? undefined : pedir("permisoBiblioteca");
  const id = e.target.closest("[data-regla]")?.dataset.regla;
  if (!id) return;
  if (!estado.conectado) return avisar("Para cambiarlo hace falta el PC");
  if (id.startsWith("lista:")) {
    const n = Number(id.slice(6));
    reglas.listas = reglas.listas.includes(n) ? reglas.listas.filter((x) => x !== n) : [...reglas.listas, n];
  } else reglas[id] = !reglas[id];
  guardarAjustes();
  pintarGuardado();
  sincronizar({ ya: true });
});
