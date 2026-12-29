// Descubridor (v0.8).
// Música nueva (etapa 2, musica.Servicio.MusicaNueva): 4 canciones del día y 3 discos de
// la semana de artistas que no tienes, con muestra de 30 s (Apple), «YouTube Music»
// (se abre en el navegador), Conseguir, Guardar y «No me interesa».
// En tu colección (etapa 1, musica.Servicio.Descubrir → biblioteca/gustos.go):
//   - Redescubre: discos de tu colección que casi no suenan y se parecen a lo que más escuchas
//   - Para arriesgarse: discos de tu colección fuera de tu zona
//   - Favoritas olvidadas: canciones que sonaron mucho y hace meses que no
// Tus mezclas (etapa 3, paginas/mezclas.js): listas que se arman solas con tu colección.
// La elección cambia cada día; «Actualizar» pide otra (se recuerda hasta que cambia el día).
import { llamar, escuchar } from "../go.js";
import { iconos } from "../iconos.js";
import { texto, numero } from "../formato.js";
import { reproductor } from "../motor-audio/reproductor.js";
import { paraReproducir, reloj } from "../coleccion/canciones.js";
import { confirmar, menuContextual, menuEn, avisar } from "../aviso.js";
import { htmlCorazon } from "../favoritos.js";
import { opcionesDeListas, agregarAPendientes } from "../coleccion/agregar-a-lista.js";
import { opcionKaraoke } from "../coleccion/preparar-karaoke.js";
import { ir } from "../rutas.js";
import { htmlMezclas, activarMezclas } from "./mezclas.js";

// «hace 4 meses», «hace más de un año»
function haceTiempo(unix) {
  const meses = Math.floor((Date.now() / 1000 - unix) / (30 * 86400));
  if (meses >= 12) return meses >= 24 ? `hace ${Math.floor(meses / 12)} años` : "hace más de un año";
  return meses <= 1 ? "hace un mes" : `hace ${meses} meses`;
}

// La vuelta de hoy también la usa el Remoto (remoto-puente.js): el teléfono muestra lo mismo.
const hoy = () => new Date().toDateString();
export function vuelta() {
  const v = JSON.parse(localStorage.getItem("descubridor.vuelta") || "null");
  return v?.dia === hoy() ? v.n : 0;
}
export const otraVuelta = () => localStorage.setItem("descubridor.vuelta", JSON.stringify({ dia: hoy(), n: vuelta() + 1 }));

export function paginaDescubridor() {
  return `
    <div class="cabecera-descubridor">
      <div>
        <h2 class="titulo-pagina">Descubridor</h2>
        <p class="apagado" id="desc-gustos"></p>
      </div>
      <button class="boton" id="desc-actualizar">${iconos.actualizar}Actualizar</button>
    </div>
    ${htmlMezclas()}
    <p class="apagado desc-estado" id="desc-estado" hidden></p>
    <section class="inicio-bloque" id="desc-bloque-hoy" hidden>
      <h2 class="titulo-bloque titulo-icono"><span class="icono-bloque nuevo">${iconos.nuevo}</span>Música nueva para hoy <span class="apagado">Artistas que no tienes, parecidos a los tuyos</span></h2>
      <div class="rejilla-nuevas" id="desc-hoy"></div>
    </section>
    <section class="inicio-bloque" id="desc-bloque-semana" hidden>
      <h2 class="titulo-bloque titulo-icono"><span class="icono-bloque nuevo">${iconos.coleccion}</span>Discos de la semana</h2>
      <div class="rejilla-descubre" id="desc-semana"></div>
    </section>
    <section class="inicio-bloque" id="desc-bloque-seguras" hidden>
      <h2 class="titulo-bloque titulo-icono"><span class="icono-bloque seguro">${iconos.escudo}</span>Redescubre <span class="apagado">En tu colección, muy cerca de lo que escuchas</span></h2>
      <div class="rejilla-descubre" id="desc-seguras"></div>
    </section>
    <section class="inicio-bloque" id="desc-bloque-arriesgar" hidden>
      <h2 class="titulo-bloque titulo-icono"><span class="icono-bloque arriesgado">${iconos.dado}</span>Para arriesgarse <span class="apagado">En tu colección, fuera de tu zona</span></h2>
      <div class="rejilla-descubre tres" id="desc-arriesgar"></div>
    </section>
    <section class="inicio-bloque panel" id="desc-bloque-olvidadas" hidden>
      <h2 class="titulo-bloque titulo-icono"><span class="icono-bloque">${iconos.recuerdo}</span>Favoritas olvidadas <span class="apagado">Sonaron mucho y hace meses que no</span></h2>
      <div class="lista-top" id="desc-olvidadas"></div>
    </section>
    <section class="inicio-bloque panel" id="desc-bloque-guardados" hidden>
      <h2 class="titulo-bloque titulo-icono"><span class="icono-bloque">${iconos.pendiente}</span>Guardados para conseguir</h2>
      <div class="lista-top" id="desc-guardados"></div>
    </section>
    <p class="apagado vacio" id="desc-vacio" hidden>Agrega tu carpeta de música en <a href="#/ajustes"><u>Ajustes</u></a>.</p>`;
}

