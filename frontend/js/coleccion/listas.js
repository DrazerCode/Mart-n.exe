// listas.js: la pestaña Colección › Listas.
//
// A la izquierda, las listas (Favoritas y Pendientes por escuchar primero, luego las manuales);
// a la derecha, la lista elegida con su mosaico de portadas, botones y canciones.
// Las canciones se reordenan arrastrando el asa ⠿ (solo con el orden original:
// si hay una columna ordenada, el asa se oculta).
// Las marcas («Anime», «En vivo»; marcas.js) son listas con su propio grupo.
// Las listas inteligentes se arman solas con reglas (editor-reglas.js): no se
// arrastran ni se les quitan canciones a mano.
import { opcionKaraoke } from "./preparar-karaoke.js";
import { opcionEditarCancion } from "./editar-cancion.js";
import { llamar, escuchar } from "../go.js";
import { texto, numero, duracionLarga } from "../formato.js";
import { iconos } from "../iconos.js";
import { reproductor } from "../motor-audio/reproductor.js";
import { crearOrden } from "../orden-columnas.js";
import { confirmar, menuContextual, menuEn, pedirTexto, preguntar, avisar } from "../aviso.js";
import { ir } from "../rutas.js";
import { enfocar } from "../teclado/foco.js";
import { reloj } from "./canciones.js";
import { opcionEliminar } from "./eliminar.js";
import { opcionesDeListas, crearListaCon } from "./agregar-a-lista.js";
import { htmlCorazon } from "../favoritos.js";
import { crearMarcaCon, htmlMarcas, refrescarMarcas } from "../marcas.js";
import { htmlEstrellas, conectarEstrellas } from "../estrellas.js";
import { abrirEditor, cargarCampos, describirReglas } from "./editor-reglas.js";

const esFija = (l) => l.tipo === "pendientes" || l.tipo === "favoritas"; // no se renombra ni se borra
const iconoDe = (l) => ({ pendientes: iconos.pendiente, favoritas: iconos.corazon, marca: iconos.marca })[l.tipo] || iconos.lista;
const memoria = { listaId: null }; // lista abierta (se recuerda mientras la app está abierta)
const TIPOS = { favoritas: "Lista fija", pendientes: "Lista fija", manual: "Lista manual", inteligente: "Lista inteligente", marca: "Marca" };
const mensaje = (e) => { const m = String(e?.message || e); return m.charAt(0).toUpperCase() + m.slice(1); };

// Mosaico de portadas: 1 portada entera o 4 en cuadrícula.
export function mosaico(lista, clase) {
  const img = (p) => `<img src="/medios/portada/${p}/300" alt="" loading="lazy">`;
  const p = lista.portadas || [];
  const dentro = p.length >= 4 ? p.slice(0, 4).map(img).join("")
    : p.length ? img(p[0])
    : `<span class="sin-portada">${iconoDe(lista)}</span>`;
  return `<div class="mosaico ${clase} ${p.length >= 4 ? "cuatro" : ""}">${dentro}</div>`;
}

const cuenta = (n) => `${numero(n)} ${n === 1 ? "canción" : "canciones"}`;

export function htmlListas() {
  return `
    <header class="cabecera-coleccion">
      <div><h2 class="titulo-pagina">Listas</h2><p class="apagado" id="listas-resumen">&nbsp;</p></div>
      <button class="boton principal con-icono" id="nueva-lista">${iconos.mas}Nueva lista</button>
    </header>
    <div class="listas">
      <nav class="panel listas-panel" id="listas-panel" aria-label="Listas"></nav>
      <section class="panel lista-detalle" id="lista-detalle"></section>
    </div>`;
}

