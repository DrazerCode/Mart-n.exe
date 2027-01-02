// Página «Su rincón» (#/mascota): cuidar a la mascota y ver su vida, el álbum, los accesorios, los
// bailes y los avisos. Se abre con la casita que está junto a ella en la barra lateral.
//
// A la izquierda está ella y sus cuidados; a la derecha, una pestaña a la vez. Cada cambio del
// estado (vida.js) vuelve a pintar solo lo que cambió, para no cortar animaciones ni perder el foco.
import { iconos } from "../iconos.js";
import { numero as cifra, texto as escapar } from "../formato.js";
import { ACCESORIOS, BAILES, COMIDAS, FORMAS, GRUPOS, HABITOS, LOGROS, MASCOTAS, PREDILECTA, SECRETAS, TEXTOS, colorMedalla, cuantoVa, metaDe, nombreForma } from "../mascota/catalogo.js";
import { baileDe } from "../mascota/animaciones.js";
import { DESCANSO } from "../mascota/avisos.js";
import { Dibujo, animarTodo, cambiar, htmlDibujo } from "../mascota/dibujo.js";
import { FILTROS, accesoriosDe, leerFiltros, logrosDe } from "../mascota/filtros.js";
import { medalla, pixeles } from "../mascota/pixeles.js";
import { ADORNOS, MS_CUADRO, SITIOS, htmlDelante, htmlDetras, htmlFicha, seMueve } from "../mascota/adornos.js";
import { animacionAhora, frecuencia, gesticular, ponerFrecuencia } from "../mascota/mascota.js";
import {
  REGLAS, alimentar, bautizar, buscarEn, canjear, cuidar, doradas, elegirForma, enDespensa, etapaDe, formaDe, guardarNota, lugarDe, obtenidas,
  ponerAdorno, precioDe, puedeBuscar, vestir,
} from "../mascota/reglas.js";
import { tareas } from "../mascota/tareas.js";
import { aspecto, habitos, hacer, hoy as diaDeHoy, metas, nombreDe, sabeRegaloneo, vida } from "../mascota/vida.js";

const PESTANAS = { vida: "Vida", album: "Álbum", logros: "Logros", accesorios: "Accesorios", adornos: "Adornos", bailes: "Bailes", avisos: "Avisos" };
const BARRAS = { barriga: "Barriga", animo: "Ánimo", limpieza: "Limpieza" };
const CUIDADOS = { come: "Alimentar", juega: "Jugar", bano: "Bañar", carino: "Mimos" };
const DURA = { come: 4400, juega: 4500, bano: 4800, carino: 3000 };
const AVISOS = {
  olvidado: "Un disco olvidado", letras: "Faltan letras", ensayo: "Ensayo largo", descubridor: "Descubridor del día",
  revisar: "Para revisar", entrada: "Carpeta de entrada", tareas: "Tareas terminadas", favorita: "Candidata a favorita", pendientes: "Pendientes", traducir: "Traducciones renovadas", resumen: "Tu semestre y tu año",
};
const LUGARES = { izquierda: "A la izquierda", derecha: "A la derecha" };
const FRECUENCIAS = { normal: "Normal", menos: "Menos", nunca: "Nunca" };
const MESES = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];
const corta = (dia) => `${Number(dia.slice(8))} ${MESES[Number(dia.slice(5, 7)) - 1]}`;

const tramo = (v) => (v.desde === v.hasta ? corta(v.desde) : `${corta(v.desde)} al ${corta(v.hasta)}`);

let pestana = "vida", plato = false, elegida = null; // elegida: { quien, forma } en el álbum
const filtros = leerFiltros(localStorage.getItem("mascota.filtros"));
const NOMBRE_FILTRO = { estado: "Estado", tema: "Tema" };
const htmlFiltros = (de) => `<div class="rc-filtros">${Object.entries(FILTROS[de]).map(([grupo, opciones]) => `<span class="rc-opciones" role="group" aria-label="${NOMBRE_FILTRO[grupo]}">${
  Object.entries(opciones).map(([id, n]) => `<button data-filtro="${grupo}" data-valor="${id}" aria-pressed="${filtros[de][grupo] === id}">${n}</button>`).join("")}</span>`).join("")}</div>`;