const portada = (x) => x.portada
  ? `<img src="/medios/portada/${x.portada}/300" alt="" loading="lazy">`
  : `<div class="sin-portada" style="background:${x.color || "var(--soft)"}">${iconos.nota}</div>`;

// El motivo con el nombre importante en negrita.
function motivo(r) {
  const m = texto(r.motivo);
  if (!r.motivoFuerte) return m;
  const f = texto(r.motivoFuerte);
  return m.replace(f, `<strong>${f}</strong>`);
}

function tarjeta(r, i, tipo) {
  const info = `${tipo === "segura" ? "Segura" : "Arriesgada"} · ${r.afinidad}% afinidad`;
  return `
    <article class="tarjeta-descubre panel" data-i="${i}">
      <span class="info" tabindex="0" aria-label="${info}">${iconos.info}<span class="globo" role="tooltip">${info}</span></span>
      <div class="descubre-cabeza" data-abrir>
        <div class="descubre-portada">${portada(r)}</div>
        <div class="descubre-textos">
          <div class="fila-titulo">${texto(r.titulo)}</div>
          <div class="apagado">${texto(r.artista)}${r.anio ? ` · ${r.anio}` : ""}</div>
          <span class="chip">${texto(r.etiqueta)}</span>
        </div>
      </div>
      <p class="descubre-motivo">${motivo(r)}</p>
      <div class="descubre-botones">
        <button class="boton" data-tocar>${iconos.reproducir}Reproducir</button>
        <button class="boton-redondo" data-guardar aria-pressed="false" title="Guardar en Pendientes">${iconos.pendiente}</button>
      </div>
    </article>`;
}

// ---------- Música nueva ----------
const ext = (u) => (u ? `<img src="${texto(u)}" alt="" loading="lazy" referrerpolicy="no-referrer">` : `<div class="sin-portada">${iconos.nota}</div>`);
const infoNueva = (d) => `${d.segura ? "Segura" : "Arriesgada"} · ${d.afinidad}% afinidad`;

// «Conseguir» (o el aviso de que ya está en la Colección).
const botonConseguir = (d) => d.tengo ? `<span class="chip">${d.tipo === "disco" ? "Ya lo tienes" : "Ya la tienes"}</span>`
  : `<button class="boton chico" data-conseguir aria-haspopup="menu">${iconos.descargar}Conseguir</button>`;

function tarjetaNueva(d, i) {
  return `
    <article class="tarjeta-nueva panel ${d.estado === "guardado" ? "guardada" : ""}" data-i="${i}">
      <span class="info" tabindex="0" aria-label="${infoNueva(d)}">${iconos.info}<span class="globo" role="tooltip">${infoNueva(d)}</span></span>
      <div class="nueva-portada">${ext(d.portada)}
        <button class="boton-redondo acento tocar-muestra" data-muestra ${d.muestra ? "" : "disabled"} title="${d.muestra ? "Escuchar muestra" : "Sin muestra"}">${iconos.reproducir}</button>
      </div>
      <div class="fila-titulo">${texto(d.titulo)}</div>
      <div class="apagado">${texto(d.artista)}${d.anio ? ` · ${d.anio}` : ""}</div>
      <p class="descubre-motivo">${motivoNuevo(d)}</p>
      <div class="descubre-botones">
        ${botonConseguir(d)}
        <button class="boton-redondo" data-youtube title="Abrir en YouTube Music">${iconos.externo}</button>
        ${d.tengo ? "" : `<button class="boton-redondo" data-guardar aria-pressed="${d.estado === "guardado"}" title="Guardar">${iconos.pendiente}</button>`}
        <button class="boton-redondo" data-descartar title="No me interesa">${iconos.quitar}</button>
      </div>
    </article>`;
}