export function activarListas(raiz) {
  const $ = (id) => raiz.querySelector("#" + id);
  let listas = [];
  let canciones = [];
  let orden = null;
  let arrastrando = false;
  const limpiezas = [];
  let salio = false; // ya se pasó a otra página: lo que llegue tarde de Go no se dibuja
  limpiezas.push(() => { salio = true; });

  let editando = false; // el panel derecho muestra el editor de reglas
  $("nueva-lista").onclick = (e) => {
    e.stopPropagation();
    const r = e.currentTarget.getBoundingClientRect();
    menuEn({ x: r.left, y: r.bottom + 6 }, [
      { texto: "Lista manual…", icono: iconos.lista, accion: async () => {
        const id = await crearListaCon([]);
        if (id) { memoria.listaId = id; cargar(); }
      } },
      { texto: "Marca…", icono: iconos.marca, accion: async () => {
        const id = await crearMarcaCon([]);
        if (id) { memoria.listaId = id; cargar(); }
      } },
      { texto: "Lista inteligente…", icono: iconos.inteligente, accion: () => editar(null) },
    ]);
  };

  // Editor de reglas en el panel derecho (null = lista nueva).
  async function editar(l) {
    editando = true;
    const reglas = l ? await llamar("musica.Servicio.ReglasDeLista", l.id).catch(() => null) : null;
    if (salio) return;
    abrirEditor($("lista-detalle"), {
      id: l?.id ?? null, nombre: l?.nombre ?? "", reglas,
      alTerminar: (id) => {
        editando = false;
        if (id) memoria.listaId = id;
        $("lista-detalle").dataset.lista = ""; // dibujar de nuevo
        cargar();
      },
    });
  }

  // ---------- Panel de la izquierda ----------
  function pintarPanel() {
    const manuales = listas.filter((l) => l.tipo !== "inteligente" && l.tipo !== "marca");
    const marcas = listas.filter((l) => l.tipo === "marca").sort((a, b) => a.nombre.localeCompare(b.nombre, "es"));
    const inteligentes = listas.filter((l) => l.tipo === "inteligente");
    const item = (l) => `
      <button class="item-lista" data-lista="${l.id}" aria-current="${l.id === memoria.listaId}">
        ${mosaico(l, "chico")}
        <span class="item-textos"><span class="item-nombre">${texto(l.nombre)}</span></span>
        <span class="apagado mono">${numero(l.canciones)}</span>
      </button>`;
    $("listas-panel").innerHTML = `<div class="menu-titulo">Manuales</div>${manuales.map(item).join("")}
      ${marcas.length ? `<div class="menu-titulo">Marcas</div>${marcas.map(item).join("")}` : ""}
      ${inteligentes.length ? `<div class="menu-titulo">Inteligentes</div>${inteligentes.map(item).join("")}` : ""}`;
    const n = manuales.length + inteligentes.length;
    $("listas-resumen").textContent = `${numero(n)} ${n === 1 ? "lista" : "listas"}`
      + (inteligentes.length ? ` · ${numero(manuales.length)} ${manuales.length === 1 ? "manual" : "manuales"} y ${numero(inteligentes.length)} ${inteligentes.length === 1 ? "inteligente" : "inteligentes"}` : "")
      + (marcas.length ? ` · ${numero(marcas.length)} ${marcas.length === 1 ? "marca" : "marcas"}` : "");
    $("listas-panel").querySelectorAll("[data-lista]").forEach((b) => {
      const l = listas.find((x) => x.id === Number(b.dataset.lista));
      b.onclick = () => { memoria.listaId = l.id; editando = false; pintarPanel(); abrir(); };
      b.oncontextmenu = (e) => menuContextual(e, opcionesLista(l, b));
    });
  }

  function opcionesLista(l, boton) {
    const fija = esFija(l);
    return [
      { texto: "Reproducir", icono: iconos.reproducir, accion: () => tocarLista(l, false) },
      { texto: "Aleatorio", icono: iconos.aleatorio, accion: () => tocarLista(l, true) },
      { texto: "Reproducir a continuación", icono: iconos.aContinuacion, accion: async () => { reproductor.reproducirAContinuacion(await cancionesDe(l)); confirmar(boton, `«${l.nombre}» sonará a continuación`); } },
      { texto: "Agregar al final de la cola", icono: iconos.alFinal, accion: async () => { reproductor.agregarAlFinal(await cancionesDe(l)); confirmar(boton, `«${l.nombre}» agregada al final de la cola`); } },
      opcionKaraoke(() => cancionesDe(l), `«${l.nombre}»`, boton),
      ...(fija ? [] : ["-",
        ...(l.tipo === "inteligente" ? [{ texto: "Editar reglas…", icono: iconos.inteligente, accion: () => { memoria.listaId = l.id; pintarPanel(); editar(l); } }] : []),
        { texto: "Renombrar…", icono: iconos.editar, accion: () => renombrar(l) },
        ...(l.tipo === "manual" ? [{ texto: "Convertir en marca", icono: iconos.marca, accion: () => convertir(l, true) }] : []),
        ...(l.tipo === "marca" ? [{ texto: "Convertir en lista", icono: iconos.lista, accion: () => convertir(l, false) }] : []),
        { texto: l.tipo === "marca" ? "Borrar marca…" : "Borrar lista…", icono: iconos.borrar, accion: () => borrar(l) },
      ]),
    ];
  }

  const cancionesDe = (l) => llamar("musica.Servicio.CancionesDeLista", l.id).catch(() => []);

  async function tocarLista(l, alAzar) {
    const lista = l.id === memoria.listaId && orden ? orden.filas() : await cancionesDe(l);
    if (!lista.length) return;
    if (reproductor.aleatorio !== alAzar) reproductor.alternarAleatorio();
    reproductor.reproducir(lista, alAzar ? Math.floor(Math.random() * lista.length) : 0);
  }

  async function renombrar(l) {
    const nombre = await pedirTexto({ titulo: l.tipo === "marca" ? "Renombrar marca" : "Renombrar lista", valor: l.nombre });
    if (!nombre || nombre === l.nombre) return;
    await llamar("musica.Servicio.RenombrarLista", l.id, nombre).catch((e) => avisar(mensaje(e)));
    if (l.tipo === "marca") refrescarMarcas();
  }

  async function convertir(l, aMarca) {
    try {
      await llamar("musica.Servicio.ConvertirLista", l.id, aMarca);
      avisar(`«${l.nombre}» ahora es una ${aMarca ? "marca" : "lista"}`);
    } catch (e) { avisar(mensaje(e)); }
    $("lista-detalle").dataset.lista = "";
    refrescarMarcas();
  }

  async function borrar(l) {
    const si = await preguntar({ titulo: `¿Borrar «${l.nombre}»?`, texto: "Las canciones siguen en tu Colección.", boton: "Borrar", peligro: true });
    if (!si) return;
    await llamar("musica.Servicio.BorrarLista", l.id).catch(() => {});
    if (memoria.listaId === l.id) memoria.listaId = null;
    avisar(`${l.tipo === "marca" ? "Marca" : "Lista"} «${l.nombre}» borrada`);
    if (l.tipo === "marca") refrescarMarcas();
  }

  // ---------- Lista abierta ----------
  let pedido = 0;
  async function abrir() {
    const l = listas.find((x) => x.id === memoria.listaId);
    if (!l) { $("lista-detalle").innerHTML = ""; return; }
    if (editando) return;
    const yo = ++pedido;
    const [nuevas] = await Promise.all([cancionesDe(l), l.tipo === "inteligente" ? cargarReglas(l) : null]);
    if (salio || yo !== pedido || editando) return;
    // Si es la misma lista, se conserva la columna ordenada.
    const misma = orden && $("lista-detalle").dataset.lista === String(l.id);
    canciones = nuevas;
    orden = crearOrdenLista(canciones, misma ? orden : null);
    pintarDetalle(l);
  }

  function crearOrdenLista(lista, anterior) {
    const o = crearOrden(lista, {
      titulo: (c) => c.titulo,
      disco: (c) => c.disco,
      estrellas: (c) => c.calificacion,
      escuchas: (c) => c.escuchas,
      duracion: (c) => c.duracionMs,
    });
    if (anterior) o.ponerEstado(anterior.estado()); // misma columna y sentido que antes
    return o;
  }

  const reglasDe = new Map(); // id → reglas (para el resumen bajo el nombre)
  async function cargarReglas(l) {
    reglasDe.set(l.id, await llamar("musica.Servicio.ReglasDeLista", l.id).catch(() => null));
  }

  function pintarDetalle(l) {
    const caja = $("lista-detalle");
    caja.dataset.lista = l.id;
    const fija = esFija(l);
    const inteligente = l.tipo === "inteligente";
    const reglas = inteligente ? reglasDe.get(l.id) : null;
    caja.innerHTML = `
      <div class="lista-cabecera">
        ${mosaico(l, "grande")}
        <div class="lista-info">
          <div class="etiqueta-lista">${TIPOS[l.tipo]}</div>
          <h3 class="lista-nombre">${texto(l.nombre)}</h3>
          ${reglas ? `<div class="resumen-reglas">${texto(describirReglas(reglas))}${reglas.limite ? ` · máx. ${numero(reglas.limite)}` : ""}</div>` : ""}
          <div class="apagado">${cuenta(l.canciones)}${l.canciones ? ` · ${duracionLarga(l.duracionMs)}` : ""}</div>
          <div class="botones">
            <button class="boton-pildora acento" data-accion="reproducir" ${l.canciones ? "" : "disabled"}>${iconos.reproducir}Reproducir</button>
            <button class="boton-redondo" data-accion="aleatorio" title="Aleatorio" ${l.canciones ? "" : "disabled"}>${iconos.aleatorio}</button>
            <button class="boton-redondo" data-accion="continuacion" title="Reproducir a continuación" ${l.canciones ? "" : "disabled"}>${iconos.aContinuacion}</button>
            <button class="boton-redondo" data-accion="final" title="Agregar al final de la cola" ${l.canciones ? "" : "disabled"}>${iconos.alFinal}</button>
            ${fija ? "" : `
              <span class="separador" aria-hidden="true"></span>
              ${inteligente ? `<button class="boton-pildora" data-accion="reglas">${iconos.inteligente}Editar reglas</button>` : ""}
              <button class="boton-redondo" data-accion="renombrar" title="Renombrar">${iconos.editar}</button>
              ${l.tipo === "manual" ? `<button class="boton-redondo" data-accion="convertir" title="Convertir en marca">${iconos.marca}</button>` : ""}
              <button class="boton-redondo" data-accion="borrar" title="${l.tipo === "marca" ? "Borrar marca" : "Borrar lista"}">${iconos.borrar}</button>`}
          </div>
        </div>
      </div>
      <div class="tabla-canciones tabla-lista" id="tabla-lista"></div>`;
    const en = (accion, fn) => { const b = caja.querySelector(`[data-accion="${accion}"]`); if (b) b.onclick = fn; };
    en("reproducir", () => tocarLista(l, false));
    en("aleatorio", () => tocarLista(l, true));
    en("continuacion", (e) => { reproductor.reproducirAContinuacion(orden.filas()); confirmar(e.currentTarget, `«${l.nombre}» sonará a continuación`); });
    en("final", (e) => { reproductor.agregarAlFinal(orden.filas()); confirmar(e.currentTarget, `«${l.nombre}» agregada al final de la cola`); });
    en("renombrar", () => renombrar(l));
    en("convertir", () => convertir(l, true));
    en("reglas", () => editar(l));
    en("borrar", () => borrar(l));
    pintarTabla(l);
  }

  function pintarTabla(l) {
    const caja = $("tabla-lista");
    if (!caja) return;
    if (!canciones.length) {
      caja.innerHTML = `<p class="apagado vacio">${l.tipo === "favoritas" ? "Ninguna canción favorita." : l.tipo === "pendientes" ? "Nada pendiente." : l.tipo === "inteligente" ? "Ninguna canción cumple las reglas." : l.tipo === "marca" ? "Ninguna canción con esta marca." : "Lista vacía."}</p>`;
      return;
    }
    const filas = orden.filas();
    const sonando = reproductor.actual?.id;
    const aMano = l.tipo !== "inteligente"; // se puede arrastrar y quitar
    const conAsa = aMano && !orden.activa();
    caja.innerHTML = `
      <div class="fila encabezados en-lista">
        <span class="col-orden num">#</span><span></span>${orden.encabezado("titulo", "Canción")}${orden.encabezado("disco", "Disco")}${orden.encabezado("estrellas", "Estrellas")}<span></span>
        ${orden.encabezado("escuchas", "Escuchas", "centro")}${orden.encabezado("duracion", "Dur.", "der")}<span></span>
      </div>
      ${filas.map((c, i) => `
        <div class="fila en-lista ${conAsa ? "con-asa" : ""} ${c.id === sonando ? "sonando" : ""}" data-i="${i}">
          <span class="num"><span class="n">${c.id === sonando ? iconos.volumen : i + 1}</span>${conAsa ? `<span class="asa" title="Arrastrar para mover">${iconos.arrastrar}</span>` : ""}</span>
          <span class="mini-portada chica">${c.portada ? `<img src="/medios/portada/${c.portada}/300" alt="" loading="lazy">` : ""}</span>
          <span class="titulo-cancion">${texto(c.titulo)}${htmlMarcas(c, l.tipo === "marca" ? l.nombre : "")}<small>${texto(c.artista)}</small></span>
          <span class="titulo-cancion apagado">${texto(c.disco)}</span>
          ${htmlEstrellas(c)}
          ${htmlCorazon(c)}
          <span class="centro apagado mono">${numero(c.escuchas)}</span>
          <span class="der apagado mono">${reloj(c.duracionMs)}</span>
          <span class="acciones">
            <button class="br-boton chico" data-accion="siguiente" title="Reproducir a continuación">${iconos.aContinuacion}</button>
            <button class="br-boton chico" data-accion="final" title="Agregar al final de la cola">${iconos.alFinal}</button>
            ${aMano && l.tipo !== "favoritas" ? `<button class="br-boton chico" data-accion="quitar" title="${l.tipo === "marca" ? "Quitar la marca" : "Quitar de la lista"}">${iconos.quitar}</button>` : ""}
          </span>
        </div>`).join("")}`;
    orden.activar(caja, () => pintarTabla(l));
    conectarEstrellas(caja);
    caja.querySelectorAll(".fila[data-i]").forEach((f) => {
      const i = Number(f.dataset.i);
      const c = filas[i];
      const aContinuacion = (b) => { reproductor.reproducirAContinuacion([c]); confirmar(b || f, `«${c.titulo}» sonará a continuación`); };
      const alFinal = (b) => { reproductor.agregarAlFinal([c]); confirmar(b || f, `«${c.titulo}» agregada al final de la cola`); };
      f.onclick = (e) => {
        if (e.target.closest(".asa")) return;
        const b = e.target.closest("[data-accion]");
        if (b?.dataset.accion === "siguiente") aContinuacion(b);
        else if (b?.dataset.accion === "final") alFinal(b);
        else if (b?.dataset.accion === "quitar") quitar(l, c);
        else reproductor.reproducir(filas, i);
      };
      f.oncontextmenu = (e) => menuContextual(e, [
        { texto: "Reproducir ahora", icono: iconos.reproducir, accion: () => reproductor.reproducir(filas, i) },
        { texto: "Reproducir a continuación", icono: iconos.aContinuacion, accion: () => aContinuacion() },
        { texto: "Agregar al final de la cola", icono: iconos.alFinal, accion: () => alFinal() },
        opcionKaraoke([c], `«${c.titulo}»`, f),
        { texto: "Ver el disco", icono: iconos.coleccion, accion: () => ir(`#/musica/coleccion/${c.discoId}`) },
        opcionEditarCancion(c),
        ...(aMano && l.tipo !== "favoritas" ? [{ texto: l.tipo === "marca" ? "Quitar esta marca" : "Quitar de esta lista", icono: iconos.quitar, accion: () => quitar(l, c) }] : []),
        ...opcionesDeListas(() => [c], `«${c.titulo}»`, c),
        "-",
        opcionEliminar(c), // sin basurero en la fila: ahí la × ya quita de la lista
      ]);
      // Con el teclado: Alt + ↑ / ↓ mueve la canción un lugar.
      f.onkeydown = (e) => {
        const paso = { ArrowUp: -1, ArrowDown: 1 }[e.key];
        if (!conAsa || !paso || !e.altKey || e.ctrlKey) return;
        e.preventDefault();
        if (i + paso < 0 || i + paso >= canciones.length) return;
        moverCancion(l, i, i + paso);
        enfocar($("tabla-lista").querySelector(`.fila[data-i="${i + paso}"]`));
      };
      f.querySelector(".asa")?.addEventListener("pointerdown", (e) => arrastrar(e, f, l));
    });
  }

  async function quitar(l, c) {
    await llamar("musica.Servicio.QuitarDeLista", l.id, [c.id]).catch(() => {});
    avisar(`«${c.titulo}» ${l.tipo === "marca" ? "sin la marca" : "quitada de"} «${l.nombre}»`);
    if (l.tipo === "marca") refrescarMarcas();
  }

  function moverCancion(l, desde, hacia) {
    const [movida] = canciones.splice(desde, 1);
    canciones.splice(hacia, 0, movida);
    orden = crearOrdenLista(canciones);
    pintarTabla(l); // se ve al instante; Go guarda en segundo plano
    return llamar("musica.Servicio.OrdenarLista", l.id, canciones.map((c) => c.id)).catch(() => {});
  }

  // ---------- Arrastrar para reordenar ----------
  // Con el puntero (no con el arrastre del sistema): funciona igual en Windows y Linux.
  function arrastrar(e, fila, l) {
    e.preventDefault();
    const caja = $("tabla-lista");
    const filas = [...caja.querySelectorAll(".fila[data-i]")];
    const desde = Number(fila.dataset.i);
    let hacia = desde;
    arrastrando = true;
    fila.classList.add("arrastrada");
    caja.classList.add("arrastrando");
    const marcar = () => filas.forEach((f, i) => {
      f.classList.toggle("soltar-antes", i === hacia && hacia < desde);
      f.classList.toggle("soltar-despues", i === hacia && hacia > desde);
    });
    const mover = (ev) => {
      // La fila bajo el puntero (o la primera/última si se sale por arriba/abajo).
      const y = ev.clientY;
      hacia = filas.findIndex((f) => y < f.getBoundingClientRect().bottom);
      if (hacia === -1) hacia = filas.length - 1;
      marcar();
    };
    const soltar = async () => {
      window.removeEventListener("pointermove", mover);
      window.removeEventListener("pointerup", soltar);
      window.removeEventListener("pointercancel", soltar);
      arrastrando = false;
      fila.classList.remove("arrastrada");
      caja.classList.remove("arrastrando");
      if (hacia === desde) return marcar();
      await moverCancion(l, desde, hacia);
    };
    window.addEventListener("pointermove", mover);
    window.addEventListener("pointerup", soltar);
    window.addEventListener("pointercancel", soltar);
  }

  // ---------- Cargar ----------
  async function cargar() {
    [listas] = await Promise.all([llamar("musica.Servicio.Listas").catch(() => []), cargarCampos()]);
    if (salio) return;
    if (!listas.some((l) => l.id === memoria.listaId)) memoria.listaId = listas[0]?.id ?? null;
    pintarPanel();
    abrir();
  }

  const recargar = () => { if (!arrastrando && !editando) cargar(); };
  limpiezas.push(escuchar("musica:listas", recargar));
  limpiezas.push(escuchar("musica:cambio", recargar));
  const alCambiarCancion = () => { const l = listas.find((x) => x.id === memoria.listaId); if (l && orden && !arrastrando && !editando) pintarTabla(l); };
  reproductor.addEventListener("cambio", alCambiarCancion);
  limpiezas.push(() => reproductor.removeEventListener("cambio", alCambiarCancion));
  cargar();
  return () => limpiezas.forEach((f) => f());
}