const htmlNada = (texto) => `<p class="apagado">${texto}</p>`;
export const abrirPestana = (cual) => { pestana = cual; };
export const abrirAlbum = (quien) => { pestana = "album"; elegida = { quien, forma: "chucao" }; };
export const abrirPlato = () => { plato = true; };

export const paginaMascota = () => `
  <div class="rincon">
    <section class="rc-ella">
      <div class="rc-escena">
        <div class="rc-adornos"></div>
        <div class="rc-lugar"><span class="ms-dibujo"></span></div>
        <div class="rc-adornos"></div>
        ${[0, 1, 2].map((i) => `<button class="rc-arbusto" data-arbusto="${i}" title="Buscar en el arbusto" aria-label="Buscar en el arbusto ${i + 1}">${pixeles("arbusto", 5)}</button>`).join("")}
        <div class="rc-hallazgo" role="status" hidden></div>
        <div class="rc-nota" hidden></div>
      </div>
      <div><div class="rc-nombre"><input id="rc-nombre" maxlength="14" aria-label="Nombre" autocomplete="off" spellcheck="false">${iconos.editar}</div><p class="apagado" id="rc-forma"></p><div class="rc-medallas"></div></div>
      <div class="rc-caja rc-barras"></div>
      <div class="rc-cuidados"></div>
      <div class="rc-caja rc-tareas" hidden></div>
    </section>
    <section class="rc-lado">
      <nav class="pestanas" role="tablist">${Object.entries(PESTANAS).map(([id, n]) => `<button role="tab" data-pestana="${id}">${n}</button>`).join("")}</nav>
      <div class="rc-pestana" role="tabpanel"></div>
    </section>
  </div>`;

