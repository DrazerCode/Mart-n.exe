// Colección › Discos: Cover Flow, filtros, Ordenar y «Ver canciones».
//
// Piezas (en js/coleccion/):
//   cover-flow.js  el carrusel 3D
//   ordenes.js     las formas de ordenar (menú «Ordenar»)
//   filtros.js     los filtros (menú «Filtros» y los 3 accesos rápidos fijados)
//   canciones.js   la tabla de canciones de un disco
// Cuando hay un filtro o una búsqueda, el Cover Flow pasa a lista con portada.
import { opcionKaraoke } from "../coleccion/preparar-karaoke.js";
import { llamar, escuchar } from "../go.js";
import { texto, numero, cuantos, plano } from "../formato.js";
import { iconos } from "../iconos.js";
import { reproductor } from "../motor-audio/reproductor.js";
import { crearCoverFlow } from "../coleccion/cover-flow.js";
import { ORDENES, ordenar, olvidarAzar } from "../coleccion/ordenes.js";
import { FILTROS, artistaDeDiscos, FIJADOS_POR_DEFECTO, filtrar, alternarFijado, MAX_FIJADOS } from "../coleccion/filtros.js";
import { tablaCanciones, tablaPorCancion, paraReproducir, reloj } from "../coleccion/canciones.js";
import { confirmar, menuContextual } from "../aviso.js";
import { opcionesDeListas } from "../coleccion/agregar-a-lista.js";
import { htmlListas, activarListas } from "../coleccion/listas.js";
import { marcasDe } from "../marcas.js";
import { ir, artistaDeRuta } from "../rutas.js";

// Se recuerdan mientras la app está abierta (al volver a Colección queda donde estaba).
const memoria = { centroId: null, detalle: false, activo: null, busqueda: "", porCancion: false, pestana: "0" };

const guardado = (clave, porDefecto) => { try { return JSON.parse(localStorage.getItem(clave)) ?? porDefecto; } catch { return porDefecto; } };
const guardar = (clave, valor) => localStorage.setItem(clave, JSON.stringify(valor));

export function paginaColeccion(seccion) {
  return `
    <nav class="pestanas" role="tablist">
      ${seccion.pestanas.map((p, i) => `<button role="tab" aria-selected="${i === 0}" data-pestana="${i}">${p}</button>`).join("")}
    </nav>
    <div id="pestana-discos" class="coleccion">
      <header class="cabecera-coleccion">
        <div><h2 class="titulo-pagina">Colección</h2><p class="apagado" id="resumen">&nbsp;</p></div>
        <button class="boton principal con-icono" id="aleatorio-todo">${iconos.aleatorio}Aleatorio en toda la colección</button>
      </header>
      <div class="herramientas">
        <label class="buscador">${iconos.buscar}<input id="buscar" type="search" placeholder="Buscar disco, artista o canción…" aria-label="Buscar"></label>
        <div class="desplegable">
          <button class="boton-herramienta" id="btn-filtros" aria-haspopup="menu" aria-expanded="false">${iconos.filtro}Filtros${iconos.abajo}</button>
          <div class="menu" id="menu-filtros" role="menu" hidden></div>
        </div>
        <span class="separador" aria-hidden="true"></span>
        <div class="chips" id="chips"></div>
        <span class="espacio"></span>
        <div class="desplegable">
          <button class="boton-herramienta" id="btn-ordenar" aria-haspopup="menu" aria-expanded="false">${iconos.ordenar}<span class="apagado">Ordenar:</span><b id="orden-nombre"></b>${iconos.abajo}</button>
          <div class="menu derecha" id="menu-ordenar" role="menu" hidden></div>
        </div>
      </div>
      <div class="barra-lista" id="barra-lista" hidden></div>
      <section class="cf-escenario" id="escenario" aria-label="Portadas"></section>
      <section class="lista-discos" id="lista" hidden></section>
      <div class="bajo-flow" id="bajo-flow"></div>
      <section class="panel detalle-disco" id="detalle" hidden></section>
    </div>
    <div id="pestana-listas" class="coleccion" hidden></div>`;
}

