// comun.js: lo que usan todas las pantallas del teléfono: avisos, hojas (los menús que
// suben desde abajo), pedidos al PC, el corazón, las estrellas y el menú de una canción.
import { iconos } from "../js/iconos.js";
import { texto } from "../js/formato.js";

export { texto };
export const $ = (id) => document.getElementById(id);
export const reloj = (s) => {
  s = Math.max(0, Math.floor(s || 0));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
};
export const sinAcentos = (t) => String(t || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
export const cuenta = (n) => `${n} ${n === 1 ? "canción" : "canciones"}`;
export const portadaURL = (c, lado = 300) => (c?.portada ? `portada/${c.portada}/${lado}` : "");
export const fondo = (url) => (url ? `style="background-image:url('${texto(url)}')"` : "");
export const puntos = '<svg aria-hidden="true" viewBox="0 0 24 24" fill="currentColor"><circle cx="5" cy="12" r="1.8"/><circle cx="12" cy="12" r="1.8"/><circle cx="19" cy="12" r="1.8"/></svg>';

// Lo que cada pantalla necesita de remoto.js (que las conoce a todas) se deja aquí:
//   est                              el último estado (del PC, o del teléfono si suena aquí)
//   mandar(accion, valor, canciones) una orden para donde suene la música
//   verDisco(id), verArtista(nombre) ir a la Colección
export const app = { est: null, mandar: () => {}, verDisco: () => {}, verArtista: () => {} };

// ---------- Pedidos al PC ----------
async function pedir(ruta, opciones) {
  const r = await fetch(ruta, opciones);
  if (!r.ok) throw new Error(`${ruta}: ${r.status}`);
  return r.json();
}
export const leer = (que) => pedir(`leer/${que}`);
export const leerDisco = async (d) => ((await pedir(`disco/${d.id}`)) || []).map((c) => ({
  ...c, discoId: d.id, disco: d.titulo, portada: d.portada, color: d.color, genero: d.genero,
}));
export const leerDiscos = async () => (await pedir("discos")) || [];
export const hacer = (accion, valor) => pedir(`hacer/${accion}`, { method: "POST", body: JSON.stringify(valor) });
const sinPC = () => avisar("No se pudo: sin conexión con el PC");

// ---------- Reproducir ----------
// Al PC van solo los ids; el teléfono, si suena aquí, usa las canciones enteras.
const ids = (cs) => cs.map((c) => c.id);
export function tocar(canciones, { inicio, alAzar } = {}) {
  if (!canciones.length) return;
  if (alAzar) inicio = canciones[Math.floor(Math.random() * canciones.length)].id;
  app.mandar("reproducir", { canciones: ids(canciones), inicio, alAzar }, canciones);
  avisar("Sonando");
}
export function aContinuacion(canciones, que) {
  app.mandar("aContinuacion", { canciones: ids(canciones) }, canciones);
  avisar(`${que} suena después de la actual`);
}
export function alFinal(canciones, que) {
  app.mandar("alFinal", { canciones: ids(canciones) }, canciones);
  avisar(`${que} al final de la cola`);
}

// ---------- Aviso corto, como el de la app de escritorio ----------
let avisoReloj = null;
export function avisar(t) {
  const a = $("aviso");
  a.textContent = t;
  a.hidden = false;
  a.style.animation = "none";
  void a.offsetWidth;
  a.style.animation = "";
  clearTimeout(avisoReloj);
  avisoReloj = setTimeout(() => { a.hidden = true; }, 2200);
}

// ---------- Hojas ----------
// opciones: [{ icono, texto, detalle?, marcada?, hacer }]. otros: { nombre, nota, cabecera (HTML) }.
let hoja = null;
export function abrirHoja(titulo, opciones, { nombre = "", nota = "", cabecera = "" } = {}) {
  hoja = { nombre, opciones };
  $("hoja-titulo").textContent = titulo;
  $("hoja-contenido").innerHTML = cabecera + opciones.map((o, i) => `
    <button class="opcion" data-o="${i}" ${o.marcada !== undefined ? `role="radio" aria-checked="${o.marcada}"` : ""}>
      ${o.icono || ""}<span>${texto(o.texto)}${o.detalle ? `<small>· ${texto(o.detalle)}</small>` : ""}</span>${o.marcada ? `<span class="marca">✓</span>` : ""}
    </button>`).join("") + (nota ? `<p class="nota">${texto(nota)}</p>` : "");
  $("hoja").hidden = $("hoja-fondo").hidden = false;
}
export function cerrarHoja() {
  hoja = null;
  $("hoja").hidden = $("hoja-fondo").hidden = true;
}
export const hojaAbierta = () => hoja?.nombre ?? null;
$("hoja-fondo").onclick = cerrarHoja;
$("hoja-contenido").addEventListener("click", (e) => {
  const o = hoja?.opciones[e.target.closest("[data-o]")?.dataset.o];
  if (!o) return;
  cerrarHoja();
  o.hacer();
});

// Una hoja con un campo de texto.
function pedirTexto(titulo, boton, alAceptar) {
  abrirHoja(titulo, [], { cabecera: `<form class="hoja-forma"><input type="text" maxlength="80" autocomplete="off" enterkeyhint="done" aria-label="${texto(titulo)}"><button class="primario">${texto(boton)}</button></form>` });
  const forma = $("hoja-contenido").querySelector("form");
  const campo = forma.querySelector("input");
  campo.focus();
  forma.onsubmit = (e) => {
    e.preventDefault();
    const v = campo.value.trim();
    if (!v) return campo.focus();
    cerrarHoja();
    alAceptar(v);
  };
}

// ---------- Favoritas y estrellas ----------
// Lo marcado aquí manda sobre las copias de la canción que haya en pantalla, hasta que el
// PC cuente lo suyo (alLlegarEstado).
const marcas = new Map(); // id → { favorita?, calificacion?, hora }
const ESPERA = 3000; // lo que puede tardar el PC en hacer caso
const valor = (c, campo) => marcas.get(c.id)?.[campo] ?? c[campo];
export const esFavorita = (c) => !!valor(c, "favorita");

// Un id negativo es de una canción que solo está en el iPhone o iPad (app propia): el PC no la conoce,
// así que no lleva corazón, estrellas ni listas.
export const esDelPC = (c) => c.id > 0;

export const corazon = (c, clase = "") => !esDelPC(c) ? "" : `<button class="corazon ${clase} ${esFavorita(c) ? "lleno" : ""}" data-fav="${c.id}" data-titulo="${texto(c.titulo)}" aria-pressed="${esFavorita(c)}" aria-label="Favorita">${iconos.corazon}</button>`;

function pintarCorazones(id, si) {
  document.querySelectorAll(`[data-fav="${id}"]`).forEach((b) => {
    b.classList.toggle("lleno", si);
    b.setAttribute("aria-pressed", String(si));
  });
}

export function marcarFavoritas(canciones, si, que) {
  for (const c of canciones) {
    marcas.set(c.id, { ...marcas.get(c.id), favorita: si, hora: Date.now() });
    pintarCorazones(c.id, si);
  }
  app.mandar("favorita", { si, canciones: canciones.map(({ id, titulo }) => ({ id, titulo })) });
  avisar(`${que} ${si ? "en" : "fuera de"} Favoritas`);
}

// Un solo oyente para todos los corazones; en captura, para que no suene la fila.
document.addEventListener("click", (e) => {
  const b = e.target.closest?.("[data-fav]");
  if (!b) return;
  e.stopPropagation();
  marcarFavoritas([{ id: Number(b.dataset.fav), titulo: b.dataset.titulo }], !b.classList.contains("lleno"), `«${b.dataset.titulo}»`);
}, true);

export function alLlegarEstado(est) {
  for (const c of [est.cancion, ...(est.cola || [])]) {
    const m = c && marcas.get(c.id);
    if (!m || Date.now() - m.hora < ESPERA || c.favorita === undefined) continue;
    marcas.set(c.id, { favorita: c.favorita, calificacion: c.calificacion, hora: 0 });
    pintarCorazones(c.id, c.favorita);
  }
}

function filaEstrellas(c) {
  const n = valor(c, "calificacion") || 0;
  return `<div class="estrellas" role="group" aria-label="Calificación">${[1, 2, 3, 4, 5].map((k) => `<button data-estrella="${k}" class="${k <= n ? "llena" : ""}" aria-label="${k} de 5">★</button>`).join("")}</div>`;
}
function conectarEstrellas(c) {
  $("hoja-contenido").querySelectorAll("[data-estrella]").forEach((b) => {
    b.onclick = () => {
      const k = Number(b.dataset.estrella);
      const n = valor(c, "calificacion") === k ? 0 : k; // la misma estrella la borra
      marcas.set(c.id, { ...marcas.get(c.id), calificacion: n, hora: Date.now() });
      app.mandar("calificar", { id: c.id, n });
      b.parentElement.querySelectorAll("button").forEach((x) => x.classList.toggle("llena", Number(x.dataset.estrella) <= n));
    };
  });
}

// ---------- Listas ----------
async function agregarA(lista, canciones, que) {
  try {
    const n = await hacer("agregarALista", { id: lista.id, canciones: ids(canciones) });
    if (!n) avisar(canciones.length === 1 ? `Ya estaba en «${lista.nombre}»` : `Ya estaban en «${lista.nombre}»`);
    else avisar(canciones.length === 1 ? `${que} en «${lista.nombre}»` : `${cuenta(n)} en «${lista.nombre}»`);
  } catch { sinPC(); }
}

export function nuevaLista(canciones, alCrear) {
  pedirTexto("Nueva lista", "Crear", async (nombre) => {
    try {
      await hacer("crearLista", { nombre, canciones: ids(canciones) });
      avisar(`Lista «${nombre}» creada`);
      alCrear?.();
    } catch { sinPC(); }
  });
}

async function elegirLista(canciones, que) {
  try {
    const [listas, dentro] = await Promise.all([leer("listas"), canciones.length === 1 ? leer(`listasDe/${canciones[0].id}`) : []]);
    abrirHoja("Agregar a lista", [
      { icono: iconos.mas, texto: "Nueva lista…", hacer: () => nuevaLista(canciones) },
      ...listas.filter((l) => l.tipo === "manual" || l.tipo === "pendientes").map((l) => ({
        icono: l.tipo === "pendientes" ? iconos.pendiente : iconos.lista, texto: l.nombre, detalle: String(l.canciones),
        marcada: (dentro || []).includes(l.id), hacer: () => agregarA(l, canciones, que),
      })),
    ]);
  } catch { sinPC(); }
}

export async function agregarAPendientes(canciones, que) {
  try {
    const p = (await leer("listas")).find((l) => l.tipo === "pendientes");
    if (p) await agregarA(p, canciones, que);
  } catch { sinPC(); }
}

// Opciones para varias canciones a la vez (un disco, una lista, una mezcla). «obtener»
// las busca recién cuando se elige algo.
export function opcionesDeGrupo(obtener, que) {
  const con = (fn) => async () => {
    try { fn(await obtener()); } catch { sinPC(); }
  };
  return [
    { icono: iconos.aContinuacion, texto: "Reproducir a continuación", hacer: con((cs) => aContinuacion(cs, que)) },
    { icono: iconos.alFinal, texto: "Agregar al final de la cola", hacer: con((cs) => alFinal(cs, que)) },
    { icono: iconos.corazon, texto: "Agregar a Favoritas", hacer: con((cs) => marcarFavoritas(cs, true, que)) },
    { icono: iconos.pendiente, texto: "Agregar a Pendientes", hacer: con((cs) => agregarAPendientes(cs, que)) },
    { icono: iconos.lista, texto: "Agregar a lista…", hacer: con((cs) => elegirLista(cs, que)) },
  ];
}

// El menú «⋯» de una canción. extra: opciones propias de la pantalla (van arriba);
// enDisco: ya se está viendo su disco; sonando: es la que suena (no se encola).
export function menuCancion(c, { extra = [], enDisco = false, sonando = false } = {}) {
  const que = `«${c.titulo || "Sin título"}»`;
  const si = esFavorita(c);
  const verDisco = c.discoId && !enDisco ? [{ icono: iconos.coleccion, texto: "Ver el disco", detalle: c.disco, hacer: () => app.verDisco(c.discoId) }] : [];
  if (!esDelPC(c)) return abrirHoja(c.titulo || "Canción", [...extra, ...(sonando ? [] : opcionesDeGrupo(async () => [c], que).slice(0, 2)), ...verDisco]);
  abrirHoja(c.titulo || "Canción", [
    ...extra,
    ...opcionesDeGrupo(async () => [c], que).filter((_, i) => i > 2 || (!sonando && i < 2)),
    { icono: iconos.corazon, texto: si ? "Quitar de Favoritas" : "Agregar a Favoritas", hacer: () => marcarFavoritas([c], !si, que) },
    ...verDisco,
  ], { cabecera: filaEstrellas(c) });
  conectarEstrellas(c);
}