function motivoNuevo(d) {
  const m = texto(d.motivo);
  return d.puente ? m.replace(texto(d.puente), `<strong>${texto(d.puente)}</strong>`) : m;
}

function tarjetaDiscoNuevo(d, i) {
  return `
    <article class="tarjeta-descubre tarjeta-nueva panel ${d.estado === "guardado" ? "guardada" : ""}" data-i="${i}">
      <span class="info" tabindex="0" aria-label="${infoNueva(d)}">${iconos.info}<span class="globo" role="tooltip">${infoNueva(d)}</span></span>
      <div class="descubre-cabeza">
        <div class="descubre-portada nueva-portada">${ext(d.portada)}
          <button class="boton-redondo acento tocar-muestra" data-muestra ${d.muestra ? "" : "disabled"} title="${d.muestra ? "Escuchar muestra" : "Sin muestra"}">${iconos.reproducir}</button>
        </div>
        <div class="descubre-textos">
          <div class="fila-titulo">${texto(d.titulo)}</div>
          <div class="apagado">${texto(d.artista)}${d.anio ? ` · ${d.anio}` : ""}</div>
          ${d.tengo ? "" : `<span class="chip">Disco nuevo para ti</span>`}
        </div>
      </div>
      <p class="descubre-motivo">${motivoNuevo(d)}</p>
      <div class="descubre-botones">
        ${botonConseguir(d)}
        <button class="boton-redondo" data-youtube title="Abrir en YouTube Music">${iconos.externo}</button>
        ${d.tengo ? "" : `<button class="boton-redondo" data-guardar aria-pressed="${d.estado === "guardado"}" title="Guardar">${iconos.pendiente}</button>`}
        <button class="boton-redondo" data-descartar title="No me interesa">${iconos.quitar}</button>
      </div>
    </article>`;
}

// La muestra de 30 s pasa por el motor (reproductor.tocarMuestra): suena en la salida
// elegida, también en el HomePod o el Chromecast, con la canción en pausa.
let muestraBoton = null;
function marcarBoton(boton) {
  if (muestraBoton) { muestraBoton.classList.remove("sonando"); muestraBoton.innerHTML = iconos.reproducir; }
  muestraBoton = boton;
  if (boton) { boton.classList.add("sonando"); boton.innerHTML = iconos.pausa; }
}
function pararMuestra() {
  if (muestraBoton) reproductor.pararMuestra();
  marcarBoton(null);
}
function tocarMuestra(url, boton) {
  if (muestraBoton === boton) return pararMuestra();
  marcarBoton(boton);
  reproductor.tocarMuestra(url).catch(() => marcarBoton(null));
}

const abrir = (url) => url && llamar("musica.Servicio.AbrirEnlace", url).catch(() => {});