export function activarColeccion(raiz, ruta) {
  const $ = (id) => raiz.querySelector("#" + id);
  const limpiezas = [];
  let salio = false; // ya se pasó a otra página: lo que llegue tarde de Go no se dibuja
  limpiezas.push(() => { salio = true; });
  let todos = [];        // todos los discos, como llegan de Go
  let vista = [];        // los que se ven (ordenados y filtrados)
  let orden = guardado("col.orden", "artista");
  let fijados = guardado("col.fijados", FIJADOS_POR_DEFECTO);
  let encontrados = null; // ids que encontró el buscador (o null)
  let tabla = null;       // tabla de canciones abierta (para limpiarla)
  let llegada = ruta.detalle; // disco o artista que pidió la dirección
  let recienLlegado = false;  // se vino a ver un disco: la página baja hasta sus canciones
  let abierto = null;     // en la lista filtrada: disco desplegado
  let todasCanciones = null; // para la lista «Por canción» (se pide la primera vez)

  // ---------- Pestañas Discos | Listas ----------
  // #/musica/coleccion/listas abre directo en Listas; un número de disco, en Discos.
  if (ruta.detalle === "listas") memoria.pestana = "1";
  else if (ruta.detalle) memoria.pestana = "0";
  let salirDeListas = null;
  function mostrarPestana(n) {
    memoria.pestana = n;
    raiz.querySelectorAll("[data-pestana]").forEach((o) => o.setAttribute("aria-selected", String(o.dataset.pestana === n)));
    $("pestana-discos").hidden = n !== "0";
    $("pestana-listas").hidden = n !== "1";
    if (n === "1" && !salirDeListas) {
      $("pestana-listas").innerHTML = htmlListas();
      salirDeListas = activarListas($("pestana-listas"));
    }
  }
  raiz.querySelectorAll("[data-pestana]").forEach((b) => { b.onclick = () => mostrarPestana(b.dataset.pestana); });
  mostrarPestana(memoria.pestana);
  limpiezas.push(() => salirDeListas?.());

  // ---------- Cover Flow ----------
  const flujo = crearCoverFlow($("escenario"), {
    alCambiar: (d) => {
      memoria.centroId = d.id;
      pintarBajoFlow();
      if (memoria.detalle) abrirDetalle({ mostrar: recienLlegado });
      recienLlegado = false;
    },
    alPulsarCentro: () => alternarDetalle(),
  });
  limpiezas.push(() => flujo.destruir());

  function pintarBajoFlow() {
    const d = flujo.actual;
    const caja = $("bajo-flow");
    if (!d) { caja.innerHTML = ""; return; }
    const marca = ORDENES[orden].marca;
    caja.innerHTML = `
      <div class="cf-titulo">${texto(d.titulo)}</div>
      <div class="apagado">${datosDisco(d)}</div>
      <div class="cf-controles">
        <button class="boton-redondo" id="cf-anterior" title="Disco anterior">${iconos.volver}</button>
        <button class="boton-pildora acento" id="cf-reproducir">${iconos.reproducir}Reproducir disco</button>
        <button class="boton-pildora" id="cf-canciones" aria-expanded="${memoria.detalle}">${iconos.letra}${memoria.detalle ? "Ocultar canciones" : "Ver canciones"}</button>
        <button class="boton-redondo" id="cf-siguiente" title="Disco siguiente">${iconos.flecha}</button>
      </div>
      <label class="cf-recorrer">
        <span class="mono">${texto(marca(vista[0]))}</span>
        <input type="range" class="deslizador" id="cf-rango" min="0" max="${Math.max(0, vista.length - 1)}" value="${flujo.indice}" aria-label="Recorrer la colección">
        <span class="mono">${texto(marca(vista[vista.length - 1]))}</span>
      </label>`;
    const rango = $("cf-rango");
    rango.style.setProperty("--relleno", `${(flujo.indice / Math.max(1, vista.length - 1)) * 100}%`);
    rango.oninput = () => flujo.irA(Number(rango.value));
    $("cf-anterior").onclick = () => flujo.anterior();
    $("cf-siguiente").onclick = () => flujo.siguiente();
    $("cf-reproducir").onclick = () => reproducirDisco(d);
    $("cf-canciones").onclick = () => alternarDetalle();
  }

  // ---------- Ver canciones ----------
  function alternarDetalle() {
    memoria.detalle = !memoria.detalle;
    if (memoria.detalle) abrirDetalle({ mostrar: true });
    else cerrarDetalle();
    pintarBajoFlow();
  }

  // En una ventana baja la tabla queda bajo el borde: la página baja sola hasta ella (Martin,
  // 29-12-2026). Solo lo que haga falta, y sin pasar el comienzo de la tabla.
  // #/musica/coleccion/12/345: además del disco, su canción 345 queda al centro y destella.
  function verCancion() {
    const id = Number(ruta.cancion), i = id ? tabla.filas().findIndex((c) => c.id === id) : -1;
    ruta.cancion = "";
    if (i < 0) return false;
    const fila = $("tabla-detalle").querySelector(`.fila[data-i="${i}"]`);
    const p = document.getElementById("pagina"), f = fila.getBoundingClientRect(), caja = p.getBoundingClientRect();
    p.scrollBy({ top: f.top + f.height / 2 - caja.top - caja.height / 2, behavior: "smooth" });
    confirmar(fila);
    return true;
  }
  function bajarHastaDetalle() {
    const p = document.getElementById("pagina").getBoundingClientRect(), d = $("detalle").getBoundingClientRect();
    const falta = Math.min(d.bottom + 16 - p.bottom, d.top - 12 - p.top);
    if (falta > 0) document.getElementById("pagina").scrollBy({ top: falta, behavior: "smooth" });
  }

  function cerrarDetalle() {
    tabla?.quitar(); tabla = null;
    $("detalle").hidden = true;
    $("escenario").classList.remove("con-detalle");
  }

  let pedido = 0; // evita que una respuesta lenta pise a una más nueva
  async function abrirDetalle({ mostrar = false } = {}) {
    const d = flujo.actual;
    if (!d) return;
    $("escenario").classList.add("con-detalle");
    const caja = $("detalle");
    caja.hidden = false;
    const yo = ++pedido;
    const canciones = await llamar("musica.Servicio.Canciones", d.id).catch(() => []);
    if (salio || yo !== pedido || !memoria.detalle) return;
    tabla?.quitar();
    caja.innerHTML = `
      <div class="detalle-info">
        <div class="detalle-portada">${portada(d, 600)}</div>
        <div class="detalle-titulo">${texto(d.titulo)}</div>
        <div>${texto(d.artista)}</div>
        <div class="apagado">${[d.anio, d.genero, cuantos(d.canciones, "canción", "canciones"), reloj(d.duracionMs)].filter(Boolean).map(texto).join(" · ")}</div>
        <div class="botones">
          <button class="boton-pildora acento" data-accion="reproducir">${iconos.reproducir}Reproducir</button>
          <button class="boton-redondo" data-accion="aleatorio" title="Aleatorio">${iconos.aleatorio}</button>
          <button class="boton-redondo" data-accion="continuacion" title="Reproducir a continuación">${iconos.aContinuacion}</button>
          <button class="boton-redondo" data-accion="final" title="Agregar al final de la cola">${iconos.alFinal}</button>
        </div>
        <div class="botones">
          <button class="boton" data-accion="volver">${iconos.volver}Volver al Cover Flow</button>
          <button class="boton con-icono" data-accion="metadatos">${iconos.editar}Editar metadatos</button>
        </div>
      </div>
      <div class="tabla-canciones" id="tabla-detalle"></div>`;
    tabla = tablaCanciones($("tabla-detalle"), d, canciones);
    accionesDisco(caja, d, () => tabla.filas());
    caja.querySelector('[data-accion="volver"]').onclick = () => alternarDetalle();
    if (mostrar && !verCancion()) bajarHastaDetalle();
    caja.querySelector('[data-accion="metadatos"]').onclick = () => ir(`#/musica/metadatos/${d.id}`);
  }

  // Botones Reproducir / aleatorio / a continuación / al final de un disco.
  function accionesDisco(caja, d, filas) {
    const en = (accion, fn) => { const b = caja.querySelector(`[data-accion="${accion}"]`); if (b) b.onclick = fn; };
    en("reproducir", () => { if (reproductor.aleatorio) reproductor.alternarAleatorio(); reproductor.reproducir(filas(), 0); });
    en("aleatorio", () => { if (!reproductor.aleatorio) reproductor.alternarAleatorio(); const l = filas(); reproductor.reproducir(l, Math.floor(Math.random() * l.length)); });
    en("continuacion", (e) => { reproductor.reproducirAContinuacion(filas()); confirmar(e.currentTarget, `«${d.titulo}» sonará a continuación`); });
    en("final", (e) => { reproductor.agregarAlFinal(filas()); confirmar(e.currentTarget, `«${d.titulo}» agregado al final de la cola`); });
  }

  // Clic derecho sobre un disco (portada del centro o fila de la lista).
  function menuDisco(e, d) {
    const conCanciones = async (fn) => fn(paraReproducir(await llamar("musica.Servicio.Canciones", d.id).catch(() => []), d));
    menuContextual(e, [
      { texto: "Reproducir disco", icono: iconos.reproducir, accion: () => reproducirDisco(d) },
      { texto: "Reproducir a continuación", icono: iconos.aContinuacion, accion: () => conCanciones((l) => { reproductor.reproducirAContinuacion(l); confirmar(null, `«${d.titulo}» sonará a continuación`); }) },
      { texto: "Agregar al final de la cola", icono: iconos.alFinal, accion: () => conCanciones((l) => { reproductor.agregarAlFinal(l); confirmar(null, `«${d.titulo}» agregado al final de la cola`); }) },
      opcionKaraoke(() => llamar("musica.Servicio.Canciones", d.id), `«${d.titulo}»`),
      ...opcionesDeListas(() => llamar("musica.Servicio.Canciones", d.id), `«${d.titulo}»`),
      { texto: "Editar metadatos", icono: iconos.editar, accion: () => ir(`#/musica/metadatos/${d.id}`) },
    ]);
  }
  $("escenario").addEventListener("contextmenu", (e) => { if (flujo.actual) menuDisco(e, flujo.actual); });

  async function reproducirDisco(d) {
    const canciones = await llamar("musica.Servicio.Canciones", d.id).catch(() => []);
    if (reproductor.aleatorio) reproductor.alternarAleatorio();
    reproductor.reproducir(paraReproducir(canciones, d), 0);
  }

  // ---------- Ordenar ----------
  function pintarMenuOrdenar() {
    $("orden-nombre").textContent = ORDENES[orden].nombre;
    $("menu-ordenar").innerHTML = `
      <div class="menu-titulo">Ordenar por</div>
      ${Object.entries(ORDENES).map(([clave, o]) => `
        <button role="menuitemradio" aria-checked="${clave === orden}" data-orden="${clave}">
          <span>${o.nombre}</span><span class="marca">${clave === orden ? "✓" : ""}</span>
        </button>`).join("")}`;
    $("menu-ordenar").querySelectorAll("[data-orden]").forEach((b) => {
      b.onclick = () => {
        if (b.dataset.orden === "azar") olvidarAzar(todos); // elegirlo otra vez = mezclar de nuevo
        orden = b.dataset.orden;
        guardar("col.orden", orden);
        cerrarMenus();
        actualizar();
      };
    });
  }

  // ---------- Filtros ----------
  function pintarChips() {
    const activo = memoria.activo;
    $("chips").innerHTML = fijados.map((tipo) => {
      const encendido = activo?.tipo === tipo;
      return `<div class="desplegable">
        <button class="chip ${encendido ? "encendido" : ""}" data-chip="${tipo}">${encendido && activo.valor !== undefined ? texto(FILTROS[tipo].etiqueta(activo.valor)) : FILTROS[tipo].nombre}${FILTROS[tipo].grupo === "dato" ? iconos.abajo : ""}</button>
        <div class="menu" data-menu-chip="${tipo}" role="menu" hidden></div>
      </div>`;
    }).join("");
    $("chips").querySelectorAll("[data-chip]").forEach((b) => {
      b.onclick = (e) => {
        e.stopPropagation();
        const tipo = b.dataset.chip;
        if (FILTROS[tipo].grupo === "rapida") return aplicarFiltro(memoria.activo?.tipo === tipo ? null : { tipo });
        const menu = $("chips").querySelector(`[data-menu-chip="${tipo}"]`);
        const abrir = menu.hidden;
        cerrarMenus();
        if (abrir) { pintarValores(menu, tipo, false); menu.hidden = false; }
      };
    });
    const hay = Boolean(memoria.activo);
    $("btn-filtros").classList.toggle("encendido", hay && !fijados.includes(memoria.activo.tipo));
  }

  function pintarMenuFiltros() {
    const menu = $("menu-filtros");
    const item = (tipo) => {
      const f = FILTROS[tipo];
      const fijado = fijados.includes(tipo);
      const detalle = f.detalle ?? (f.valores ? `${f.valores(todos).length}` : "");
      return `<div class="menu-fila ${memoria.activo?.tipo === tipo ? "encendido" : ""}">
        <button role="menuitem" data-filtro="${tipo}"><span>${f.nombre}</span><span class="apagado">${texto(detalle)}</span></button>
        <button class="fijar ${fijado ? "fijado" : ""}" data-fijar="${tipo}" title="${fijado ? "Quitar de los accesos rápidos" : "Fijar como acceso rápido"}"
          ${!fijado && fijados.length >= MAX_FIJADOS ? "disabled" : ""}>${iconos.chincheta}</button>
      </div>`;
    };
    const tipos = Object.keys(FILTROS);
    menu.innerHTML = `
      <div class="menu-titulo">Por dato</div>${tipos.filter((t) => FILTROS[t].grupo === "dato").map(item).join("")}
      <div class="menu-titulo">Listas rápidas</div>${tipos.filter((t) => FILTROS[t].grupo === "rapida").map(item).join("")}`;
    menu.querySelectorAll("[data-filtro]").forEach((b) => {
      b.onclick = (e) => {
        e.stopPropagation();
        const tipo = b.dataset.filtro;
        if (FILTROS[tipo].grupo === "rapida") aplicarFiltro({ tipo });
        else pintarValores(menu, tipo, true);
      };
    });
    menu.querySelectorAll("[data-fijar]").forEach((b) => {
      b.onclick = (e) => {
        e.stopPropagation();
        fijados = alternarFijado(fijados, b.dataset.fijar);
        guardar("col.fijados", fijados);
        pintarChips();
        pintarMenuFiltros();
      };
    });
  }

  // Lista de valores de un filtro (artistas, años…), con buscador si son muchos.
  function pintarValores(menu, tipo, conVolver) {
    const f = FILTROS[tipo];
    const valores = f.valores(todos);
    const activo = memoria.activo?.tipo === tipo ? memoria.activo.valor : undefined;
    menu.innerHTML = `
      ${conVolver ? `<button class="menu-volver" data-volver>${iconos.volver}${f.nombre}</button>` : `<div class="menu-titulo">${f.nombre}</div>`}
      ${valores.length > 12 ? `<input class="menu-buscar" type="search" placeholder="Buscar…" aria-label="Buscar ${f.nombre.toLowerCase()}">` : ""}
      <div class="menu-valores">
        ${valores.map((v) => `<button role="menuitemradio" aria-checked="${v.valor === activo}" data-valor="${texto(v.valor)}">
          <span>${texto(f.mostrar ? f.mostrar(v.valor) : v.valor)}</span><span class="apagado">${numero(v.cuantos)}</span></button>`).join("")}
      </div>`;
    menu.querySelector("[data-volver]")?.addEventListener("click", (e) => { e.stopPropagation(); pintarMenuFiltros(); });
    const buscador = menu.querySelector(".menu-buscar");
    if (buscador) {
      buscador.onclick = (e) => e.stopPropagation();
      buscador.oninput = () => {
        const q = plano(buscador.value.trim());
        menu.querySelectorAll("[data-valor]").forEach((b) => { b.hidden = !plano(b.dataset.valor).includes(q); });
      };
      setTimeout(() => buscador.focus(), 0);
    }
    menu.querySelectorAll("[data-valor]").forEach((b, i) => {
      b.onclick = () => aplicarFiltro(valores[i].valor === activo ? null : { tipo, valor: valores[i].valor });
    });
  }

  function aplicarFiltro(activo) {
    memoria.activo = activo;
    abierto = null;
    cerrarMenus();
    actualizar();
  }

  function cerrarMenus() {
    raiz.querySelectorAll(".menu").forEach((m) => { m.hidden = true; });
    raiz.querySelectorAll("[aria-haspopup]").forEach((b) => b.setAttribute("aria-expanded", "false"));
  }

  const alternarMenu = (boton, menu, pintar) => (e) => {
    e.stopPropagation();
    const abrir = menu.hidden;
    cerrarMenus();
    if (abrir) { pintar(); menu.hidden = false; boton.setAttribute("aria-expanded", "true"); }
  };
  $("btn-filtros").onclick = alternarMenu($("btn-filtros"), $("menu-filtros"), pintarMenuFiltros);
  $("btn-ordenar").onclick = alternarMenu($("btn-ordenar"), $("menu-ordenar"), pintarMenuOrdenar);
  const alClicFuera = (e) => { if (!e.target.closest(".menu")) cerrarMenus(); };
  const alEscape = (e) => { if (e.key === "Escape") cerrarMenus(); };
  document.addEventListener("click", alClicFuera);
  document.addEventListener("keydown", alEscape);
  limpiezas.push(() => { document.removeEventListener("click", alClicFuera); document.removeEventListener("keydown", alEscape); });

  // ---------- Buscador ----------
  let esperaBusqueda = null;
  $("buscar").value = memoria.busqueda;
  $("buscar").oninput = () => {
    clearTimeout(esperaBusqueda);
    esperaBusqueda = setTimeout(buscar, 200); // esperar a que deje de escribir
  };
  limpiezas.push(() => clearTimeout(esperaBusqueda));
  async function buscar() {
    memoria.busqueda = $("buscar").value.trim();
    encontrados = memoria.busqueda ? new Set(await llamar("musica.Servicio.BuscarDiscos", memoria.busqueda).catch(() => [])) : null;
    if (salio) return;
    abierto = null;
    actualizar();
  }

  // ---------- Lista (cuando hay filtro o búsqueda) ----------
  function pintarLista() {
    const caja = $("lista");
    const canciones = vista.reduce((s, d) => s + d.canciones, 0);
    const etiquetas = [];
    if (memoria.activo) etiquetas.push(`<span class="chip encendido">${texto(FILTROS[memoria.activo.tipo].etiqueta(memoria.activo.valor))}<button data-quitar="filtro" title="Quitar filtro">${iconos.quitar}</button></span>`);
    if (memoria.busqueda) etiquetas.push(`<span class="chip encendido">«${texto(memoria.busqueda)}»<button data-quitar="busqueda" title="Quitar búsqueda">${iconos.quitar}</button></span>`);
    $("barra-lista").innerHTML = `
      <button class="boton con-icono" id="volver-flow">${iconos.volver}Volver al Cover Flow</button>
      ${etiquetas.join("")}
      <span class="apagado" id="cuenta-lista">${numero(vista.length)} ${vista.length === 1 ? "disco" : "discos"} · ${cuantos(canciones, "canción", "canciones")}</span>
      <span class="espacio"></span>
      <div class="opciones" role="group" aria-label="Ver la lista">
        <button data-vista="disco" aria-pressed="${!memoria.porCancion}">Por disco</button>
        <button data-vista="cancion" aria-pressed="${memoria.porCancion}">Por canción</button>
      </div>`;
    $("barra-lista").querySelectorAll("[data-vista]").forEach((b) => {
      b.onclick = () => { memoria.porCancion = b.dataset.vista === "cancion"; abierto = null; pintarLista(); };
    });
    $("volver-flow").onclick = () => { memoria.busqueda = ""; $("buscar").value = ""; encontrados = null; aplicarFiltro(null); };
    $("barra-lista").querySelectorAll("[data-quitar]").forEach((b) => {
      b.onclick = () => {
        if (b.dataset.quitar === "filtro") aplicarFiltro(null);
        else { $("buscar").value = ""; buscar(); }
      };
    });

    tabla?.quitar(); tabla = null;
    if (memoria.porCancion) return pintarPorCancion(caja);
    caja.innerHTML = vista.length
      ? vista.map((d, i) => `
        <div class="disco-fila ${abierto === d.id ? "abierto" : ""}" data-id="${d.id}" style="animation-delay:${Math.min(i, 12) * 25}ms">
          <div class="fila-disco" data-abrir="${d.id}">
            <div class="mini-portada">${portada(d, 300)}</div>
            <div class="fila-textos"><div class="fila-titulo">${texto(d.titulo)}</div><div class="apagado">${datosDisco(d, false)}</div></div>
            <span class="apagado">${cuantos(d.canciones, "canción", "canciones")}</span>
            <span class="estrellas" title="${d.calificacion} de 5">${"★".repeat(d.calificacion)}${"☆".repeat(5 - d.calificacion)}</span>
            <span class="apagado">${numero(d.escuchas)} ${d.escuchas === 1 ? "escucha" : "escuchas"}</span>
            <button class="boton-redondo acento" data-tocar="${d.id}" title="Reproducir ${texto(d.titulo)}">${iconos.reproducir}</button>
          </div>
          ${abierto === d.id ? `<div class="tabla-canciones" id="tabla-lista"></div>` : ""}
        </div>`).join("")
      : `<p class="apagado vacio">Nada coincide.</p>`;

    caja.querySelectorAll("[data-abrir]").forEach((f) => {
      f.oncontextmenu = (e) => menuDisco(e, vista.find((x) => x.id === Number(f.dataset.abrir)));
      f.onclick = (e) => {
        const d = vista.find((x) => x.id === Number(f.dataset.abrir));
        if (e.target.closest("[data-tocar]")) return reproducirDisco(d);
        abierto = abierto === d.id ? null : d.id;
        pintarLista();
      };
    });
    if (abierto && !vista.some((x) => x.id === abierto)) abierto = null;
    if (abierto) {
      const d = vista.find((x) => x.id === abierto);
      llamar("musica.Servicio.Canciones", d.id).then((c) => {
        const cajaTabla = $("tabla-lista");
        if (!salio && cajaTabla) tabla = tablaCanciones(cajaTabla, d, c);
      });
    }
  }

  // Lista «Por canción»: todas las canciones de los discos que se ven, juntas.
  // Con búsqueda, solo las que coinciden (o las de un disco/artista que coincide).
  let pedidoLista = 0;
  async function pintarPorCancion(caja) {
    caja.innerHTML = `<div class="tabla-canciones lista-por-cancion" id="tabla-lista"></div>`;
    const yo = ++pedidoLista;
    todasCanciones ??= await llamar("musica.Servicio.TodasLasCanciones").catch(() => []);
    if (salio || yo !== pedidoLista || !memoria.porCancion || !$("tabla-lista")) return;
    const posicion = new Map(vista.map((d, i) => [d.id, i]));
    const q = plano(memoria.busqueda);
    const tiene = (x) => plano(x).includes(q);
    const lista = todasCanciones
      .filter((c) => posicion.has(c.discoId))
      .filter((c) => memoria.activo?.tipo !== "marca" || marcasDe(c).includes(memoria.activo.valor)) // del disco, solo las que la tienen
      .filter((c) => {
        if (!q) return true;
        const d = vista[posicion.get(c.discoId)];
        return tiene(c.titulo) || tiene(c.artista) || tiene(d.titulo) || tiene(d.artista);
      })
      .sort((a, b) => posicion.get(a.discoId) - posicion.get(b.discoId) || a.numDisco - b.numDisco || a.pista - b.pista);
    tabla?.quitar();
    tabla = tablaPorCancion($("tabla-lista"), lista);
    const cuantos = new Set(lista.map((c) => c.discoId)).size;
    $("cuenta-lista").textContent = `${numero(lista.length)} ${lista.length === 1 ? "canción" : "canciones"} de ${cuantos === 1 ? "1 disco" : `${numero(cuantos)} discos`}`;
  }

  // ---------- Todo junto ----------
  function actualizar() {
    pintarChips();
    $("orden-nombre").textContent = ORDENES[orden].nombre;
    vista = filtrar(ordenar(todos, orden), memoria.activo, encontrados);
    const enLista = Boolean(memoria.activo || encontrados);
    $("escenario").hidden = enLista;
    $("bajo-flow").hidden = enLista;
    $("lista").hidden = !enLista;
    $("barra-lista").hidden = !enLista;
    if (enLista) {
      cerrarDetalle();
      pintarLista();
    } else {
      tabla?.quitar(); tabla = null;
      flujo.poner(vista, memoria.centroId);
      if (!vista.length) $("bajo-flow").innerHTML = `<p class="apagado">Agrega tu carpeta de música en <a href="#/ajustes">Ajustes</a>.</p>`;
      if (!memoria.detalle) cerrarDetalle();
    }
  }

  async function cargar() {
    const [discos, resumen] = await Promise.all([
      llamar("musica.Servicio.Discos").catch(() => []),
      llamar("musica.Servicio.Resumen").catch(() => null),
    ]);
    if (salio) return;
    todos = discos;
    todasCanciones = null; // la colección pudo cambiar
    if (resumen) $("resumen").textContent = `${cuantos(resumen.canciones, "canción", "canciones")} · ${cuantos(resumen.discos, "disco", "discos")} · ${cuantos(resumen.artistas, "artista", "artistas")}`;
    if (llegada && llegada !== "listas") {
      memoria.activo = null; memoria.busqueda = "";
      const artista = artistaDeRuta(llegada);
      if (artista === null) { // un disco (p. ej. desde el inicio): mostrarlo sin filtros
        memoria.centroId = Number(llegada); memoria.detalle = true; recienLlegado = true;
      } else {
        const propio = artistaDeDiscos(todos, artista);
        if (propio) memoria.activo = { tipo: "artista", valor: propio };
        else { memoria.busqueda = artista; memoria.porCancion = true; } // solo aparece de invitado: sus canciones
      }
      $("buscar").value = memoria.busqueda;
    }
    llegada = ""; // solo al llegar: si la colección cambia después, no se pisa lo que se eligió
    // El disco abierto pudo desaparecer (se eliminó su última canción).
    if (!todos.some((d) => d.id === memoria.centroId)) memoria.detalle = false;
    if (memoria.busqueda) encontrados = new Set(await llamar("musica.Servicio.BuscarDiscos", memoria.busqueda).catch(() => []));
    if (salio) return;
    actualizar();
  }

  $("aleatorio-todo").onclick = async () => {
    const todas = await llamar("musica.Servicio.TodasLasCanciones").catch(() => []);
    if (!todas.length) return;
    if (!reproductor.aleatorio) reproductor.alternarAleatorio();
    reproductor.reproducir(todas, Math.floor(Math.random() * todas.length));
  };

  cargar();
  limpiezas.push(escuchar("musica:cambio", () => cargar()));
  // Cambiaron las marcas: si se está filtrando por una, la lista cambia; si no, basta con los datos.
  const alCambiarMarcas = async () => {
    if (memoria.activo?.tipo === "marca") return cargar();
    todos = await llamar("musica.Servicio.Discos").catch(() => todos);
    todasCanciones = null;
  };
  window.addEventListener("marcas", alCambiarMarcas);
  limpiezas.push(() => window.removeEventListener("marcas", alCambiarMarcas));
  return () => { limpiezas.forEach((f) => f()); tabla?.quitar(); };
}

// ---------- Ayudantes ----------
function portada(d, lado) {
  return d.portada
    ? `<img src="/medios/portada/${d.portada}/${lado}" alt="" loading="lazy">`
    : `<div class="sin-portada" style="background:${d.color || "var(--soft)"}">${iconos.nota}</div>`;
}

function datosDisco(d, conCanciones = true) {
  return [d.artista, d.anio, d.genero, conCanciones ? cuantos(d.canciones, "canción", "canciones") : ""].filter(Boolean).map((x) => texto(x)).join(" · ");
}
