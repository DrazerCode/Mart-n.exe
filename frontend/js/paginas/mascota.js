// Página «Su rincón» (#/mascota): cuidar a la mascota y ver su vida, sus bailes y sus
// avisos. Se abre con la casita que está junto a ella en la barra lateral.
//
// A la izquierda está ella y sus cuidados; a la derecha, una pestaña a la vez. Cada cambio del
// estado (vida.js) vuelve a pintar solo lo que cambió, para no cortar animaciones ni perder el foco.
import { iconos } from "../iconos.js";
import { texto as escapar } from "../formato.js";
import { BAILES, COMIDAS, nombreForma } from "../mascota/catalogo.js";
import { baileDe } from "../mascota/animaciones.js";
import { DESCANSO } from "../mascota/avisos.js";
import { Dibujo, animarTodo, cambiar, htmlDibujo } from "../mascota/dibujo.js";
import { pixeles } from "../mascota/pixeles.js";
import { animacionAhora, frecuencia, gesticular, ponerFrecuencia } from "../mascota/mascota.js";
import { REGLAS, alimentar, bautizar, buscarEn, cuidar, etapaDe, formaDe, guardarNota, puedeBuscar } from "../mascota/reglas.js";
import { llamar } from "../go.js";
import { aspecto, hacer, nombreDe, sabeRegaloneo, vida } from "../mascota/vida.js";

const PESTANAS = { vida: "Vida", bailes: "Bailes", avisos: "Avisos" };
const BARRAS = { barriga: "Barriga", animo: "Ánimo", limpieza: "Limpieza" };
const CUIDADOS = { come: "Alimentar", juega: "Jugar", bano: "Bañar", carino: "Mimos" };
const DURA = { come: 4400, juega: 4500, bano: 4800, carino: 3000 };
const AVISOS = {
  olvidado: "Un disco olvidado", letras: "Faltan letras", ensayo: "Ensayo largo", descubridor: "Descubridor del día",
  revisar: "Para revisar", entrada: "Carpeta de entrada", favorita: "Candidata a favorita", pendientes: "Pendientes",
};
const FRECUENCIAS = { normal: "Normal", menos: "Menos", nunca: "Nunca" };
const MESES = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];
const corta = (dia) => `${Number(dia.slice(8))} ${MESES[Number(dia.slice(5, 7)) - 1]}`;

const tramo = (v) => (v.desde === v.hasta ? corta(v.desde) : `${corta(v.desde)} al ${corta(v.hasta)}`);

let pestana = "vida", plato = false;
export const abrirPlato = () => { plato = true; };

export const paginaMascota = () => `
  <div class="rincon">
    <section class="rc-ella">
      <div class="rc-escena">
        <div class="rc-lugar"><span class="ms-dibujo"></span></div>
        ${[0, 1, 2].map((i) => `<button class="rc-arbusto" data-arbusto="${i}" title="Buscar en el arbusto" aria-label="Buscar en el arbusto ${i + 1}">${pixeles("arbusto", 5)}</button>`).join("")}
        <div class="rc-hallazgo" role="status" hidden></div>
        <div class="rc-nota" hidden></div>
      </div>
      <div><div class="rc-nombre"><input id="rc-nombre" maxlength="14" aria-label="Nombre" autocomplete="off" spellcheck="false">${iconos.editar}</div><p class="apagado" id="rc-forma"></p></div>
      <div class="rc-caja rc-barras"></div>
      <div class="rc-cuidados"></div>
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

  // ---------- Ella ----------

  function pintarElla() {
    const { vida: v, hoy, nota } = e(), n = e().vidas.length + 1;
    if (!enEscena) dibujo.vestir(aspecto());
    moverse();
    entrada.disabled = esHuevo();
    if (document.activeElement !== entrada) entrada.value = esHuevo() ? "¿Quién será?" : nombreDe(v.quien);
    $("#rc-forma").textContent = `${nombreForma(v.quien, formaDe(v))}, vida ${n}`;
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
      ? Object.keys(COMIDAS).map((k) => boton(k, k, `${COMIDAS[k].nombre} ${e().despensa[k]}`, !e().despensa[k])).join("")
      : Object.keys(CUIDADOS).map((k) => boton(k, k, CUIDADOS[k], esHuevo())).join("");
    if (c.innerHTML !== html) c.innerHTML = html;
    c.classList.toggle("rc-plato", plato);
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
    vida() {
      const v = e().vida, bien = v.bien.length;
      const metaBien = bien < REGLAS.baile ? REGLAS.baile : Math.max(bien, REGLAS.estrella); // primero el baile, después la estrella
      const cabeza = esHuevo()
        ? `<div class="rc-caja"><h3>Van ${v.cantos} de ${REGLAS.cantos} canciones</h3><div class="rc-bloques rc-cantos">${cuadros(REGLAS.cantos, (i) => (i < v.cantos ? "acento" : ""))}</div></div>`
        : `<div class="rc-caja"><div class="rc-titulo"><h3>Día ${v.dia} de ${REGLAS.vida}</h3><span class="rc-bien">${pixeles("estrella", 2)}${bien} de ${metaBien} días bien cuidados</span></div>
          <div class="rc-dias"><span style="grid-column:span ${REGLAS.volanton - 1}" class="${de("polluelo")}">Cría</span><span style="grid-column:span ${REGLAS.adulto - REGLAS.volanton}" class="${de("volanton")}">Joven</span><span style="grid-column:span ${REGLAS.vida - REGLAS.adulto + 1}" class="${de("adulto")}">Adulto</span></div>
          <div class="rc-dias" role="img" aria-label="Día ${v.dia} de ${REGLAS.vida}">${cuadros(REGLAS.vida, (i) => (i >= v.dia ? "" : i < REGLAS.adulto - 1 ? "acento" : "ciruela"))}</div>
          <div class="rc-dias rc-buenos" role="img" aria-label="${bien} días bien cuidados">${cuadros(REGLAS.vida, (i) => (v.bien.includes(i + 1) ? "si" : ""))}</div></div>`;
      const vidas = e().vidas.slice(-4).reverse();
      return `${cabeza}${vidas.length ? `<div class="rc-caja rc-vidas"><h3>Vidas anteriores</h3><div>${vidas.map((x) => `<figure>${htmlDibujo({ quien: x.quien, forma: x.forma })}<figcaption>${escapar(nombreDe(x.quien))}${x.bien >= REGLAS.estrella ? pixeles("estrella", 2) : ""}<small>${tramo(x)}</small></figcaption></figure>`).join("")}</div></div>` : ""}`;
    },

    async bailes() {
      const generos = await llamar("musica.Servicio.GenerosOidos").catch(() => []), a = { ...aspecto(), cantos: 0 };
      if (!esAdulta()) Object.assign(a, { quien: esHuevo() ? "maqui" : a.quien, forma: "chucao" });
      const conoce = new Set(generos.map(baileDe));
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
    const { baile, aviso, frecuencia: cuanto } = b.dataset;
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
  pintarElla();
  pintarPanel();

  return () => {
    vivo = false;
    plato = false;
    clearTimeout(relojHallazgo);
    if (relojBusca) clearTimeout(relojBusca);
    pararPanel();
    dibujo.parar();
    document.removeEventListener("click", cerrarPlato);
    document.removeEventListener("keydown", cerrarPlato);
    vida.removeEventListener("cambio", alVivir);
    vida.removeEventListener("animacion", moverse);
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