export function activarDescubridor(raiz) {
  const $ = (id) => raiz.querySelector("#" + id);
  let datos = null;
  let ultimo = "";

  const cancionesDe = async (d) => paraReproducir(await llamar("musica.Servicio.Canciones", d.id).catch(() => []), d);
  async function tocarDisco(d) {
    const lista = await cancionesDe(d);
    if (!lista.length) return;
    if (reproductor.aleatorio) reproductor.alternarAleatorio();
    reproductor.reproducir(lista, 0);
  }

  // Discos de tu colección en Pendientes: el botón queda marcado mientras alguna de sus
  // canciones siga en la lista (salen solas al escucharlas) y, pulsado de nuevo, las saca.
  let pendientes = { lista: null, canciones: [] };
  async function cargarPendientes() {
    const lista = (await llamar("musica.Servicio.Listas").catch(() => [])).find((l) => l.tipo === "pendientes");
    if (!lista) return;
    pendientes = { lista, canciones: await llamar("musica.Servicio.CancionesDeLista", lista.id).catch(() => []) };
    pintarPendientes();
  }
  function pintarPendientes() {
    raiz.querySelectorAll(".tarjeta-descubre[data-disco]").forEach((t) => {
      const si = pendientes.canciones.some((c) => c.discoId === Number(t.dataset.disco));
      const b = t.querySelector("[data-guardar]");
      t.classList.toggle("guardada", si);
      b.setAttribute("aria-pressed", String(si));
      b.title = si ? "Quitar de Pendientes" : "Guardar en Pendientes";
    });
  }
  async function alternarPendiente(d) {
    const dentro = pendientes.canciones.filter((c) => c.discoId === d.id).map((c) => c.id);
    if (!dentro.length) return agregarAPendientes(() => cancionesDe(d), `«${d.titulo}»`);
    await llamar("musica.Servicio.QuitarDeLista", pendientes.lista.id, dentro);
    avisar(`«${d.titulo}» fuera de Pendientes`);
  }

  function activarTarjetas(caja, lista) {
    caja.querySelectorAll(".tarjeta-descubre").forEach((t) => {
      const d = lista[Number(t.dataset.i)];
      t.querySelector("[data-abrir]").onclick = () => ir(`#/musica/coleccion/${d.id}`);
      t.querySelector("[data-tocar]").onclick = (e) => { confirmar(e.currentTarget); tocarDisco(d); };
      t.dataset.disco = d.id;
      t.querySelector("[data-guardar]").onclick = (e) => { confirmar(e.currentTarget); alternarPendiente(d); };
      t.oncontextmenu = (e) => menuContextual(e, [
        { texto: "Reproducir disco", icono: iconos.reproducir, accion: () => tocarDisco(d) },
        { texto: "Reproducir a continuación", icono: iconos.aContinuacion, accion: async () => { reproductor.reproducirAContinuacion(await cancionesDe(d)); confirmar(t, `«${d.titulo}» sonará a continuación`); } },
        { texto: "Agregar al final de la cola", icono: iconos.alFinal, accion: async () => { reproductor.agregarAlFinal(await cancionesDe(d)); confirmar(t, `«${d.titulo}» agregado al final de la cola`); } },
        opcionKaraoke(() => cancionesDe(d), `«${d.titulo}»`, t),
        { texto: "Ver el disco", icono: iconos.coleccion, accion: () => ir(`#/musica/coleccion/${d.id}`) },
        ...opcionesDeListas(() => cancionesDe(d), `«${d.titulo}»`),
      ]);
    });
  }

  function pintarOlvidadas() {
    const l = datos?.olvidadas || [];
    const sonando = reproductor.actual?.id;
    $("desc-bloque-olvidadas").hidden = !l.length;
    $("desc-olvidadas").innerHTML = l.map((c, i) => `
      <div class="fila-top ${c.id === sonando ? "sonando" : ""}" data-i="${i}">
        <div class="mini-portada">${portada(c)}</div>
        <div class="fila-textos"><div class="fila-titulo">${texto(c.titulo)}</div><div class="apagado">${texto(c.artista)} · ${texto(c.disco)}</div></div>
        ${c.id === sonando ? `<span class="etiqueta-sonando">Sonando</span>` : ""}
        ${htmlCorazon(c)}
        <span class="apagado">${numero(c.veces)} veces · ${haceTiempo(c.ultimaVez)}</span>
        <span class="apagado mono">${reloj(c.duracionMs)}</span>
        <button class="boton-redondo" data-tocar title="Reproducir">${iconos.reproducir}</button>
      </div>`).join("");
    $("desc-olvidadas").querySelectorAll(".fila-top").forEach((f) => {
      const i = Number(f.dataset.i);
      f.onclick = () => reproductor.reproducir(l, i);
      f.oncontextmenu = (e) => menuContextual(e, [
        { texto: "Reproducir ahora", icono: iconos.reproducir, accion: () => reproductor.reproducir(l, i) },
        { texto: "Reproducir a continuación", icono: iconos.aContinuacion, accion: () => { reproductor.reproducirAContinuacion([l[i]]); confirmar(f, `«${l[i].titulo}» sonará a continuación`); } },
        { texto: "Agregar al final de la cola", icono: iconos.alFinal, accion: () => { reproductor.agregarAlFinal([l[i]]); confirmar(f, `«${l[i].titulo}» agregada al final de la cola`); } },
        opcionKaraoke([l[i]], `«${l[i].titulo}»`, f),
        { texto: "Ver el disco", icono: iconos.coleccion, accion: () => ir(`#/musica/coleccion/${l[i].discoId}`) },
        ...opcionesDeListas(() => [l[i]], `«${l[i].titulo}»`, l[i]),
      ]);
    });
  }

  let nueva = null, ultimaNueva = "";
  // Dónde conseguirla: primero lo que el artista regala, después dónde comprarla y al final
  // «Ya la tengo», que lleva sus datos a Agregar para elegir el archivo o pegar un enlace.
  function conseguir(d) {
    const e = d.enlaces || {};
    const sitio = (u) => { try { return new URL(u).hostname.replace(/^www\./, ""); } catch { return ""; } };
    return [
      e.gratis && { texto: "Descarga gratis", detalle: sitio(e.gratis), icono: iconos.descargar, accion: () => llamar("musica.Servicio.AbrirGratis", d.id).catch(() => avisar("No se pudo abrir ese enlace")) },
      e.bandcamp && { texto: e.bandcamp.includes("bandcamp.com/search") ? "Buscar en Bandcamp" : "Abrir en Bandcamp", icono: iconos.externo, accion: () => abrir(e.bandcamp) },
      e.apple && { texto: "Abrir en Apple Music", icono: iconos.externo, accion: () => abrir(e.apple) },
      "-",
      { texto: d.tipo === "disco" ? "Ya lo tengo" : "Ya la tengo", icono: iconos.mas, accion: () => ir(`#/musica/agregar/${d.id}`) },
    ].filter(Boolean);
  }
  function conectarConseguir(caja, d) {
    const b = caja.querySelector("[data-conseguir]");
    if (!b) return;
    b.onclick = (e) => {
      e.stopPropagation(); // que este mismo clic no cierre el menú
      const r = b.getBoundingClientRect();
      menuEn({ x: r.left, y: r.bottom + 6 }, conseguir(d));
    };
  }

  function enlacesMenu(d) {
    const e = d.enlaces || {};
    return [
      d.muestra && { texto: "Escuchar muestra", icono: iconos.reproducir, accion: () => tocarMuestra(d.muestra, raiz.querySelector(`[data-id="${d.id}"] [data-muestra]`)) },
      { texto: "Abrir en YouTube Music", icono: iconos.externo, accion: () => abrir(e.youtube) },
      "-",
      ...(d.tengo ? [] : [...conseguir(d), "-"]),
      { texto: d.estado === "guardado" ? "Quitar de guardados" : "Guardar", icono: iconos.pendiente, accion: () => marcar(d, d.estado === "guardado" ? "" : "guardado") },
      { texto: "No me interesa", icono: iconos.quitar, accion: () => marcar(d, "descartado") },
    ].filter(Boolean);
  }
  async function marcar(d, estado) {
    await llamar("musica.Servicio.MarcarDescubrimiento", d.id, estado).catch(() => {});
    if (estado === "guardado") avisar(`«${d.titulo}» guardado para conseguir`);
    if (estado === "descartado") avisar(`No se volverá a recomendar ${d.artista}`);
    cargarNueva();
  }
  function activarNuevas(caja, lista) {
    caja.querySelectorAll(".tarjeta-nueva").forEach((t) => {
      const d = lista[Number(t.dataset.i)];
      t.dataset.id = d.id;
      t.querySelector("[data-muestra]").onclick = (e) => { e.stopPropagation(); tocarMuestra(d.muestra, e.currentTarget); };
      conectarConseguir(t, d);
      t.querySelector("[data-youtube]").onclick = (e) => { confirmar(e.currentTarget); abrir(d.enlaces?.youtube); };
      const guardar = t.querySelector("[data-guardar]");
      if (guardar) guardar.onclick = (e) => { confirmar(e.currentTarget); marcar(d, d.estado === "guardado" ? "" : "guardado"); };
      t.querySelector("[data-descartar]").onclick = (e) => { confirmar(e.currentTarget); marcar(d, "descartado"); };
      t.oncontextmenu = (e) => menuContextual(e, enlacesMenu(d));
    });
  }
  function dibujarNueva(r) {
    nueva = r;
    const hoy = r.hoy || [], semana = r.semana || [], guardados = r.guardados || [];
    const estado = $("desc-estado");
    estado.hidden = !(r.buscando || r.problema || r.sinGustos);
    estado.innerHTML = r.buscando ? `<span class="md-girando"></span>Buscando música nueva para ti…`
      : r.problema ? texto(r.problema)
      : r.sinGustos ? "Escucha un poco más de tu colección y aquí aparecerá música nueva para ti." : "";
    $("desc-bloque-hoy").hidden = !hoy.length;
    $("desc-hoy").innerHTML = hoy.map(tarjetaNueva).join("");
    activarNuevas($("desc-hoy"), hoy);
    $("desc-bloque-semana").hidden = !semana.length;
    $("desc-semana").innerHTML = semana.map(tarjetaDiscoNuevo).join("");
    activarNuevas($("desc-semana"), semana);
    $("desc-bloque-guardados").hidden = !guardados.length;
    $("desc-guardados").innerHTML = guardados.map((d, i) => `
      <div class="fila-top" data-i="${i}">
        <div class="mini-portada">${ext(d.portada)}</div>
        <div class="fila-textos"><div class="fila-titulo">${texto(d.titulo)}</div><div class="apagado">${texto(d.artista)}${d.tipo === "disco" ? " · disco" : ""}</div></div>
        ${botonConseguir(d)}
        <button class="boton-redondo" data-youtube title="Abrir en YouTube Music">${iconos.externo}</button>
        <button class="boton-redondo" data-quitar title="Quitar de guardados">${iconos.quitar}</button>
      </div>`).join("");
    $("desc-guardados").querySelectorAll(".fila-top").forEach((f) => {
      const d = guardados[Number(f.dataset.i)];
      f.querySelector("[data-youtube]").onclick = (e) => { confirmar(e.currentTarget); abrir(d.enlaces?.youtube); };
      conectarConseguir(f, d);
      f.querySelector("[data-quitar]").onclick = (e) => { confirmar(e.currentTarget); marcar(d, ""); };
      f.oncontextmenu = (e) => menuContextual(e, enlacesMenu(d));
    });
  }
  const cargarNueva = () => llamar("musica.Servicio.MusicaNueva").then((r) => {
    const json = JSON.stringify(r);
    if (json === ultimaNueva || !raiz.isConnected) return;
    ultimaNueva = json;
    pararMuestra();
    dibujarNueva(r);
  }).catch(() => {});

  function dibujar(r) {
    datos = r;
    const generos = (r.generos || []).slice(0, 4).map((g) => texto(g.nombre));
    $("desc-gustos").textContent = generos.length ? `Según tu colección: ${generos.join(" · ")}` : "";
    const seguras = r.redescubre || [], arriesgar = r.arriesgar || [];
    $("desc-bloque-seguras").hidden = !seguras.length;
    $("desc-seguras").innerHTML = seguras.map((x, i) => tarjeta(x, i, "segura")).join("");
    activarTarjetas($("desc-seguras"), seguras);
    $("desc-bloque-arriesgar").hidden = !arriesgar.length;
    $("desc-arriesgar").innerHTML = arriesgar.map((x, i) => tarjeta(x, i, "arriesgada")).join("");
    activarTarjetas($("desc-arriesgar"), arriesgar);
    pintarPendientes();
    pintarOlvidadas();
    // «Agrega tu carpeta» solo si de verdad no hay música: que no haya nada que redescubrir, o que
    // las mezclas todavía no lleguen, no es lo mismo.
    $("desc-vacio").hidden = true;
    if (!seguras.length && !arriesgar.length) llamar("musica.Servicio.Resumen").then((x) => {
      if (datos === r && $("desc-vacio")) $("desc-vacio").hidden = x.canciones > 0;
    }).catch(() => {});
  }

  const cargar = () => llamar("musica.Servicio.Descubrir", vuelta()).then((r) => {
    const json = JSON.stringify(r);
    if (json === ultimo || !raiz.isConnected) return;
    ultimo = json;
    dibujar(r);
  }).catch(() => {});

  const mezclas = activarMezclas(raiz, vuelta);
  const cargarTodo = () => { cargar(); mezclas.cargar(); };
  $("desc-actualizar").onclick = (e) => { confirmar(e.currentTarget); otraVuelta(); cargarTodo(); };
  cargar();
  cargarNueva();
  cargarPendientes();
  reproductor.addEventListener("cambio", pintarOlvidadas);
  // La muestra terminó o volvió a sonar la canción: el botón vuelve a ▶.
  const alMuestra = (e) => { if (!e.detail.sonando) marcarBoton(null); };
  reproductor.addEventListener("muestra", alMuestra);
  const dejar = escuchar("musica:cambio", () => { cargarTodo(); cargarNueva(); }); // lo recién conseguido sale de guardados
  const dejarListas = escuchar("musica:listas", cargarPendientes);
  const dejarNueva = escuchar("musica:descubridor", cargarNueva);
  return () => {
    pararMuestra();
    mezclas.quitar();
    reproductor.removeEventListener("cambio", pintarOlvidadas);
    reproductor.removeEventListener("muestra", alMuestra);
    dejar?.(); dejarNueva?.(); dejarListas?.();
  };
}