export function activarMascota(raiz) {
  const $ = (s) => raiz.querySelector(s);
  const panel = $(".rc-pestana"), lugar = $(".rc-lugar"), entrada = $("#rc-nombre");
  const dibujo = new Dibujo(lugar.querySelector(".ms-dibujo"));
  let vivo = true, pararPanel = () => {}, relojHallazgo = 0, relojBusca = 0, prueba = "", enEscena = false, vuelta = 0;
  if (!vida.estado) return entrarDespues();

  const e = () => vida.estado;
  const esHuevo = () => e().vida.dia < 1;
  const esAdulta = () => etapaDe(e().vida.dia) === "adulto";
  const ocupada = () => enEscena || relojBusca;

  // ---------- Los adornos ----------

  // Un solo reloj para todos, y solo si alguno se mueve y la ventana está a la vista.
  const [detras, delante] = raiz.querySelectorAll(".rc-adornos"), quieta = matchMedia("(prefers-reduced-motion: reduce)");
  let relojAdornos = 0, cuadro = 0, dibujados = "";
  function moverAdornos() {
    clearInterval(relojAdornos);
    if (!vivo || document.hidden || quieta.matches || !seMueve(e().puestos)) return;
    relojAdornos = setInterval(() => $(".rc-escena").style.setProperty("--k", cuadro = (cuadro + 1) % 8), MS_CUADRO);
  }
  function pintarAdornos() {
    const { puestos } = e(), asi = JSON.stringify(puestos);
    if (asi === dibujados) return;
    dibujados = asi;
    detras.innerHTML = htmlDetras(puestos);
    delante.innerHTML = htmlDelante(puestos);
    moverAdornos();
  }
  document.addEventListener("visibilitychange", moverAdornos);
  quieta.addEventListener("change", moverAdornos);

  // ---------- Ella ----------

  function pintarElla() {
    const { vida: v, hoy, nota } = e(), n = e().vidas.length + 1;
    if (!enEscena) dibujo.vestir(aspecto());
    moverse();
    pintarAdornos();
    entrada.disabled = esHuevo();
    if (document.activeElement !== entrada) entrada.value = esHuevo() ? "¿Quién será?" : nombreDe(v.quien);
    $("#rc-forma").textContent = `${nombreForma(v.quien, formaDe(v))}, vida ${n}`;
    $(".rc-medallas").innerHTML = doradas(e()).map((id) => `<span title="${LOGROS[id].nombre}">${medalla("oro", 3)}</span>`).join("");
    raiz.querySelectorAll("[data-arbusto]").forEach((b) => { b.disabled = !puedeBuscar(e(), Number(b.dataset.arbusto)); });
    $(".rc-barras").innerHTML = Object.entries(BARRAS).map(([k, nombre]) => {
      const van = esHuevo() ? 0 : v[k];
      return `<span>${nombre}</span><span class="rc-bloques ${van < REGLAS.bien ? "poco" : ""}" role="img" aria-label="${nombre}: ${van} de ${REGLAS.lleno}">${cuadros(REGLAS.lleno, (i) => (i < van ? "si" : ""))}</span>`;
    }).join("");
    const caja = $(".rc-nota");
    caja.hidden = !nota;
    if (nota) {
      caja.innerHTML = `<p>Me fui a recorrer el bosque. Te dejé este huevo, y todo lo tuyo sigue aquí.</p><p>${escapar(nombreDe(nota))}</p><button class="ms-hacer">Guardar</button>`;
      caja.querySelector("button").onclick = () => hacer(guardarNota);
    }
    pintarCuidados();
  }
  function pintarCuidados() {
    if (esHuevo()) plato = false;
    const c = $(".rc-cuidados"), boton = (id, dibujo_, nombre, apagado) => `<button data-${plato ? "comida" : "cuidado"}="${id}" ${apagado ? "disabled" : ""}>${pixeles(dibujo_)}<span>${nombre}</span></button>`;
    const html = plato
      ? Object.keys(COMIDAS).map((k) => boton(k, k, `${COMIDAS[k].nombre} ${e().despensa[k]}${PREDILECTA[e().vida.quien] === k ? " ♥" : ""}`, !e().despensa[k])).join("")
      : Object.keys(CUIDADOS).map((k) => boton(k, k, CUIDADOS[k], esHuevo())).join("");
    if (c.innerHTML !== html) c.innerHTML = html;
    c.classList.toggle("rc-plato", plato);
  }
  function pintarTareas() {
    const c = $(".rc-tareas");
    c.hidden = !tareas.lista.length;
    c.innerHTML = tareas.lista.map((t, i) => `${i || esHuevo() ? "" : `<h3>${t.frase}</h3>`}<a href="${t.ir}"><span>${t.nombre}</span><small>${t.enPorcentaje ? `${t.va} %` : `${t.va} de ${t.total}`}</small><i style="--va:${Math.round((100 * t.va) / t.total)}%"></i></a>`).join("");
  }
  const moverse = () => { if (!enEscena) dibujo.poner(prueba || animacionAhora()); };
  function hallazgo(que) {
    const h = $(".rc-hallazgo");
    h.textContent = que;
    h.hidden = false;
    clearTimeout(relojHallazgo);
    relojHallazgo = setTimeout(() => { h.hidden = true; }, 3000);
  }

  $(".rc-cuidados").onclick = (ev) => {
    const b = ev.target.closest("button");
    if (!b || ocupada()) return;
    ev.stopPropagation(); // que el clic no cierre el plato recién abierto
    if (b.dataset.cuidado === "come") { plato = true; return pintarCuidados(); }
    prueba = "";
    plato = false;
    if (b.dataset.comida) hacer(alimentar, b.dataset.comida); else hacer(cuidar, b.dataset.cuidado);
    pintarCuidados();
  };
  const cerrarPlato = (ev) => {
    if (!plato || (ev.type === "keydown" && ev.key !== "Escape")) return;
    plato = false;
    pintarCuidados();
  };
  document.addEventListener("click", cerrarPlato);
  document.addEventListener("keydown", cerrarPlato);

  raiz.querySelectorAll("[data-arbusto]").forEach((b) => {
    b.onclick = () => {
      if (ocupada()) return;
      prueba = "";
      b.disabled = true;
      gesticular("busca", 2300);
      const arbusto = Number(b.dataset.arbusto);
      relojBusca = setTimeout(() => { relojBusca = 0; hacer(buscarEn, arbusto); gesticular("celebra", 1700); }, 2300);
    };
  });
  entrada.onchange = () => { hacer(bautizar, e().vida.quien, entrada.value); entrada.value = nombreDe(e().vida.quien); };
  entrada.onkeydown = (ev) => { if (ev.key === "Enter") entrada.blur(); };

  // ---------- Pestañas ----------

  const PINTAR = {
    async vida() {
      const v = e().vida, bien = v.bien.length;
      const cabeza = esHuevo()
        ? `<div class="rc-caja"><h3>Van ${v.cantos} de ${REGLAS.cantos} canciones</h3><div class="rc-bloques rc-cantos">${cuadros(REGLAS.cantos, (i) => (i < v.cantos ? "acento" : ""))}</div></div>`
        : `<div class="rc-caja"><div class="rc-titulo"><h3>Día ${v.dia} de ${REGLAS.vida}</h3><span class="rc-bien">${pixeles("estrella", 2)}${Math.min(bien, REGLAS.estrella)} de ${REGLAS.estrella} días bien cuidados</span></div>
          <div class="rc-dias"><span style="grid-column:span ${REGLAS.volanton - 1}" class="${de("polluelo")}">Cría</span><span style="grid-column:span ${REGLAS.adulto - REGLAS.volanton}" class="${de("volanton")}">Joven</span><span style="grid-column:span ${REGLAS.vida - REGLAS.adulto + 1}" class="${de("adulto")}">Adulto</span></div>
          <div class="rc-dias" role="img" aria-label="Día ${v.dia} de ${REGLAS.vida}">${cuadros(REGLAS.vida, (i) => (i >= v.dia ? "" : i < REGLAS.adulto - 1 ? "acento" : "ciruela"))}</div>
          <div class="rc-dias rc-buenos" role="img" aria-label="${bien} días bien cuidados">${cuadros(REGLAS.vida, (i) => (v.bien.includes(i + 1) ? "si" : ""))}</div></div>`;
      const h = esHuevo() ? null : v.habitos || await habitos().catch(() => null);
      const va = h && nombreForma(v.quien, esAdulta() ? v.forma : elegirForma(e(), h)).toLowerCase();
      const mejor = h && (esAdulta() ? v.forma : elegirForma(e(), h));
      const camino = !h ? "" : `<div class="rc-caja"><h3>${esAdulta() ? "Así llegó a" : "Va camino a"} ${va}</h3><div class="rc-habitos"><span></span><small>lo de siempre</small><span></span>
        ${HABITOS.map((f) => `<span>${FORMAS[f].habito}</span><i class="${f === mejor ? "lider" : ""}" style="--va:${Math.round(h[f] * 100)}%"></i><span class="apagado">${nombreForma(v.quien, f)}</span>`).join("")}</div></div>`;
      const vidas = e().vidas.slice(-4).reverse();
      return `${cabeza}${camino}${vidas.length ? `<div class="rc-caja rc-vidas"><h3>Vidas anteriores</h3><div>${vidas.map((x) => `<figure>${htmlDibujo({ quien: x.quien, forma: x.forma })}<figcaption>${escapar(nombreDe(x.quien))}${FORMAS[x.forma] && x.forma !== "chucao" ? ` ${nombreForma(x.quien, x.forma).toLowerCase()}` : ""}<small>${tramo(x)}</small></figcaption></figure>`).join("")}</div></div>` : ""}`;
    },

    async album() {
      const { vida: v, vidas } = e();
      elegida ||= { quien: v.dia ? v.quien : "maqui", forma: esAdulta() ? v.forma : "chucao" };
      const oculta = (q) => SECRETAS[q] && !e().logros[q];
      const { quien } = elegida, tiene = obtenidas(e(), quien), alaVista = MASCOTAS.filter((q) => !oculta(q)), total = alaVista.reduce((n, q) => n + obtenidas(e(), q).size, 0);
      const formas = Object.keys(FORMAS), numero = (f) => String(MASCOTAS.indexOf(quien) * formas.length + formas.indexOf(f) + 1).padStart(3, "0");
      const suyas = (f) => [...vidas, ...(esAdulta() ? [{ ...v, bien: v.bien.length, ahora: true }] : [])].filter((x) => x.quien === quien && x.forma === f);
      const estrella = (f) => suyas(f).some((x) => x.bien >= REGLAS.estrella);
      const f = elegida.forma, si = tiene.has(f), veces = suyas(f), ultima = veces.at(-1);
      const cuando = !si ? "" : `${veces.length > 1 ? `Obtenida ${veces.length} veces` : "Obtenida una vez"}${ultima.ahora ? ", es la de ahora" : `, ${tramo(ultima)}`}${estrella(f) ? ". Bien cuidada" : ""}`;
      const ficha = si ? TEXTOS[quien][f] : f === "dorado" ? "Nadie ha visto esta forma todavía." : "";
      const m = oculta(quien) ? await metas().catch(() => null) : null, va = m ? cuantoVa(SECRETAS[quien], m) : 0;
      const pista = oculta(quien)
        ? `<b>${SECRETAS[quien].texto}</b><i class="rc-avance" role="img" aria-label="${va} de 100" style="--va:${va}%"></i>`
        : si || f !== "dorado" ? `<b>${FORMAS[f].como}</b>` : "";
      return `<div class="rc-albumes">${MASCOTAS.map((q) => `<button class="chip ${q === quien ? "encendido" : ""}" data-album="${q}" aria-pressed="${q === quien}">${oculta(q) ? "Secreta" : escapar(nombreDe(q))}</button>`).join("")}<b>${total} de ${alaVista.length * formas.length}</b></div>
        <div class="rc-rejilla cuatro">${formas.map((x) => `<button class="rc-ficha ${tiene.has(x) ? "" : "nose"}" data-forma="${x}" aria-pressed="${x === f}"><small>${numero(x)}</small>${estrella(x) ? pixeles("estrella", 2) : ""}${htmlDibujo({ quien, forma: x })}<span>${tiene.has(x) ? nombreForma(quien, x) : "Por descubrir"}</span></button>`).join("")}</div>
        <div class="rc-caja rc-detalle ${si ? "" : "nose"}">${htmlDibujo({ quien, forma: f })}<div><small>${numero(f)}</small><h3>${si ? nombreForma(quien, f) : "Por descubrir"}</h3>${ficha && !oculta(quien) ? `<p>${ficha}</p>` : ""}${pista}<p class="apagado">${cuando}</p></div></div>`;
    },

    async logros() {
      const m = await metas().catch(() => null), { medallas } = e();
      const uno = ([id, l]) => {
        const suyas = medallas[id] || [], n = suyas.length, listo = n === l.metas.length;
        const meta = m ? metaDe(id, Math.min(n, l.metas.length - 1), m) : 0, va = m ? l.va(m) : 0;
        const puntos = l.metas.length > 1 ? `<span class="rc-niveles" role="img" aria-label="Nivel ${n} de ${l.metas.length}">${l.metas.map((_, i) => `<i class="${i < n ? colorMedalla(id, i) : ""}"></i>`).join("")}</span>` : "";
        const falta = listo || !m ? "" : `<i class="rc-avance" role="img" aria-label="${cifra(va)} de ${cifra(meta)}" style="--va:${Math.min(100, Math.floor((100 * va) / meta))}%"></i>`;
        return `<div class="rc-ficha rc-logro ${n ? "" : "nose"}">${medalla(colorMedalla(id, n - 1), 5)}${puntos}<span>${l.nombre}</span>
          <small>${m ? `${listo ? cifra(va) : `${cifra(va)} de ${cifra(meta)}`} ${l.que}` : l.que}</small>${falta}<small>${n ? corta(suyas.at(-1)) : ""}</small></div>`;
      };
      const lista = logrosDe(filtros.logros, medallas);
      const grupos = Object.entries(GRUPOS).map(([g, nombre]) => [nombre, lista.filter(([, l]) => l.grupo === g)]).filter(([, suyos]) => suyos.length);
      return htmlFiltros("logros") + (grupos.map(([nombre, suyos]) => `<h3 class="rc-grupo">${nombre}</h3><div class="rc-rejilla tres">${suyos.map(uno).join("")}</div>`).join("")
        || htmlNada(filtros.logros.estado === "completos" ? "Todavía no completas ninguno." : "Los completaste todos."));
    },

    async accesorios() {
      const m = await metas().catch(() => null), { vida: v, ropa, logros } = e();
      const quien = v.dia ? v.quien : "maqui", forma = esAdulta() ? v.forma : "chucao"; // las crías aún no se visten
      const lista = accesoriosDe(filtros.accesorios, logros, m);
      if (!lista.length) return htmlFiltros("accesorios") + htmlNada(filtros.accesorios.estado === "ganados" ? "Todavía no ganas ninguno de estos." : "Ya los ganaste todos.");
      return `${htmlFiltros("accesorios")}<div class="rc-rejilla tres">${lista.map(([id, a]) => {
        const si = Boolean(logros[id]), puesto = ropa[a.sitio] === id;
        const dentro = `${htmlDibujo({ quien, forma, ropa: { [a.sitio]: id } })}<span>${a.nombre}</span><small>${a.texto}</small>`;
        if (si) return `<button class="rc-ficha" data-accesorio="${id}" aria-pressed="${puesto}">${dentro}</button>`;
        const va = m ? cuantoVa(a, m) : 0;
        return `<div class="rc-ficha nose por-ganar">${dentro}<i class="rc-avance" role="img" aria-label="${va} de 100" style="--va:${va}%"></i></div>`;
      }).join("")}</div>`;
    },

    adornos() {
      const x = e(), hay = enDespensa(x);
      const una = ([id, a]) => {
        const dentro = `${htmlFicha(id)}<span>${a.nombre}</span>`, lugar = lugarDe(x, id), precio = precioDe(id);
        return x.adornos[id]
          ? `<button class="rc-ficha rc-adorno" data-adorno="${id}" aria-pressed="${Boolean(lugar)}">${dentro}<small>${lugar ? LUGARES[lugar] || "Puesto" : "Guardado"}</small></button>`
          : `<div class="rc-ficha rc-adorno">${dentro}<button class="ad-canjear" data-canjear="${id}" aria-label="Canjear ${a.nombre} por ${precio} raciones" ${hay < precio ? "disabled" : ""}>${pixeles("croqueta", 3)}${precio}</button></div>`;
      };
      return `<h3 class="ad-despensa">${pixeles("croqueta", 4)}${cifra(hay)} ${hay === 1 ? "ración" : "raciones"}</h3>${Object.entries(SITIOS).map(([s, nombre]) =>
        `<h3 class="rc-grupo">${nombre}</h3><div class="rc-rejilla tres">${Object.entries(ADORNOS).filter(([, a]) => a.sitio === s).map(una).join("")}</div>`).join("")}`;
    },

    async bailes() {
      const m = await metas().catch(() => ({ generos: [], artistas: [] })), a = { ...aspecto(), ropa: {}, cantos: 0 };
      if (!esAdulta()) Object.assign(a, { quien: esHuevo() ? "maqui" : a.quien, forma: "chucao" });
      const conoce = new Set(m.generos.map((g) => baileDe(g.genero, g.artista)));
      const una = (id, nombre, si, falta) => si
        ? `<button class="rc-ficha" data-baile="${id}" aria-pressed="${prueba === id}">${htmlDibujo(a, id)}<span>${nombre}</span></button>`
        : `<div class="rc-ficha nose">${htmlDibujo(a)}<span>${falta}</span></div>`;
      const lista = Object.entries(BAILES).sort(([x], [y]) => conoce.has(y) - conoce.has(x));
      return `<div class="rc-rejilla cuatro">${lista.map(([id, n]) => una(id, n, conoce.has(id), "Por descubrir")).join("")}${una("regalon", "Regaloneo", sabeRegaloneo(), `${REGLAS.baile} días bien cuidados`)}</div>`;
    },

    avisos: () => `<div class="rc-caja rc-avisos">${Object.entries(AVISOS).map(([tipo, nombre]) => `<div><span>${nombre}</span><span class="rc-opciones" role="group" aria-label="${nombre}">${
      // Los que cuentan algo que acaba de pasar se dicen o no se dicen.
      Object.entries(FRECUENCIAS).filter(([k]) => tipo in DESCANSO || k !== "menos").map(([k, n]) => `<button data-aviso="${tipo}" data-frecuencia="${k}" aria-pressed="${frecuencia(tipo) === k}">${n}</button>`).join("")}</span></div>`).join("")}</div>`,
  };
  const de = (etapa) => (etapaDe(e().vida.dia) === etapa ? "ahora" : "");

  async function pintarPanel() {
    const esta = ++vuelta;
    raiz.querySelectorAll("[data-pestana]").forEach((b) => b.setAttribute("aria-selected", String(b.dataset.pestana === pestana)));
    const html = await PINTAR[pestana]();
    if (!vivo || esta !== vuelta || panel.innerHTML === html) return;
    pararPanel();
    const alto = raiz.scrollTop;
    panel.innerHTML = html;
    raiz.scrollTop = alto;
    // Solo los bailes se mueven todos: lo demás se ve quieto y no gasta nada.
    pararPanel = pestana === "bailes" ? animarTodo(panel) : () => {};
  }
  raiz.querySelectorAll("[data-pestana]").forEach((b) => {
    b.onclick = () => { pestana = b.dataset.pestana; prueba = ""; moverse(); pintarPanel(); };
  });
  panel.onclick = (ev) => {
    const b = ev.target.closest("button");
    if (!b) return;
    const { album, forma, accesorio, baile, aviso, frecuencia: cuanto, filtro, valor, adorno, canjear: compra } = b.dataset;
    if (filtro) {
      filtros[pestana][filtro] = valor;
      localStorage.setItem("mascota.filtros", JSON.stringify(filtros));
      // Se vuelve a pintar entero: el foco sigue en el botón.
      return void pintarPanel().then(() => panel.querySelector(`[data-filtro="${filtro}"][data-valor="${valor}"]`)?.focus());
    }
    if (album) elegida = { quien: album, forma: elegida.forma };
    if (forma) elegida = { ...elegida, forma };
    if (accesorio) return void hacer(vestir, accesorio);
    if (adorno) return void hacer(ponerAdorno, adorno);
    if (compra) return void hacer(canjear, compra, diaDeHoy());
    if (aviso) ponerFrecuencia(aviso, cuanto);
    if (baile) {
      prueba = prueba === baile ? "" : baile;
      moverse();
      panel.querySelectorAll("[data-baile]").forEach((x) => x.setAttribute("aria-pressed", String(x.dataset.baile === prueba)));
      return;
    }
    pintarPanel();
  };

  // ---------- Lo que va pasando ----------

  async function alVivir(ev) {
    const sucesos = ev.detail, hay = (tipo) => sucesos.find((s) => s.tipo === tipo);
    const escena = hay("nace") || hay("crece") || hay("adios");
    if (escena && !enEscena) {
      enEscena = true;
      const v = escena.vida;
      await cambiar(lugar, dibujo, { tipo: escena.tipo, despues: aspecto(), antes: { ...aspecto(), quien: v?.quien || escena.quien, forma: escena.antes || v?.forma, cantos: 0 } });
      enEscena = false;
      if (!vivo) return;
      if (escena.tipo !== "adios") gesticular("celebra", 2400);
    }
    if (hay("adorno")) gesticular("celebra", 2400);
    if (hay("racion")) hallazgo(COMIDAS[hay("racion").comida].una);
    if (hay("cuidado")) gesticular(hay("cuidado").gesto, DURA[hay("cuidado").gesto]);
    if (hay("bien")) {
      const { gesto } = hay("cuidado");
      setTimeout(() => { if (!vivo) return; hallazgo("Un día bien cuidado"); gesticular(sabeRegaloneo() ? "regalon" : "celebra", 3900); }, DURA[gesto]);
    }
    pintarElla();
    pintarPanel();
  }
  vida.addEventListener("cambio", alVivir);
  vida.addEventListener("animacion", moverse);
  tareas.addEventListener("cambio", pintarTareas);
  pintarElla();
  pintarTareas();
  pintarPanel();

  return () => {
    vivo = false;
    plato = false;
    clearTimeout(relojHallazgo);
    if (relojBusca) clearTimeout(relojBusca);
    pararPanel();
    dibujo.parar();
    clearInterval(relojAdornos);
    document.removeEventListener("visibilitychange", moverAdornos);
    quieta.removeEventListener("change", moverAdornos);
    document.removeEventListener("click", cerrarPlato);
    document.removeEventListener("keydown", cerrarPlato);
    vida.removeEventListener("cambio", alVivir);
    vida.removeEventListener("animacion", moverse);
    tareas.removeEventListener("cambio", pintarTareas);
  };

  // La app se abrió directo aquí y la base todavía no responde.
  function entrarDespues() {
    dibujo.parar();
    let salir = null;
    const probar = setInterval(() => { if (vida.estado) { clearInterval(probar); if (vivo) salir = activarMascota(raiz); } }, 50);
    return () => { vivo = false; clearInterval(probar); salir?.(); };
  }
}

const cuadros = (n, clase) => Array.from({ length: n }, (_, i) => `<i class="${clase(i)}"></i>`).join("");
