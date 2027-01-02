// Videojuegos › Físicos: el mueble con los cartuchos y discos de Martin, de lomo, cada consola junto
// a los suyos. Al lado, la ficha del elegido: estado, avance, datos y bitácora.
// Lo que se calcula sin pantalla está en videojuegos/fisicos.js; los datos, en internal/juegos/fisicos.go.
import { llamar } from "../go.js";
import { avisar, confirmar, menuContextual, pedirTexto, preguntar } from "../aviso.js";
import { cuantos, numero, plano, texto } from "../formato.js";
import { iconos } from "../iconos.js";
import { colorDeCaja, partirTitulo } from "../videojuegos/catalogo.js";
import { elegirFisico } from "../videojuegos/elegir-fisico.js";
import { EPOCAS, epocaDe } from "../videojuegos/epocas.js";
import { leerFecha, mostrarFecha } from "../videojuegos/fechas.js";
import { ESTADOS, altoLomo, anchoLomo, conAvance, delMueble, elegir, formaCaja, franjaDe, letraLomo, mueblesDe, pie, porConsola, tituloLomo } from "../videojuegos/fisicos.js";
import { elegirLomo } from "../videojuegos/elegir-lomo.js";
import { colorDeSaga } from "../videojuegos/sagas.js";
import { conPremio } from "../videojuegos/premio.js";
import { consolaDe, htmlConsola, mover, vitrinaDe } from "../videojuegos/vitrina.js";

const memoria = { elegido: 0, busqueda: "", estado: "", consola: "", epoca: "" }; // mientras la app está abierta
const S = "videojuegos.Servicio.";
const CLAVE = "fisicos.mueble"; // se vuelve al último que se miró

export const paginaFisicos = () => `
  <div class="juegos">
    <header class="cabecera-coleccion">
      <div><h2 class="titulo-pagina">Físicos</h2><p class="apagado" id="resumen">&nbsp;</p></div>
      <button class="boton principal con-icono" id="agregar">${iconos.mas}Agregar juego</button>
    </header>
    <div class="herramientas" id="herramientas" hidden>
      <label class="buscador">${iconos.buscar}<input id="buscar" type="search" placeholder="Buscar juego…" aria-label="Buscar juego"></label>
      <div class="chips" id="chips"></div>
    </div>
    <div class="estante" id="estante" hidden>
      <div class="muebles">
        <div class="pestanas vt-pestanas" role="tablist" id="muebles"></div>
        <div class="mueble" id="mueble" role="tabpanel"></div>
      </div>
      <aside class="panel ficha-juego ficha-fisico" id="ficha" aria-label="Juego elegido"></aside>
    </div>
  </div>`;

// Con su lomo real, es esa imagen. Sin él se dibuja: la franja de su consola, y debajo el color de
// su saga, un corte de su portada o un color propio.
function lomo(f) {
  const medidas = `--alto:${altoLomo(f.consola)}px;--ancho:${anchoLomo(f.consola)}px;--pie:${pie(f)}%`;
  const abre = (clase, estilo) => `<button class="lomo ${clase} ${f.estado} ${pie(f) ? "con-avance" : ""}" data-fisico="${f.id}" title="${texto(f.titulo)}" aria-label="${texto(f.titulo)}" style="${medidas}${estilo}">`;
  if (f.lomo) return `${abre("real", "")}<img src="/juegos/portada/${f.lomo}" alt="" draggable="false"></button>`;
  const saga = colorDeSaga(f.titulo), franja = franjaDe(f.consola), titulo = tituloLomo(f.titulo, f.consola), letra = letraLomo(titulo, f.consola);
  const fondo = saga ? `;--caja:${saga.fondo};--tinta:${saga.tinta}` : `;--caja:${colorDeCaja(f.titulo)}${f.portada ? `;--corte:url(/juegos/portada/${f.portada})` : ""}`;
  return `${abre(!saga && f.portada ? "con-corte" : "", `${fondo};--franja:${franja.fondo};--tinta-franja:${franja.tinta};--letra:${letra.px}px`)}<i>${franja.dice}</i><span class="${letra.lineas > 1 ? "dos" : ""}">${texto(titulo)}</span></button>`;
}

