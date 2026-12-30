// Página Metadatos (#/musica/metadatos/<disco>), v0.6.
//
// «Revisar y aceptar» (0.5.4): al abrir un disco la app lo busca sola en
// MusicBrainz. Lo que encuentra queda en una nota arriba y no cambia nada hasta pulsar
// «Usar estos datos» (lo pidió Martin, 29-12-2026). Cada dato cambiado muestra lo que había
// antes; Martin corrige lo que esté mal (o lo devuelve con ↺) y guarda.
//
// «Más campos» abre la edición detallada (compositor, BPM, tono, nº de disco,
// ordenar y renombrar con otro patrón…). Las dos vistas editan lo mismo.
//
// Asistente «Para revisar» (#/musica/metadatos/arreglar): recorre los discos que el
// arreglo automático no se atrevió a tocar, uno por uno: «Guardar y seguir» o «Saltar». Mientras revisa
// uno, el siguiente ya se está buscando.
//
// Una sola canción (#/musica/metadatos/<disco>/<canción>, 0.10.7): la misma página, pero las demás del
// disco no se ven ni se tocan. Para varias, «Más campos» tiene «Solo las elegidas».
//
// Las etiquetas se leen y escriben en Go (internal/metadatos); aquí solo se editan.
// Lo que se ve se arma en capas (coleccion/metadatos.js › armarEditado): archivos,
// encima la propuesta de MusicBrainz, si se pidió usarla, y encima lo tocado a mano.
import { llamar } from "../go.js";
import { iconos } from "../iconos.js";
import { texto } from "../formato.js";
import { avisar, confirmar, preguntar, pedirLetra } from "../aviso.js";
import { htmlEstrellas, conectarEstrellas } from "../estrellas.js";
import { ir } from "../rutas.js";
import { rutaMetadatos } from "../coleccion/editar-cancion.js";
import { conectarDiscos } from "../coleccion/elegir-disco.js";
import { listaDe, pintarSugerencias, recordarUsados } from "../coleccion/sugerencias.js";
import {
  faltantes, valorComun, contarCambios, CAMPOS_DISCO, CAMPOS_CANCION,
  armarEditado, diferencias, esRecopilatorio, propuestaDelNombre,
} from "../coleccion/metadatos.js";

const ESTADOS = {
  completa: "Completa",
  incompleta: "Incompleta",
  sinPortada: "Sin portada",
};

// Discos que el asistente ya mostró mientras la app está abierta (no se repiten).
const vistosAsistente = new Set();
// Búsquedas hechas por adelantado: disco → promesa de { ficha, resultado }.
const adelantadas = new Map();

export function paginaMetadatos() {
  return `
    <button class="volver" id="md-volver">${iconos.volver}<span>Volver</span></button>
    <header class="cabecera-coleccion">
      <div>
        <h2 class="titulo-pagina" id="md-titulo">Metadatos</h2>
        <p class="apagado" id="md-sub"></p>
      </div>
      <div class="botones">
        <button class="boton con-icono" id="md-todo" hidden>${iconos.lista}<span>Todo el disco</span></button>
        <button class="boton con-icono" id="md-vista">${iconos.editar}<span>Más campos</span></button>
        <button class="boton con-icono" id="md-buscar">${iconos.varita}<span>Buscar de nuevo</span></button>
      </div>
    </header>
    <div class="md-avance" id="md-avance" hidden><i id="md-avance-barra"></i></div>
    <section class="panel md-estado" id="md-estado" hidden></section>
    <div class="metadatos" id="md-cuerpo"><p class="apagado">Leyendo las canciones…</p></div>
    <div class="md-barra" id="md-barra">
      <span id="md-pendientes"></span>
      <button class="boton con-icono" id="md-deshacer">${iconos.restablecer}<span>Deshacer</span></button>
      <button class="boton con-icono" id="md-saltar" hidden>${iconos.siguiente}<span>Saltar</span></button>
      <button class="boton principal con-icono" id="md-guardar">${iconos.guardar}<span>Guardar</span></button>
    </div>
    <div id="md-sugerencias" hidden></div>`;
}

// Un campo de texto. valor undefined = las canciones elegidas tienen valores distintos.
function campo(c, valor, clase = "", bloqueado = false) {
  return `<label class="md-campo ${clase}"><span>${c.nombre}</span>
    <input type="text" data-campo="${c.clave}"${listaDe(c.clave)} value="${texto(String(mostrar(valor)))}" ${c.numero ? 'inputmode="numeric" maxlength="4"' : ""}
      placeholder="${valor === undefined ? "Varios" : ""}" spellcheck="false" autocomplete="off" ${bloqueado ? "disabled" : ""}></label>`;
}

const mostrar = (v) => v === undefined || v === 0 ? "" : v;
const legible = (v) => v === undefined ? "varios" : v === "" || v === 0 ? "vacío" : String(v);
const DEF = Object.fromEntries([...CAMPOS_DISCO, ...CAMPOS_CANCION].map((c) => [c.clave, c]));