function caja(f) {
  const estilo = `--caja:${colorDeCaja(f.titulo)}`;
  if (f.portada) return `<span class="caja con-portada grande" style="${estilo}"><img src="/juegos/portada/${f.portada}" alt="" draggable="false"></span>`;
  const [grande, chico] = partirTitulo(f.titulo);
  return `<span class="caja grande" style="${estilo}"><b>${texto(grande)}</b>${chico ? `<span>${texto(chico)}</span>` : ""}<i>${consolaDe(f.consola)?.nombre || ""}</i></span>`;
}
const diaNota = (n) => {
  const d = new Date(n.fecha * 1000), este = d.getFullYear() === new Date().getFullYear();
  return d.toLocaleDateString("es-CL", { day: "numeric", month: "short", ...(este ? {} : { year: "2-digit" }) }).replaceAll(".", "").replaceAll(" de ", " ");
};

export function activarFisicos(raiz) {
  const $ = (id) => raiz.querySelector("#" + id);
  let salio = false, fisicos = [], mueble = localStorage.getItem(CLAVE) || "";
  const elegido = () => fisicos.find((f) => f.id === memoria.elegido);

  async function cargar() {
    const l = await llamar(S + "Fisicos").catch(() => null);
    if (salio || !l) return;
    fisicos = l;
    pintar();
  }
  // Las portadas llegan después: agregar un juego no espera a internet.
  const traerPortadas = () => llamar(S + "PortadasFisicas").then((n) => { if (n && !salio) return cargar(); }).catch(() => {});

  // ---------- El mueble ----------
  function pintar() {
    const hay = fisicos.length > 0;
    $("herramientas").hidden = $("estante").hidden = !hay;
    const listos = fisicos.filter((f) => f.estado === "terminado").length;
    $("resumen").textContent = [cuantos(fisicos.length, "juego", "juegos"), listos && cuantos(listos, "terminado", "terminados")].filter(Boolean).join(" · ");
    // Un filtro que se quedó sin juegos no puede dejar el mueble vacío.
    const hayMuebles = mueblesDe(fisicos);
    if (!hayMuebles.some((m) => m.id === mueble)) mueble = hayMuebles[0]?.id || "";
    revisarFiltros();
    pintarTodo();
  }
  const pintarTodo = () => { pintarMuebles(); pintarChips(); pintarMueble(); pintarFicha(); };
  function revisarFiltros() {
    for (const x of ["estado", "consola"]) if (memoria[x] && !enMueble().some((f) => f[x] === memoria[x])) memoria[x] = "";
    if (memoria.epoca && !hayDosEpocas()) memoria.epoca = "";
  }
  // Se ve un mueble a la vez; al buscar, se busca en todos.
  const buscando = () => Boolean(plano(memoria.busqueda).trim());
  const enMueble = () => (buscando() ? fisicos : delMueble(fisicos, mueble));
  function irAlMueble(id) {
    mueble = id;
    localStorage.setItem(CLAVE, id);
  }
  function pintarMuebles() {
    const vista = buscando() ? elegir(fisicos, { busqueda: memoria.busqueda }) : fisicos;
    $("muebles").innerHTML = mueblesDe(fisicos).map((m) => `<button role="tab" data-mueble="${m.id}" aria-selected="${!buscando() && m.id === mueble}">${m.nombre} <span class="apagado">${numero(delMueble(vista, m.id).length)}</span></button>`).join("");
    $("muebles").querySelectorAll("button").forEach((b) => {
      b.onclick = () => {
        irAlMueble(b.dataset.mueble);
        memoria.busqueda = $("buscar").value = "";
        memoria.consola = ""; // las consolas son otras
        revisarFiltros();
        pintarTodo();
        raiz.querySelector(`[data-mueble="${mueble}"]`).focus({ preventScroll: true }); // se volvieron a dibujar
      };
    });
  }
  const deEpoca = (epoca) => enMueble().filter((f) => epocaDe(f.consola) === epoca).length;
  const hayDosEpocas = () => Object.keys(EPOCAS).every(deEpoca);
  function pintarChips() {
    const chip = (tipo, valor, nombre, n) => `<button class="chip ${memoria[tipo] === valor ? "encendido" : ""}" aria-pressed="${memoria[tipo] === valor}" data-tipo="${tipo}" data-valor="${valor}">${nombre} <span class="apagado">${numero(n)}</span></button>`;
    const aqui = enMueble(), consolas = porConsola(aqui);
    $("chips").innerHTML = [
      ...Object.entries(ESTADOS).map(([id, nombre]) => [id, nombre, aqui.filter((f) => f.estado === id).length]).filter(([, , n]) => n).map((x) => chip("estado", ...x)),
      ...(hayDosEpocas() ? Object.entries(EPOCAS).map(([id, nombre]) => chip("epoca", id, nombre, deEpoca(id))) : []),
      ...(consolas.length > 1 ? consolas.map((c) => chip("consola", c.id, c.nombre, c.juegos.length)) : []),
    ].join("");
    $("chips").querySelectorAll("button").forEach((b) => {
      b.onclick = () => { const { tipo, valor } = b.dataset; memoria[tipo] = memoria[tipo] === valor ? "" : valor; pintarChips(); pintarMueble(); pintarFicha(); };
    });
  }
  function pintarMueble() {
    const vista = elegir(enMueble(), memoria), grupos = porConsola(vista);
    if (!vista.some((f) => f.id === memoria.elegido)) memoria.elegido = grupos[0]?.juegos[0].id || 0;
    $("mueble").innerHTML = grupos.map((c) => `
      <section class="mueble-fila" style="--hueco:${altoLomo(c.id) + 26}px" aria-label="${c.nombre}"><span class="mueble-consola">${htmlConsola(c.id)}<small><b>${c.nombre}</b> ${cuantos(c.juegos.length, "juego", "juegos")}</small></span>${c.juegos.map(lomo).join("")}</section>`).join("") || `<p class="apagado vacio">Nada por aquí</p>`;
    marcar();
  }
  const marcar = () => raiz.querySelectorAll("[data-fisico]").forEach((b) => b.setAttribute("aria-pressed", String(Number(b.dataset.fisico) === memoria.elegido)));
  const deEvento = (e) => { const b = e.target.closest("[data-fisico]"); return b && fisicos.find((f) => f.id === Number(b.dataset.fisico)); };
  const mostrarFicha = (f) => { memoria.elegido = f.id; marcar(); pintarFicha(); };
  $("mueble").onclick = (e) => { const f = deEvento(e); if (f) mostrarFicha(f); };
  $("mueble").oncontextmenu = (e) => {
    const f = deEvento(e);
    if (!f) return;
    mostrarFicha(f);
    menuContextual(e, [
      ...Object.entries(ESTADOS).map(([id, nombre]) => ({ texto: nombre, icono: "", marca: f.estado === id, accion: () => guardar({ ...f, estado: id }) })), "-",
      { texto: "Anotar en la bitácora", icono: iconos.editar, accion: () => anotar(f) },
      { texto: "Cambiar nombre", icono: iconos.editar, accion: () => renombrar(f) },
      { texto: "¿Qué juego es?", icono: iconos.buscar, accion: () => corregir(f) },
      { texto: f.lomo ? "Cambiar lomo" : "Poner su lomo real", icono: iconos.cartucho, accion: () => ponerLomo(f) },
      { texto: "Elegir portada", icono: iconos.carpeta, accion: () => ponerImagen(f) },
      { texto: "Quitar", icono: iconos.borrar, peligro: true, accion: () => quitar(f) },
    ]);
  };

  // ---------- Cambios ----------
  async function guardar(f) {
    const antes = fisicos.find((x) => x.id === f.id);
    const cambio = () => llamar(S + "GuardarFisico", f);
    try {
      const id = f.estado === "terminado" && antes?.estado !== "terminado" ? await conPremio(f.consola, cambio) : await cambio();
      memoria.elegido = id;
    } catch (e) { avisar(e?.message || "No se pudo guardar"); }
    if (!salio) await cargar();
  }
  async function agregar() {
    const r = await elegirFisico();
    if (!r) return;
    Object.assign(memoria, { busqueda: "", estado: "", consola: "", epoca: "" });
    if (!salio) $("buscar").value = "";
    irAlMueble(vitrinaDe(r.consola)); // que se vea llegar
    await guardar({ id: 0, estado: "sin", avance: 0, edicion: "", desde: "", horas: 0, terminado: "", portada: "", lomo: "", agregado: 0, notas: [], ...r });
    traerPortadas();
  }
  async function corregir(f) {
    const r = await elegirFisico(f);
    if (!r) return;
    await guardar({ ...f, ...r });
    traerPortadas();
  }
  async function ponerImagen(f) {
    try { if (await llamar(S + "ElegirImagen", f.id) && !salio) cargar(); }
    catch (e) { avisar(e?.message || String(e)); }
  }
  async function ponerLomo(f) { if (await elegirLomo(f) && !salio) cargar(); }
  async function renombrar(f) {
    const titulo = await pedirTexto({ titulo: "Cambiar nombre", valor: f.titulo, largo: 120 });
    if (titulo && titulo !== f.titulo) await guardar({ ...f, titulo });
  }
  async function quitar(f) {
    const notas = f.notas.length ? `Se borra también su bitácora, con ${cuantos(f.notas.length, "nota", "notas")}.` : "";
    if (!await preguntar({ titulo: `¿Quitar «${f.titulo}»?`, texto: notas, boton: "Quitar", peligro: true })) return;
    await llamar(S + "BorrarFisico", f.id).catch(() => avisar("No se pudo quitar"));
    if (!salio) cargar();
  }
  async function anotar(f) {
    const t = await pedirTexto({ titulo: "¿En qué quedaste?", boton: "Anotar", largo: 300 });
    if (!t) return;
    try { await llamar(S + "Anotar", f.id, t); } catch { avisar("No se pudo guardar"); }
    if (salio) return;
    // Anotar algo en uno sin empezar es que se empezó.
    if (f.estado === "sin") await guardar({ ...f, estado: "jugando" }); else await cargar();
  }
  function menuNota(e, n) {
    const cambiar = async (t) => { await llamar(S + "CambiarNota", n.id, t).catch(() => avisar("No se pudo guardar")); if (!salio) cargar(); };
    menuContextual(e, [
      { texto: "Editar", icono: iconos.editar, accion: async () => { const t = await pedirTexto({ titulo: "Editar nota", valor: n.texto, largo: 300 }); if (t) cambiar(t); } },
      { texto: "Borrar", icono: iconos.borrar, peligro: true, accion: () => cambiar("") },
    ]);
  }

  // ---------- Ficha ----------
  function pintarFicha() {
    const f = elegido();
    $("ficha").hidden = !f;
    if (!f) return;
    $("ficha").style.setProperty("--forma", formaCaja(f.consola));
    $("ficha").innerHTML = `
      ${caja(f)}
      <div><h3>${texto(f.titulo)}</h3><p class="apagado">${consolaDe(f.consola)?.nombre || ""}</p></div>
      <div class="ff-estados" role="group" aria-label="Estado">${Object.entries(ESTADOS).map(([id, n]) => `<button aria-pressed="${f.estado === id}" data-estado="${id}">${n}</button>`).join("")}</div>
      <label class="ff-avance"><span>Avance <b>${f.avance}%</b></span><input type="range" min="0" max="100" value="${f.avance}" style="--v:${f.avance}%"></label>
      <div class="ff-datos">
        ${f.estado === "terminado" ? `<label>Terminado<input data-fecha="terminado" value="${mostrarFecha(f.terminado)}"></label>` : ""}
        <label>Lo tengo desde<input data-fecha="desde" value="${mostrarFecha(f.desde)}" placeholder="—"></label>
        <label>Edición<input data-campo="edicion" maxlength="60" value="${texto(f.edicion)}" placeholder="—"></label>
        <label>Horas<input data-horas type="number" min="0" max="99999" value="${f.horas || ""}" placeholder="—"></label>
      </div>
      <div class="ff-bitacora">
        <div class="panel-cabecera"><h4>Bitácora</h4><button class="boton" id="anotar">${iconos.mas}Anotar</button></div>
        ${f.notas.map((n, i) => `<button class="ff-nota" data-nota="${i}"><b>${diaNota(n)}</b><span>${texto(n.texto)}</span></button>`).join("")}
      </div>
      <div class="ficha-pie ff-pie">
        <button class="boton-redondo" id="corregir" title="¿Qué juego es?" aria-label="¿Qué juego es?">${iconos.editar}</button>
        <button class="boton-redondo" id="lomo" title="Su lomo real" aria-label="Su lomo real">${iconos.cartucho}</button>
        <button class="boton-redondo" id="imagen" title="Elegir portada" aria-label="Elegir portada">${iconos.carpeta}</button>
        <span class="espacio"></span>
        <button class="boton-redondo" id="quitar" title="Quitar" aria-label="Quitar">${iconos.borrar}</button>
      </div>`;
    const ficha = $("ficha"), rango = ficha.querySelector("[type=range]");
    ficha.querySelectorAll("[data-estado]").forEach((b) => { b.onclick = () => { if (b.dataset.estado !== f.estado) guardar({ ...f, estado: b.dataset.estado }).then(() => confirmar()); }; });
    rango.oninput = () => { rango.style.setProperty("--v", `${rango.value}%`); ficha.querySelector(".ff-avance b").textContent = `${rango.value}%`; };
    rango.onchange = () => guardar(conAvance(f, Number(rango.value)));
    ficha.querySelectorAll("[data-fecha]").forEach((c) => {
      c.onchange = () => {
        const v = leerFecha(c.value), cual = c.dataset.fecha;
        if (v === null) { avisar("Esa fecha no se entiende"); c.value = mostrarFecha(f[cual]); return; }
        guardar({ ...f, [cual]: v });
      };
    });
    ficha.querySelector("[data-campo]").onchange = (e) => guardar({ ...f, edicion: e.target.value });
    ficha.querySelector("[data-horas]").onchange = (e) => guardar({ ...f, horas: Math.min(99999, Math.max(0, Math.round(Number(e.target.value) || 0))) });
    ficha.querySelectorAll(".ff-datos input").forEach((c) => { c.onkeydown = (e) => { if (e.key === "Enter") c.blur(); }; });
    ficha.querySelectorAll("[data-nota]").forEach((b) => {
      const n = f.notas[b.dataset.nota];
      b.onclick = (e) => { e.stopPropagation(); const r = b.getBoundingClientRect(); menuNota({ clientX: e.clientX || r.left + 60, clientY: e.clientY || r.bottom }, n); };
      b.oncontextmenu = (e) => menuNota(e, n);
    });
    $("anotar").onclick = () => anotar(f);
    $("corregir").onclick = () => corregir(f);
    $("imagen").onclick = () => ponerImagen(f);
    $("lomo").onclick = () => ponerLomo(f);
    $("quitar").onclick = () => quitar(f);
  }

  $("agregar").onclick = agregar;
  $("buscar").value = memoria.busqueda;
  $("buscar").oninput = (e) => {
    if (plano(memoria.busqueda) === plano(memoria.busqueda = e.target.value)) return;
    revisarFiltros();
    pintarTodo();
  };
  const soltar = mover($("mueble"));
  cargar().then(traerPortadas);
  return () => { salio = true; soltar(); };
}