export function activarMetadatos(raiz, ruta) {
  const asistente = ruta.detalle === "arreglar" ? { cola: [], total: 0, hechos: 0 } : null;
  let disco = asistente ? 0 : Number(ruta.detalle);
  const solo = asistente ? 0 : Number(ruta.cancion) || 0; // la única canción que se edita (0 = todo el disco)
  const deAgregar = ruta.desde === "agregar";
  let ficha = null;
  let original = [];          // etiquetas como están en los archivos
  let editado = [];           // lo que se ve (armarEditado)
  let manual = new Map();     // "i:clave" → valor escrito o devuelto a mano
  let sugerencia = null;      // { estado: "buscando"|"lista"|"error", propuestas, elegida, notas, portada, error }
  let portadaArchivo = null;  // portada elegida desde un archivo
  let delArchivo = null;      // la propuesta que sale del nombre de los archivos, si la hay
  let aplicada = null;        // la propuesta que Martin pidió usar (encontrarla no la aplica)
  let portadaUsada = null;    // la portada encontrada que eligió
  let portadaElegida = "actual"; // "actual" | "sugerida" | "archivo"
  let vista = localStorage.getItem("metadatos.vista") === "detalle" ? "detalle" : "revision";
  let elegidas = new Set();   // canciones elegidas en la vista detallada
  let soloElegidas = false;   // en la vista detallada, los datos del disco van solo a las elegidas
  let guardando = false;
  let vivo = true;

  const $ = (sel) => raiz.querySelector(sel);
  pintarSugerencias($("#md-sugerencias"));

  // Letra (0.6.4): se edita en una ventana y se guarda al tiro, aparte del resto.
  const botonLetra = (c, i, conTexto = false) =>
    `<button type="button" class="md-letra ${conTexto ? "boton chico" : ""} ${c.tieneLetra ? "con-letra" : ""}" data-letra="${i}"
      title="${c.tieneLetra ? "Editar la letra" : "Agregar letra"}" aria-label="${c.tieneLetra ? "Editar la letra" : "Agregar letra"}">${iconos.letra}${conTexto ? (c.tieneLetra ? "Letra" : "Agregar letra") : ""}</button>`;
  $("#md-cuerpo").addEventListener("click", async (e) => {
    const b = e.target.closest("[data-letra]");
    if (!b || !ficha) return;
    e.stopPropagation();
    const i = Number(b.dataset.letra);
    const c = ficha.canciones[i];
    const actual = await llamar("musica.Servicio.Letra", c.id).catch(() => "");
    const nueva = await pedirLetra({ titulo: `Letra · ${editado[i]?.titulo || c.archivo}`, valor: actual });
    if (nueva === null || nueva === actual) return;
    try {
      await llamar("musica.Servicio.GuardarLetra", c.id, nueva);
      window.dispatchEvent(new CustomEvent("arreglo-a-mano")); // la mascota: hábito «Cuidar la colección»
      c.tieneLetra = nueva.trim() !== "";
      raiz.querySelectorAll(`[data-letra="${i}"]`).forEach((x) => {
        x.classList.toggle("con-letra", c.tieneLetra);
        x.title = c.tieneLetra ? "Editar la letra" : "Agregar letra";
        if (x.classList.contains("boton")) x.innerHTML = iconos.letra + (c.tieneLetra ? "Letra" : "Agregar letra");
      });
      confirmar(b.isConnected ? b : null, c.tieneLetra ? "Letra guardada" : "Letra quitada");
    } catch (err) {
      avisar(err?.message || "No se pudo guardar la letra");
    }
  });
  // Buscar en Google (Martin, 30-12-2026): la canción, o la carátula del disco en Imágenes. Con lo que
  // se ve en pantalla, aunque no se haya guardado.
  const botonCaratula = () => `<button type="button" class="boton chico" data-google="caratula">${iconos.buscar}Buscar carátula</button>`;
  $("#md-cuerpo").addEventListener("click", (e) => {
    const b = e.target.closest("[data-google]");
    if (!b || !ficha) return;
    e.stopPropagation();
    const caratula = b.dataset.google === "caratula";
    const i = caratula ? 0 : Number(b.dataset.google), c = editado[i] || {};
    const que = caratula
      ? [c.artistaDisco || c.artista || "", c.disco || c.titulo || ficha.canciones[i].archivo.replace(/\.[^.]+$/, ""), "carátula"]
      : [c.artista || c.artistaDisco || "", c.titulo || ficha.canciones[i].archivo.replace(/\.[^.]+$/, "")];
    confirmar(b);
    llamar("musica.Servicio.BuscarEnGoogle", que.filter(Boolean).join(" "), caratula).catch(() => avisar("No se pudo abrir el navegador"));
  });
  $("#md-volver").onclick = () => ir(asistente ? "#/musica/metadatos/automatico" : deAgregar ? "#/musica/agregar" : "#/musica/coleccion");
  $("#md-volver span").textContent = asistente ? "Volver a Metadatos" : deAgregar ? "Volver a Agregar" : "Volver a la Colección";

  const editables = () => ficha.canciones.map((c, i) => ({ c, i })).filter(({ c }) => c.editable);
  const todos = () => editables().map(({ i }) => i);
  const indicesElegidos = () => editables().filter(({ c }) => elegidas.has(c.id)).map(({ i }) => i);
  // A qué canciones se aplica (y se guarda) lo que se ve.
  const ambito = () => soloElegidas && vista === "detalle" ? indicesElegidos() : todos();

  $("#md-todo").hidden = !solo;
  $("#md-todo").onclick = () => ir(rutaMetadatos(disco));

  const propuesta = () => sugerencia?.estado === "lista" ? sugerencia.propuestas[sugerencia.elegida] || null : null;
  const portadaNueva = () => portadaElegida === "sugerida" ? portadaUsada
    : portadaElegida === "archivo" ? portadaArchivo : null;
  const cambiosEn = (idx) => contarCambios(idx.map((i) => original[i]), idx.map((i) => editado[i])) + (portadaNueva() ? 1 : 0);
  const cambios = () => cambiosEn(ambito());
  const portadaPara = (i) => ambito().includes(i) ? portadaNueva() : null;

  function recalcular() {
    editado = armarEditado(ficha.canciones, original, aplicada, manual);
  }

  // Escribe un valor a mano en una canción.
  function poner(i, clave, valor) {
    manual.set(`${i}:${clave}`, valor);
    editado[i][clave] = valor;
  }

  // ---------- Ponerle los datos de otro disco ----------

  let discos = null; // los de la Colección; se piden al escribir por primera vez
  const pedirDiscos = () => (discos ??= llamar("musica.Servicio.Discos").catch(() => { discos = null; return []; }));

  // Rellena lo del disco (y su portada). Título, artista y número de cada canción no se tocan.
  async function usarDisco(d) {
    const r = await llamar("musica.Servicio.DatosDeDisco", d.id).catch((e) => { avisar(e?.message || "No se pudo leer ese disco"); return null; });
    if (!r || !vivo || !ficha) return;
    for (const clave of [...CAMPOS_DISCO.map((c) => c.clave), "totalDiscos"]) {
      if (r.etiquetas[clave]) for (const i of ambito()) poner(i, clave, r.etiquetas[clave]);
    }
    if (r.portada) {
      portadaArchivo = { ...r.portada, deDisco: true };
      portadaElegida = "archivo";
    }
    repintar();
  }

  // ---------- Cargar y buscar ----------

  async function buscarFicha(id) {
    const f = await llamar("musica.Servicio.FichaDisco", id);
    if (solo) f.canciones = f.canciones.filter((c) => c.id === solo);
    const pistas = f.canciones.filter((c) => c.editable).map((c) => ({ id: c.id, etiquetas: c.etiquetas }));
    return { ficha: f, pistas };
  }

  // Busca un disco en MusicBrainz (con su portada). Se usa también para adelantar el siguiente.
  async function buscarDisco(pistas) {
    if (!pistas.length) return { propuestas: [], notas: [] };
    const r = await llamar("musica.Servicio.AutocompletarDisco", pistas);
    const res = { propuestas: r.propuestas || [], notas: r.notas || [], portada: null };
    const p = res.propuestas[0];
    if (p) res.portada = await llamar("musica.Servicio.PortadaSugerida", p.edicionId, p.grupoId).catch(() => null);
    return res;
  }

  function adelantar(id) {
    if (!adelantadas.has(id)) {
      const pedido = buscarFicha(id).then(async ({ ficha: f, pistas }) => ({ ficha: f, resultado: await buscarDisco(pistas) }));
      pedido.catch(() => adelantadas.delete(id));
      adelantadas.set(id, pedido);
    }
    return adelantadas.get(id);
  }

  // conservar: lo escrito a mano que quedó sin guardar, por canción (Map id → { clave: valor }).
  async function cargar(id, { buscar = true, conservar = null } = {}) {
    let previa = null;
    try {
      previa = adelantadas.get(id) || null;
      ficha = (await buscarFicha(id)).ficha;
    } catch (e) {
      if (!vivo) return;
      $("#md-cuerpo").innerHTML = `<p class="apagado">No se pudo abrir el disco: ${texto(e?.message || String(e))}</p>`;
      for (const id of ["#md-barra", "#md-vista", "#md-buscar"]) $(id).hidden = true; // no hay nada que guardar ni buscar
      return;
    }
    if (!vivo) return;
    disco = ficha.id;
    original = ficha.canciones.map((c) => ({ ...c.etiquetas }));
    manual = new Map();
    ficha.canciones.forEach((c, i) => {
      for (const [clave, valor] of Object.entries(conservar?.get(c.id) || {})) manual.set(`${i}:${clave}`, valor);
    });
    portadaArchivo = null;
    portadaElegida = "actual";
    const ids = new Set(ficha.canciones.filter((c) => c.editable).map((c) => c.id));
    elegidas = new Set([...elegidas].filter((x) => ids.has(x)));
    if (!elegidas.size && ids.size) elegidas.add(ficha.canciones.find((c) => c.editable).id);
    sugerencia = null;
    aplicada = portadaUsada = null;
    delArchivo = propuestaDelNombre(ficha.canciones);
    recalcular();
    dibujar();
    if (!buscar || !ids.size) return pintarEstado();
    // Lo del nombre del archivo se muestra al tiro; MusicBrainz puede tardar.
    if (delArchivo) recibir({ propuestas: [], notas: ["Buscando también en MusicBrainz…"], portada: null });
    else { sugerencia = { estado: "buscando" }; pintarEstado(); }
    const pedida = disco;
    try {
      // Si el asistente ya lo buscó por adelantado, se usa eso (las etiquetas no cambiaron).
      const r = previa ? (await previa).resultado : await buscarDisco(editables().map(({ c, i }) => ({ id: c.id, etiquetas: original[i] })));
      adelantadas.delete(pedida);
      if (!vivo || pedida !== disco) return;
      recibir(r);
    } catch (e) {
      adelantadas.delete(pedida);
      if (!vivo || pedida !== disco) return;
      if (delArchivo) return recibir({ propuestas: [], notas: ["No se pudo buscar en MusicBrainz"], portada: null });
      sugerencia = { estado: "error", error: e?.message || String(e) };
      pintarEstado();
    }
  }

  function recibir(r) {
    // Si el archivo dice otro artista, eso va primero: MusicBrainz buscó con el que está mal.
    if (delArchivo) r = { ...r, propuestas: [delArchivo, ...r.propuestas], portada: null };
    sugerencia = { estado: "lista", propuestas: r.propuestas, notas: r.notas, elegida: 0, portada: r.portada };
    // Solo se muestra: los campos no se tocan hasta que Martin pulse «Usar estos datos». La nota
    // es más alta que «Buscando…»: la página se corre lo mismo, para que el campo no se mueva.
    const campo = document.activeElement?.closest("#md-cuerpo") ? document.activeElement : null;
    const antes = campo?.getBoundingClientRect().top;
    pintarEstado();
    pintarPortadas();
    if (campo) document.getElementById("pagina").scrollTop += campo.getBoundingClientRect().top - antes;
  }

  function usarPropuesta() {
    aplicada = propuesta();
    elegirPortadaSugerida();
    recalcular();
    repintar();
  }

  // Al usar la propuesta, su portada se elige si el disco no tiene o la encontrada es más grande.
  function elegirPortadaSugerida() {
    if (portadaElegida === "archivo" || !sugerencia?.portada) return;
    const actual = editables().map(({ i }) => original[i]).find((e) => e.portada);
    const mejor = !actual || (actual.portadaAncho || 0) < sugerencia.portada.ancho;
    portadaElegida = mejor ? "sugerida" : "actual";
    portadaUsada = mejor ? sugerencia.portada : null;
  }

  async function elegirEdicion(n) {
    sugerencia.elegida = n;
    sugerencia.portada = null;
    pintarEstado();
    pintarPortadas();
    const p = propuesta();
    if (p.delNombre) return;
    const port = await llamar("musica.Servicio.PortadaSugerida", p.edicionId, p.grupoId).catch(() => null);
    if (!vivo || propuesta() !== p || !port) return;
    sugerencia.portada = port;
    if (aplicada === p) elegirPortadaSugerida(); // ya pidió usarla: llegó su portada
    pintarPortadas();
    pintarBarra();
  }

  // ---------- Dibujo general ----------

  function dibujar() {
    const recuento = `${ficha.canciones.length} ${ficha.canciones.length === 1 ? "canción" : "canciones"}`;
    $("#md-titulo").textContent = asistente ? "Para revisar" : solo ? "Una canción" : "Metadatos";
    $("#md-sub").textContent = solo ? `${original[0]?.titulo || ficha.canciones[0]?.archivo || "Ya no está en este disco"} · ${ficha.titulo} · ${ficha.artista}`
      : `${ficha.titulo} · ${ficha.artista} · ${recuento}`;
    $("#md-vista").innerHTML = `${vista === "revision" ? iconos.editar : iconos.lista}<span>${vista === "revision" ? "Más campos" : "Vista simple"}</span>`;
    if (asistente) {
      const pos = asistente.total - asistente.cola.length;
      $("#md-avance").hidden = false;
      $("#md-avance-barra").style.width = `${Math.round(100 * pos / Math.max(1, asistente.total))}%`;
      $("#md-sub").textContent = `Disco ${pos} de ${asistente.total} · ${ficha.titulo} · ${ficha.artista}`;
    }
    $("#md-cuerpo").className = vista === "revision" ? "md-revision" : "metadatos";
    if (vista === "revision") dibujarRevision();
    else dibujarDetalle();
    pintarBarra();
  }

  // Vuelve a pintar el contenido sin perder la vista (tras buscar, elegir edición, deshacer…).
  function repintar() {
    if (!ficha) return;
    const seguir = dondeEscribe();
    if (vista === "revision") { pintarPortadas(); pintarFilasDisco(); pintarFilasCanciones(); }
    else { pintarLista(); pintarDisco(); pintarCancion(); }
    pintarBarra();
    seguir();
  }

  // Si se está escribiendo en un campo justo cuando llega la respuesta de MusicBrainz, al volver
  // a dibujar se sigue en el mismo campo y en la misma letra.
  function dondeEscribe() {
    const el = document.activeElement;
    if (!el?.dataset.campo || !$("#md-cuerpo").contains(el)) return () => {};
    const buscar = `[data-campo="${el.dataset.campo}"]`;
    const i = [...raiz.querySelectorAll(buscar)].indexOf(el);
    const { selectionStart: de, selectionEnd: a } = el;
    return () => {
      const nuevo = raiz.querySelectorAll(buscar)[i];
      if (!nuevo || nuevo === document.activeElement) return;
      nuevo.focus({ preventScroll: true });
      nuevo.setSelectionRange(de, a);
    };
  }

  function pintarEstado() {
    const caja = $("#md-estado");
    if (!sugerencia) { caja.hidden = true; return; }
    caja.hidden = false;
    if (sugerencia.estado === "buscando") {
      caja.className = "panel md-estado buscando";
      caja.innerHTML = `<span class="md-girando" aria-hidden="true"></span><span>Buscando el disco en MusicBrainz…</span>`;
      return;
    }
    if (sugerencia.estado === "error") {
      caja.className = "panel md-estado";
      caja.innerHTML = `<span>No se pudo buscar: ${texto(sugerencia.error)}. Puedes completarlo aquí mismo.</span>`;
      return;
    }
    const p = propuesta();
    if (!p) {
      caja.className = "panel md-estado";
      caja.innerHTML = `<span>No encontré este disco en MusicBrainz. Puedes completarlo aquí mismo.</span>
        ${sugerencia.notas.map((n) => `<span class="apagado md-nota">${texto(n)}</span>`).join("")}`;
      return;
    }
    const encontradas = p.canciones.filter((c) => c.encontrada).length;
    const { disco: datos, canciones } = diferencias(editado, armarEditado(ficha.canciones, original, p, manual), todos());
    const nuevos = datos.length + canciones > 0;
    const portadaMejor = sugerencia.portada && portadaElegida !== "sugerida" && !ficha.portada;
    caja.className = `panel md-estado encontrado ${nuevos ? "por-usar" : ""}`;
    caja.innerHTML = `
      <div class="md-estado-linea">
        <span>${p.delNombre ? "<b>El nombre del archivo dice otro artista</b>" : `<b>Encontrado en MusicBrainz</b> ${p.porHuella ? "por el sonido" : "por el nombre"} · ${encontradas} de ${p.canciones.length} canciones · ${p.coincidencia} %`}${nuevos ? "" : aplicada === p ? " · en uso" : " · el disco ya tiene estos datos"}</span>
        ${nuevos || portadaMejor ? `<button class="boton principal" id="md-usar">Usar estos datos</button>` : ""}
      </div>
      ${nuevos ? `<div class="md-hallazgo">${datos.map((d) => `<span>${d.nombre}: <s>${texto(legible(d.antes))}</s> <b>${texto(legible(d.despues))}</b></span>`).join("")}
        ${p.delNombre ? p.canciones.map((c) => `<span><b>${texto(c.etiquetas.artista)}</b> · ${texto(c.etiquetas.titulo)}</span>`).join("")
          : canciones ? `<span>Datos de ${canciones} ${canciones === 1 ? "canción" : "canciones"}</span>` : ""}</div>` : ""}
      ${sugerencia.propuestas.length > 1 ? `<div class="chips md-ediciones">${sugerencia.propuestas.map((q, k) => `
        <button class="chip ${k === sugerencia.elegida ? "encendido" : ""}" data-edicion="${k}">${q.delNombre ? "Nombre del archivo" : texto([q.disco, q.anio || "", q.pais, q.formato, `${q.pistas} pistas`].filter(Boolean).join(" · "))}</button>`).join("")}</div>` : ""}
      ${sugerencia.notas.map((n) => `<span class="apagado md-nota">${texto(n)}</span>`).join("")}`;
    const usar = $("#md-usar");
    if (usar) usar.onclick = usarPropuesta;
    caja.querySelectorAll("[data-edicion]").forEach((b) => {
      b.onclick = () => { if (Number(b.dataset.edicion) !== sugerencia.elegida) elegirEdicion(Number(b.dataset.edicion)); };
    });
  }

  function pintarBarra() {
    const n = cambios();
    const en = ambito().length;
    $("#md-pendientes").textContent = n ? `${n} ${n === 1 ? "cambio" : "cambios"} por guardar${en < todos().length ? ` en ${en} ${en === 1 ? "canción" : "canciones"}` : ""}` : "Sin cambios";
    $("#md-deshacer").hidden = !n;
    $("#md-saltar").hidden = !asistente;
    $("#md-guardar span").textContent = guardando ? "Guardando…" : asistente ? (n ? "Guardar y seguir" : "Seguir") : "Guardar";
    $("#md-guardar").disabled = guardando || (!asistente && !n);
    pintarBotonRenombrar();
    if (sugerencia?.estado === "lista") pintarEstado(); // la nota dice qué cambiaría sobre lo que hay ahora
  }

  // ---------- Vista simple: revisar y aceptar ----------

  function dibujarRevision() {
    $("#md-cuerpo").innerHTML = `
      <section class="panel md-rev-disco">
        <div class="md-rev-portadas" id="md-rev-portadas"></div>
        <div class="md-rev-filas" id="md-rev-disco"></div>
      </section>
      <section class="panel md-rev-canciones">
        <div class="panel-cabecera"><h3>${solo ? "Canción" : "Canciones"}</h3></div>
        <div class="md-rev-tabla" id="md-rev-canciones"></div>
        <label class="md-ordenar"><input type="checkbox" id="md-ordenar" ${localStorage.getItem("metadatos.ordenar") === "si" ? "checked" : ""}>
          <span>Al guardar, ordenar los archivos como <span class="mono" id="md-ordenar-patron">Artista / Disco / 01 Título</span></span></label>
      </section>`;
    $("#md-ordenar").onchange = (e) => localStorage.setItem("metadatos.ordenar", e.target.checked ? "si" : "no");
    cargarPatrones().then(() => { if ($("#md-ordenar-patron")) $("#md-ordenar-patron").textContent = muestra(patron); });
    pintarPortadas();
    pintarFilasDisco();
    pintarFilasCanciones();
  }

  function pintarPortadas() {
    const caja = $("#md-rev-portadas");
    if (!caja) return;
    const actual = ficha.portada ? `<img src="/medios/portada/${ficha.portada}/600" alt="">` : `<span class="md-sin-portada">${iconos.nota}</span>`;
    const opciones = [{ id: "actual", html: actual, nombre: ficha.portada ? "La de ahora" : "Sin portada" }];
    const hallada = portadaElegida === "sugerida" ? portadaUsada : sugerencia?.portada;
    if (hallada) opciones.push({ id: "sugerida", html: `<img src="data:${hallada.tipo};base64,${hallada.datos}" alt="">`, nombre: `Encontrada · ${hallada.ancho} px` });
    if (portadaArchivo) opciones.push({ id: "archivo", html: `<img src="data:${portadaArchivo.tipo};base64,${portadaArchivo.datos}" alt="">`, nombre: `${portadaArchivo.deDisco ? "La del disco" : "Tu imagen"} · ${portadaArchivo.ancho} px` });
    caja.innerHTML = `
      <div class="md-rev-opciones">${opciones.map((o) => `
        <button class="md-rev-portada ${portadaElegida === o.id ? "elegida" : ""}" data-portada="${o.id}" ${opciones.length === 1 ? "tabindex='-1'" : ""}>
          <span class="md-rev-img">${o.html}</span><span class="md-rev-pie">${o.nombre}</span>
        </button>`).join("")}</div>
      <button class="boton chico" id="md-otra-portada">${iconos.editar}Elegir imagen…</button>
      ${botonCaratula()}`;
    caja.querySelectorAll("[data-portada]").forEach((b) => {
      b.onclick = () => {
        if (opciones.length === 1) return;
        portadaElegida = b.dataset.portada;
        if (portadaElegida === "sugerida") portadaUsada = hallada;
        confirmar(b);
        pintarPortadas();
        pintarFilasCanciones();
        pintarBarra();
      };
    });
    $("#md-otra-portada").onclick = elegirPortada;
  }

  // Una fila «nombre · valor (antes: …) · ↺».
  function filaRevision({ nombre, clave, valor, antes, cambiada, numero, ancho, extra = "" }) {
    return `<div class="md-rev-fila ${cambiada ? "cambiada" : ""}" data-fila="${clave}">
      <span class="md-rev-nombre">${nombre}</span>
      <div class="md-rev-valor ${ancho ? "" : "corto"}">
        <input type="text" data-campo="${clave}"${listaDe(clave)} value="${texto(String(mostrar(valor)))}" placeholder="${valor === undefined ? "Varios" : ""}" aria-label="${nombre}"
          ${numero ? 'inputmode="numeric" maxlength="4"' : ""} spellcheck="false" autocomplete="off">
        <small class="md-antes">${cambiada ? `antes: <s>${texto(legible(antes))}</s>` : ""}</small>
      </div>
      ${extra}
      <button class="md-revertir" data-revertir="${clave}" title="Dejar como estaba" aria-label="Dejar ${nombre} como estaba" ${cambiada ? "" : "hidden"}>${iconos.restablecer}</button>
    </div>`;
  }

  function pintarFilasDisco() {
    const caja = $("#md-rev-disco");
    if (!caja) return;
    const idx = todos();
    caja.innerHTML = CAMPOS_DISCO.map((c) => {
      const valor = valorComun(editado, idx, c.clave);
      const antes = valorComun(original, idx, c.clave);
      const cambiada = idx.some((i) => (original[i][c.clave] ?? "") !== (editado[i][c.clave] ?? ""));
      return filaRevision({ ...c, valor, antes, cambiada, ancho: c.ancho || c.clave === "genero" });
    }).join("");
    caja.querySelectorAll("input[data-campo]").forEach((inp) => {
      inp.oninput = () => {
        const clave = inp.dataset.campo;
        const v = leerCampo(inp);
        const recop = esRecopilatorio(editado, idx);
        for (const i of idx) {
          // En un disco de un solo artista, el artista de cada canción sigue al del disco.
          if (clave === "artistaDisco" && sigueAlDisco(editado[i], recop)) poner(i, "artista", v);
          poner(i, clave, v);
        }
        if (solo && clave === "artistaDisco") pintarFilasCanciones();
        marcarFila(inp.closest(".md-rev-fila"), idx.some((i) => (original[i][clave] ?? "") !== (editado[i][clave] ?? "")),
          valorComun(original, idx, clave));
        pintarBarra();
        refrescarPuntos();
      };
      inp.onkeydown = teclas;
    });
    conectarDiscos(caja.querySelector("[data-campo=disco]"), pedirDiscos, usarDisco);
    caja.querySelectorAll("[data-revertir]").forEach((b) => {
      b.onclick = () => {
        const clave = b.dataset.revertir;
        const recop = esRecopilatorio(original, idx);
        for (const i of idx) {
          if (clave === "artistaDisco" && sigueAlDisco(editado[i], recop)) poner(i, "artista", original[i].artista);
          poner(i, clave, original[i][clave]);
        }
        confirmar(b);
        pintarFilasDisco();
        pintarFilasCanciones();
        pintarBarra();
      };
    });
  }

  // Con una sola canción no se sabe si el disco es de varios artistas: lo dice si los dos coinciden.
  const sigueAlDisco = (e, recop) => solo ? !e.artista || e.artista === e.artistaDisco : !recop;

  function marcarFila(fila, cambiada, antes) {
    fila.classList.toggle("cambiada", cambiada);
    fila.querySelector(".md-antes").innerHTML = cambiada ? `antes: <s>${texto(legible(antes))}</s>` : "";
    fila.querySelector(".md-revertir").hidden = !cambiada;
  }

  const CLAVES_FILA = ["pista", "titulo", "artista"];

  function pintarFilasCanciones() {
    const caja = $("#md-rev-canciones");
    if (!caja) return;
    const recop = Boolean(solo) || esRecopilatorio(editado, todos()) || esRecopilatorio(original, todos());
    const separable = !solo && !asistente && ficha.canciones.length > 1;
    caja.classList.toggle("con-artista", recop && !solo);
    caja.classList.toggle("solo", Boolean(solo));
    caja.innerHTML = `
      <div class="md-rev-cabeza apagado"><span>Nº</span><span>Título</span>${recop && !solo ? "<span>Artista</span>" : ""}<span></span></div>
      ${ficha.canciones.map((c, i) => {
        if (!c.editable) {
          return `<div class="md-rev-cancion bloqueada" title="${texto(c.error || "")}"><span></span>
            <span class="md-rev-archivo">${texto(c.archivo)} <span class="apagado">· ${texto(c.error || "no se puede editar")}</span></span></div>`;
        }
        const e = editado[i], o = original[i];
        const cambiada = CLAVES_FILA.some((k) => (o[k] ?? "") !== (e[k] ?? ""));
        const antes = [o.pista ? String(o.pista).padStart(2, "0") : "", o.titulo || c.archivo, recop ? o.artista : ""].filter(Boolean).join(" · ");
        const { estado, faltan } = faltantes(e, portadaNueva());
        return `<div class="md-rev-cancion ${cambiada ? "cambiada" : ""}" data-i="${i}">
          <input class="md-rev-num mono" type="text" data-campo="pista" value="${e.pista || ""}" inputmode="numeric" maxlength="3" aria-label="Nº de pista">
          <div class="md-rev-valor">
            <input type="text" data-campo="titulo" value="${texto(e.titulo || "")}" placeholder="${texto(c.archivo)}" spellcheck="false" autocomplete="off" aria-label="Título">
            <small class="md-antes">${cambiada ? `antes: <s>${texto(antes)}</s>` : ""}</small>
          </div>
          ${recop ? `<div class="md-rev-valor">${solo ? '<small class="md-rev-rotulo">Artista</small>' : ""}<input type="text" data-campo="artista"${listaDe("artista")} value="${texto(e.artista || "")}" spellcheck="false" autocomplete="off" aria-label="Artista"></div>` : ""}
          <span class="md-rev-fin">
            ${c.conFlac ? '<span class="marca-flac">FLAC</span>' : ""}
            ${separable ? `<button type="button" class="md-letra con-letra" data-solo="${c.id}" title="Editar solo esta canción" aria-label="Editar solo esta canción">${iconos.editar}</button>` : ""}
            <button type="button" class="md-letra con-letra" data-google="${i}" title="Buscar en Google" aria-label="Buscar en Google">${iconos.buscar}</button>
            ${botonLetra(c, i)}
            <i class="md-punto ${estado}" title="${texto(faltan.length ? `Falta: ${faltan.join(", ")}` : "Completa")}"></i>
            <button class="md-revertir" data-revertir title="Dejar como estaba" aria-label="Dejar la canción como estaba" ${cambiada ? "" : "hidden"}>${iconos.restablecer}</button>
          </span>
        </div>`;
      }).join("")}`;
    caja.querySelectorAll("[data-solo]").forEach((b) => { b.onclick = () => ir(rutaMetadatos(disco, b.dataset.solo)); });
    caja.querySelectorAll(".md-rev-cancion[data-i]").forEach((fila) => {
      const i = Number(fila.dataset.i);
      fila.querySelectorAll("input[data-campo]").forEach((inp) => {
        inp.oninput = () => {
          const clave = inp.dataset.campo;
          let v = inp.value;
          if (clave === "pista") {
            v = v.replace(/\D/g, "");
            if (v !== inp.value) inp.value = v;
            v = Number(v) || 0;
          }
          poner(i, clave, v);
          const o = original[i];
          const cambiada = CLAVES_FILA.some((k) => (o[k] ?? "") !== (editado[i][k] ?? ""));
          fila.classList.toggle("cambiada", cambiada);
          const antes = [o.pista ? String(o.pista).padStart(2, "0") : "", o.titulo || ficha.canciones[i].archivo].filter(Boolean).join(" · ");
          fila.querySelector(".md-antes").innerHTML = cambiada ? `antes: <s>${texto(antes)}</s>` : "";
          fila.querySelector(".md-revertir").hidden = !cambiada;
          pintarBarra();
          refrescarPuntos();
        };
        inp.onkeydown = teclas;
      });
      fila.querySelector("[data-revertir]").onclick = (ev) => {
        for (const k of CLAVES_FILA) poner(i, k, original[i][k]);
        confirmar(ev.currentTarget);
        pintarFilasCanciones();
        pintarBarra();
      };
    });
  }

  // Puntos de estado de cada canción, sin redibujar (se perdería el foco).
  function refrescarPuntos() {
    if (vista !== "revision") return refrescarEstados();
    raiz.querySelectorAll(".md-rev-cancion[data-i]").forEach((fila) => {
      const { estado, faltan } = faltantes(editado[Number(fila.dataset.i)], portadaNueva());
      const p = fila.querySelector(".md-punto");
      p.className = `md-punto ${estado}`;
      p.title = faltan.length ? `Falta: ${faltan.join(", ")}` : "Completa";
    });
  }

  function leerCampo(inp) {
    if (!DEF[inp.dataset.campo]?.numero) return inp.value;
    const v = inp.value.replace(/\D/g, "");
    if (v !== inp.value) inp.value = v;
    return Number(v) || 0;
  }

  function teclas(e) {
    if (e.key === "Enter") guardar();
    if (e.key === "Escape") e.currentTarget.blur();
  }

  // ---------- Vista detallada: más campos ----------

  function dibujarDetalle() {
    $("#md-cuerpo").innerHTML = `
      <section class="panel md-canciones">
        <div class="panel-cabecera"><h3>Canciones</h3><button class="boton chico" id="md-todas"></button></div>
        <div class="md-lista" id="md-lista"></div>
        <div class="md-leyenda">${Object.entries(ESTADOS).map(([k, n]) => `<span><i class="md-punto ${k}"></i>${n}</span>`).join("")}</div>
      </section>
      <div class="md-lado">
        <section class="panel md-disco">
          <div class="panel-cabecera"><h3>Disco</h3>
            ${editables().length > 1 ? `<div class="opciones" id="md-ambito" role="group" aria-label="A qué canciones se aplica">
              <button data-elegidas="no" aria-pressed="${!soloElegidas}">Todo el disco</button>
              <button data-elegidas="si" aria-pressed="${soloElegidas}">Solo las elegidas</button></div>` : ""}</div>
          <div class="md-disco-cuerpo">
            <div class="md-portada">
              <div class="md-portada-img" id="md-portada"></div>
              <button class="boton chico" id="md-cambiar-portada">${iconos.editar}Cambiar portada</button>
              ${botonCaratula()}
              <span class="apagado md-portada-info" id="md-portada-info"></span>
            </div>
            <div class="md-campos" id="md-campos-disco"></div>
          </div>
        </section>
        <section class="panel md-cancion">
          <div class="panel-cabecera"><h3 id="md-titulo-cancion"></h3><span id="md-letra-detalle"></span><span id="md-estrellas"></span></div>
          <div class="md-faltan apagado" id="md-faltan"></div>
          <div class="md-campos" id="md-campos-cancion"></div>
          <div class="apagado md-archivo" id="md-archivo"></div>
        </section>
        <section class="panel md-renombrar">
          <div class="panel-cabecera"><h3>Ordenar y renombrar</h3></div>
          <div class="chips md-patrones" id="md-patrones"></div>
          <label class="md-campo ancho"><span>Patrón</span>
            <input type="text" class="mono" id="md-patron" spellcheck="false" autocomplete="off"></label>
          <div class="md-plan" id="md-plan"></div>
          <div class="botones"><button class="boton principal con-icono" id="md-renombrar" disabled>${iconos.ordenar}<span>Renombrar</span></button></div>
        </section>
      </div>`;
    $("#md-todas").onclick = (e) => {
      const ids = editables().map(({ c }) => c.id);
      elegidas = elegidas.size === ids.length ? new Set(ids.slice(0, 1)) : new Set(ids);
      confirmar(e.currentTarget);
      cambioElegidas();
    };
    $("#md-ambito")?.querySelectorAll("button").forEach((b) => {
      b.onclick = () => {
        soloElegidas = b.dataset.elegidas === "si";
        $("#md-ambito").querySelectorAll("button").forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
        cambioElegidas();
      };
    });
    $("#md-cambiar-portada").onclick = elegirPortada;
    activarRenombrar();
    pintarLista();
    pintarDisco();
    pintarCancion();
  }

  function pintarLista() {
    if (!$("#md-lista")) return;
    const ids = editables().map(({ c }) => c.id);
    $("#md-todas").textContent = elegidas.size === ids.length && ids.length > 1 ? "Solo una" : "Todas";
    $("#md-lista").innerHTML = ficha.canciones.map((c, i) => {
      const e = editado[i];
      const { estado, faltan } = c.editable ? faltantes(e, portadaPara(i)) : { estado: "", faltan: [] };
      const sel = elegidas.has(c.id);
      const titulo = c.editable ? (e.titulo || c.archivo) : c.archivo;
      const nota = c.editable ? (faltan.length ? `Falta: ${faltan.join(", ")}` : "Completa") : c.error;
      return `<label class="md-fila ${sel ? "elegida" : ""} ${c.editable ? "" : "bloqueada"}" title="${texto(nota)}">
        <input type="checkbox" data-id="${c.id}" ${sel ? "checked" : ""} ${c.editable ? "" : "disabled"} aria-label="Elegir ${texto(titulo)}">
        <span class="mono apagado md-num">${e.pista || ""}</span>
        <span class="md-nombre">${texto(titulo)}${c.conFlac ? '<span class="marca-flac">FLAC</span>' : ""}</span>
        ${c.editable ? `<i class="md-punto ${estado}" aria-label="${ESTADOS[estado]}"></i>` : `<i class="md-punto bloqueo" aria-label="${texto(c.error)}"></i>`}
      </label>`;
    }).join("");
    $("#md-lista").querySelectorAll("input[type=checkbox]").forEach((ch) => {
      ch.onchange = () => {
        const id = Number(ch.dataset.id);
        if (ch.checked) elegidas.add(id);
        else if (elegidas.size > 1) elegidas.delete(id);
        else ch.checked = true; // siempre queda al menos una
        cambioElegidas();
      };
    });
  }

  function cambioElegidas() {
    pintarLista();
    pintarDisco();
    pintarCancion();
    pintarBarra();
  }

  function pintarDisco() {
    if (!$("#md-campos-disco")) return;
    const idx = ambito();
    $("#md-campos-disco").innerHTML = CAMPOS_DISCO.map((c) => campo(c, valorComun(editado, idx, c.clave), c.ancho ? "ancho" : "")).join("");
    conectarCampos($("#md-campos-disco"), ambito);
    conectarDiscos($("#md-campos-disco [data-campo=disco]"), pedirDiscos, usarDisco);
    pintarPortadaDetalle();
  }

  function pintarPortadaDetalle() {
    const caja = $("#md-portada");
    if (!caja) return;
    const nueva = portadaNueva();
    if (nueva) {
      caja.innerHTML = `<img src="data:${nueva.tipo};base64,${nueva.datos}" alt="Portada nueva">`;
      $("#md-portada-info").textContent = `${nueva.ancho} × ${nueva.alto} · nueva, para ${ambito().length} ${ambito().length === 1 ? "canción" : "canciones"}`;
      return;
    }
    caja.innerHTML = ficha.portada
      ? `<img src="/medios/portada/${ficha.portada}/600" alt="Portada de ${texto(ficha.titulo)}">`
      : `<span class="md-sin-portada">${iconos.nota}</span>`;
    const con = editables().filter(({ i }) => original[i].portada);
    const conTam = con.find(({ i }) => original[i].portadaAncho);
    const tam = conTam ? `${original[conTam.i].portadaAncho} × ${original[conTam.i].portadaAlto} · ` : "";
    const total = editables().length;
    $("#md-portada-info").textContent = !con.length ? "Ninguna canción tiene portada"
      : con.length === total ? `${tam}incrustada en ${total === 1 ? "la canción" : `las ${total} canciones`}`
      : `${tam}incrustada en ${con.length} de ${total} canciones`;
  }

  function pintarCancion() {
    if (!$("#md-campos-cancion")) return;
    const idx = indicesElegidos();
    const una = idx.length === 1 ? ficha.canciones[idx[0]] : null;
    $("#md-titulo-cancion").textContent = una
      ? `Canción ${editado[idx[0]].pista || ""}${editado[idx[0]].pista ? " · " : ""}${editado[idx[0]].titulo || una.archivo}`
      : `${idx.length} canciones`;
    $("#md-letra-detalle").innerHTML = una
      ? `<button type="button" class="boton chico" data-google="${idx[0]}" title="Buscar en Google">${iconos.buscar}Buscar</button>${botonLetra(una, idx[0], true)}` : "";
    $("#md-estrellas").innerHTML = una ? htmlEstrellas({ id: una.id, calificacion: una.calificacion }) : "";
    if (una) conectarEstrellas($("#md-estrellas"));
    const faltan = una ? faltantes(editado[idx[0]], portadaPara(idx[0])).faltan : [];
    $("#md-faltan").textContent = faltan.length ? `Falta: ${faltan.join(", ")}` : "";
    $("#md-campos-cancion").innerHTML = CAMPOS_CANCION.map((c) => campo(c, valorComun(editado, idx, c.clave), c.ancho ? "ancho" : c.corto ? "corto" : "", c.unaPorUna && idx.length > 1)).join("");
    $("#md-archivo").textContent = una ? `${una.archivo}${una.conFlac ? " · también se escribe en su gemelo FLAC" : ""}` : "";
    conectarCampos($("#md-campos-cancion"), indicesElegidos);
  }

  // Lo que se escribe en un campo va a las canciones que correspondan.
  function conectarCampos(caja, destino) {
    caja.querySelectorAll("input[data-campo]").forEach((inp) => {
      inp.oninput = () => {
        const v = leerCampo(inp);
        for (const i of destino()) poner(i, inp.dataset.campo, v);
        pintarBarra();
        refrescarEstados();
      };
      inp.onkeydown = teclas;
    });
  }

  // Puntos de estado y textos que dependen de lo escrito, sin redibujar los campos.
  function refrescarEstados() {
    if (!$("#md-lista")) return;
    const filas = $("#md-lista").querySelectorAll(".md-fila");
    ficha.canciones.forEach((c, i) => {
      if (!c.editable) return;
      const { estado, faltan } = faltantes(editado[i], portadaPara(i));
      const punto = filas[i].querySelector(".md-punto");
      punto.className = `md-punto ${estado}`;
      punto.setAttribute("aria-label", ESTADOS[estado]);
      filas[i].title = faltan.length ? `Falta: ${faltan.join(", ")}` : "Completa";
      filas[i].querySelector(".md-nombre").firstChild.textContent = editado[i].titulo || c.archivo;
      filas[i].querySelector(".md-num").textContent = editado[i].pista || "";
    });
    const idx = indicesElegidos();
    if (idx.length === 1) {
      const e = editado[idx[0]];
      $("#md-titulo-cancion").textContent = `Canción ${e.pista || ""}${e.pista ? " · " : ""}${e.titulo || ficha.canciones[idx[0]].archivo}`;
      const f = faltantes(e, portadaPara(idx[0])).faltan;
      $("#md-faltan").textContent = f.length ? `Falta: ${f.join(", ")}` : "";
    }
  }

  async function elegirPortada(e) {
    const boton = e.currentTarget;
    try {
      const p = await llamar("musica.Servicio.ElegirPortada");
      if (!p || !vivo) return;
      portadaArchivo = p;
      portadaElegida = "archivo";
      confirmar(boton);
      repintar();
    } catch (err) {
      avisar(err?.message || "No se pudo usar esa imagen");
    }
  }

  // ---------- Ordenar y renombrar ----------
  // La vista previa sale de las etiquetas YA guardadas en los archivos: con cambios
  // pendientes, primero hay que guardar.
  let patrones = null;
  let patron = "";
  let plan = [];
  let renombrando = false;
  let relojPlan = null;

  async function cargarPatrones() {
    if (!patrones) {
      patrones = await llamar("musica.Servicio.Patrones").catch(() => ({ patrones: [], elegido: "{artista}/{disco}/{nº} {título}" }));
      patron = patrones.elegido;
    }
  }

  async function activarRenombrar() {
    await cargarPatrones();
    if (!vivo || !$("#md-patrones")) return;
    const pintarChips = () => {
      $("#md-patrones").innerHTML = patrones.patrones.map((x) => `<button class="chip ${x === patron ? "encendido" : ""}" data-patron="${texto(x)}">${texto(muestra(x))}</button>`).join("");
      $("#md-patrones").querySelectorAll("[data-patron]").forEach((b) => {
        b.onclick = () => { patron = b.dataset.patron; $("#md-patron").value = patron; pintarChips(); pedirPlan(); };
      });
    };
    pintarChips();
    $("#md-patron").value = patron;
    $("#md-patron").oninput = () => {
      patron = $("#md-patron").value;
      pintarChips();
      clearTimeout(relojPlan);
      relojPlan = setTimeout(pedirPlan, 300);
    };
    $("#md-renombrar").onclick = renombrar;
    pedirPlan();
  }

  // Cómo se ve un patrón: «Artista / Disco / 01 Título».
  const muestra = (x) => x.replace(/\{artista canción\}/g, "Artista").replace(/\{artista\}/g, "Artista").replace(/\{disco\}/g, "Disco")
    .replace(/\{año\}/g, "Año").replace(/\{nº\}/g, "01").replace(/\{título\}/g, "Título").replace(/\//g, " / ");

  async function pedirPlan() {
    const pedido = patron;
    const r = await llamar("musica.Servicio.PlanRenombrar", disco, patron, solo ? [solo] : []).catch(() => null);
    if (!vivo || !$("#md-plan") || pedido !== patron) return;
    plan = r || [];
    const mover = plan.filter((x) => !x.igual && !x.nota);
    $("#md-plan").innerHTML = !plan.length ? "" : !mover.length
      ? `<p class="apagado">Todo está en orden con este patrón.</p>`
      : mover.map((x) => `<div class="md-ruta"><s class="mono">${texto(x.antes)}</s><span class="mono">${texto(x.despues)}</span></div>`).join("")
        + plan.filter((x) => x.nota).map((x) => `<div class="md-ruta"><span class="mono apagado">${texto(x.antes)} · ${texto(x.nota)}</span></div>`).join("");
    pintarBotonRenombrar();
  }

  function pintarBotonRenombrar() {
    const b = $("#md-renombrar");
    if (!b) return;
    const n = plan.filter((x) => !x.igual && !x.nota).length;
    const pendientes = cambios() > 0;
    b.disabled = renombrando || !n || pendientes;
    b.querySelector("span").textContent = renombrando ? "Moviendo…" : pendientes && n ? "Guarda los cambios antes de renombrar"
      : n ? `Renombrar ${n} ${n === 1 ? "archivo" : "archivos"}` : "Renombrar";
  }

  async function renombrar(e) {
    if (renombrando) return;
    renombrando = true;
    pintarBotonRenombrar();
    try {
      const r = await llamar("musica.Servicio.Renombrar", disco, patron, solo ? [solo] : []);
      if (!vivo) return;
      if (r.errores?.length) avisar(r.errores[0]);
      else confirmar(e.currentTarget, `${r.movidas} ${r.movidas === 1 ? "archivo movido" : "archivos movidos"}`);
      patrones.elegido = patron;
      await cargar(disco, { buscar: false });
    } catch (err) {
      avisar(err?.message || "No se pudo renombrar");
    } finally {
      renombrando = false;
      if (vivo) pintarBotonRenombrar();
    }
  }

  // ---------- Guardar ----------

  async function guardar() {
    if (guardando || !ficha) return;
    const nueva = portadaNueva();
    const van = new Set(ambito());
    const parcial = van.size < todos().length; // «Solo las elegidas»
    const lista = ficha.canciones
      .map((c, i) => ({ c, i }))
      .filter(({ c, i }) => van.has(i) && c.editable && (nueva || contarCambios([original[i]], [editado[i]]) > 0))
      .map(({ c, i }) => ({ id: c.id, etiquetas: editado[i] }));
    if (!lista.length) {
      if (asistente) siguiente();
      return;
    }
    guardando = true;
    pintarBarra();
    let id = disco;
    let ok = false;
    try {
      const r = await llamar("musica.Servicio.GuardarMetadatos", disco, lista, nueva ? nueva.datos : null);
      if (!vivo) return;
      if (!parcial) id = r.disco || disco; // si van solo algunas, se sigue en el disco de las demás
      ok = !r.errores?.length;
      if (r.guardadas) window.dispatchEvent(new CustomEvent("arreglo-a-mano")); // la mascota: hábito «Cuidar la colección»
      recordarUsados(lista.map((x) => x.etiquetas), $("#md-sugerencias"));
      let mensaje = r.errores?.length ? r.errores[0] : `${r.guardadas} ${r.guardadas === 1 ? "canción guardada" : "canciones guardadas"}`;
      if (vista === "revision" && localStorage.getItem("metadatos.ordenar") === "si") {
        await cargarPatrones();
        const m = await llamar("musica.Servicio.Renombrar", id, patron, solo ? [solo] : []).catch((err) => ({ errores: [err?.message || "No se pudo ordenar"] }));
        if (m.errores?.length) { mensaje = m.errores[0]; ok = false; }
        else if (m.movidas) mensaje += ` · ${m.movidas} ${m.movidas === 1 ? "archivo ordenado" : "archivos ordenados"}`;
      }
      avisar(mensaje);
      if (!asistente && id !== disco) history.replaceState(null, "", rutaMetadatos(id, solo, ruta.desde));
    } catch (err) {
      avisar(err?.message || "No se pudo guardar");
    } finally {
      guardando = false;
    }
    if (!vivo) return;
    if (asistente && ok) {
      asistente.hechos++;
      return siguiente();
    }
    // Tras guardar no se vuelve a proponer: lo que Martin dejó como estaba, queda así.
    const conservar = new Map();
    if (parcial) {
      for (const [llave, valor] of manual) {
        const [i, clave] = llave.split(":");
        const c = ficha.canciones[i];
        if (c && !van.has(Number(i))) conservar.set(c.id, { ...conservar.get(c.id), [clave]: valor });
      }
    }
    await cargar(id, { buscar: false, conservar });
  }

  $("#md-guardar").onclick = guardar;
  $("#md-deshacer").onclick = (e) => {
    manual = new Map();
    portadaArchivo = null;
    aplicada = portadaUsada = null;
    portadaElegida = "actual";
    recalcular();
    confirmar(e.currentTarget, "Todo quedó como estaba");
    repintar();
  };

  $("#md-buscar").onclick = async (e) => {
    if (!ficha || sugerencia?.estado === "buscando") return;
    confirmar(e.currentTarget);
    adelantadas.delete(disco);
    sugerencia = { estado: "buscando" };
    pintarEstado();
    const pedida = disco;
    try {
      const r = await buscarDisco(ambito().map((i) => ({ id: ficha.canciones[i].id, etiquetas: original[i] })));
      if (vivo && pedida === disco) recibir(r);
    } catch (err) {
      if (!vivo || pedida !== disco) return;
      sugerencia = { estado: "error", error: err?.message || String(err) };
      pintarEstado();
    }
  };

  $("#md-vista").onclick = (e) => {
    vista = vista === "revision" ? "detalle" : "revision";
    localStorage.setItem("metadatos.vista", vista);
    confirmar(e.currentTarget);
    if (ficha) dibujar();
  };

  // ---------- Asistente «Por arreglar» ----------

  $("#md-saltar").onclick = async (e) => {
    confirmar(e.currentTarget);
    if (cambios() && !(await preguntar({ titulo: "¿Saltar sin guardar?", texto: "Los cambios de este disco se perderán.", boton: "Saltar", peligro: true }))) return;
    siguiente();
  };

  async function iniciarAsistente() {
    // Los discos que el arreglo automático dejó «para revisar».
    const r = await llamar("musica.Servicio.Arreglos").catch(() => ({ revisar: [] }));
    if (!vivo) return;
    let lista = [...new Set(r.revisar.map((a) => a.disco))];
    if (lista.length && lista.every((id) => vistosAsistente.has(id))) vistosAsistente.clear();
    lista = lista.filter((id) => !vistosAsistente.has(id));
    asistente.cola = lista;
    asistente.total = lista.length;
    siguiente();
  }

  function siguiente() {
    const id = asistente.cola.shift();
    if (id === undefined) return terminarAsistente();
    vistosAsistente.add(id);
    if (asistente.cola.length) adelantar(asistente.cola[0]);
    document.getElementById("pagina").scrollTop = 0;
    cargar(id);
  }

  function terminarAsistente() {
    ficha = null;
    $("#md-avance-barra").style.width = "100%";
    $("#md-estado").hidden = true;
    $("#md-barra").hidden = true;
    $("#md-vista").hidden = true;
    $("#md-buscar").hidden = true;
    $("#md-sub").textContent = "";
    $("#md-cuerpo").className = "md-revision";
    $("#md-cuerpo").innerHTML = `
      <section class="panel md-fin">
        <h3>${asistente.total ? "Revisaste todos los discos dudosos" : "No hay discos para revisar"}</h3>
        <p class="apagado">${asistente.hechos ? `${asistente.hechos} ${asistente.hechos === 1 ? "disco guardado" : "discos guardados"}.` : ""}</p>
        <button class="boton principal con-icono" id="md-fin-volver">${iconos.volver}Volver a Metadatos</button>
      </section>`;
    $("#md-fin-volver").onclick = () => ir("#/musica/metadatos/automatico");
  }

  // Salir con cambios sin guardar: se pregunta antes (app.js lo llama al cambiar de página).
  const antes = () => !ficha || guardando || !cambiosEn(todos()) ? null
    : preguntar({ titulo: "¿Salir sin guardar?", texto: "Los cambios de este disco se perderán.", boton: "Salir sin guardar", peligro: true });

  if (asistente) iniciarAsistente();
  else cargar(disco);
  return Object.assign(() => { vivo = false; }, { antes });
}
