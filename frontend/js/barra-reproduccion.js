// barra-reproduccion.js: la barra de abajo (qué suena, controles, avance y volumen)
// y el panel de la cola, que se abre con el botón ↑. El panel tiene tres pestañas:
// Cola (lo que viene), Historial (lo último que se escuchó, desde la base de datos)
// y Letra (v0.7, letra-panel.js; también se abre con el botón de letra de la barra).
//
// Solo muestra y manda órdenes: todo lo que suena lo decide motor-audio/reproductor.js.
import { opcionKaraoke } from "./coleccion/preparar-karaoke.js";
import { tonoDe } from "./tono.js";
import { reproductor, urlPortada } from "./motor-audio/reproductor.js";
import { iconos } from "./iconos.js";
import { texto } from "./formato.js";
import { llamar, escuchar } from "./go.js";
import { pintarLetra, moverLetra } from "./letra-panel.js";
import { abrirKaraoke } from "./karaoke.js";
import { ir, rutaArtista } from "./rutas.js";
import { confirmar, menuContextual } from "./aviso.js";
import { opcionesDeListas, crearListaCon } from "./coleccion/agregar-a-lista.js";
import { encima } from "./teclado/foco.js";
import { htmlCorazon } from "./favoritos.js";
import { abrirEnCancionero } from "./ensayo/abrir-cancionero.js";
import { htmlEstrellas, conectarEstrellas, alCalificar, actualizarCalificacion } from "./estrellas.js";

const reloj = (s) => {
  s = Math.max(0, Math.floor(s || 0));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
};

const portadaHTML = (c, clase) => {
  const url = urlPortada(c);
  return url
    ? `<img class="${clase}" src="${url}" alt="">`
    : `<div class="${clase} sin-portada">${iconos.nota}</div>`;
};

export function montarBarraReproduccion() {
  const barra = document.getElementById("barra-reproduccion");
  barra.innerHTML = `
    <div class="br-cancion" id="br-cancion"></div>
    <div class="br-centro">
      <div class="br-controles">
        <button class="br-boton" id="br-aleatorio" title="Aleatorio">${iconos.aleatorio}</button>
        <button class="br-boton" id="br-anterior" title="Anterior">${iconos.anterior}</button>
        <button class="br-boton" id="br-atras5" title="Retroceder 5 segundos">${iconos.atras5}</button>
        <button class="br-boton br-play" id="br-play" title="Reproducir">${iconos.reproducir}</button>
        <button class="br-boton" id="br-adelante5" title="Adelantar 5 segundos">${iconos.adelante5}</button>
        <button class="br-boton" id="br-siguiente" title="Siguiente">${iconos.siguiente}</button>
        <button class="br-boton" id="br-repetir" title="Repetir">${iconos.repetir}</button>
      </div>
      <div class="br-progreso">
        <span id="br-tiempo">0:00</span>
        <input type="range" class="deslizador" id="br-avance" min="0" max="1000" value="0" aria-label="Avance">
        <span id="br-total">0:00</span>
      </div>
    </div>
    <div class="br-derecha">
      <button class="br-boton" id="br-silencio" title="Volumen">${iconos.volumen}</button>
      <input type="range" class="deslizador br-volumen" id="br-volumen" min="0" max="100" aria-label="Volumen">
      <button class="br-boton" id="br-letra" title="Letra" aria-pressed="false">${iconos.letra}</button>
      <button class="br-boton" id="br-acordes" title="Acordes">${iconos.pua}</button>
      <button class="br-boton" id="br-karaoke" title="Karaoke">${iconos.microfono}</button>
      <button class="br-boton" id="br-sonido" title="Sonido">${iconos.sonido}</button>
      <button class="br-boton" id="br-cola" title="Cola" aria-expanded="false">${iconos.subir}</button>
    </div>`;

  const $ = (id) => barra.querySelector("#" + id);
  const avance = $("br-avance");
  const volumen = $("br-volumen");
  const panel = document.getElementById("panel-cola");
  let arrastrando = false;
  let volumenAntes = 0.8;

  const pintarRelleno = (input) => input.style.setProperty("--relleno", `${(input.value / input.max) * 100}%`);

  // ----- Órdenes -----
  $("br-play").onclick = () => reproductor.alternar();
  $("br-anterior").onclick = () => reproductor.anterior();
  $("br-atras5").onclick = () => reproductor.adelantar(-5);
  $("br-adelante5").onclick = () => reproductor.adelantar(5);
  $("br-siguiente").onclick = () => reproductor.siguiente();
  $("br-aleatorio").onclick = () => reproductor.alternarAleatorio();
  $("br-repetir").onclick = () => reproductor.cambiarRepetir();
  avance.oninput = () => {
    arrastrando = true;
    pintarRelleno(avance);
    $("br-tiempo").textContent = reloj((avance.value / 1000) * reproductor.motor.total);
  };
  avance.onchange = () => {
    reproductor.buscar((avance.value / 1000) * reproductor.motor.total);
    arrastrando = false;
  };
  volumen.oninput = () => {
    reproductor.ponerVolumen(volumen.value / 100);
    pintarVolumen();
  };
  $("br-silencio").onclick = () => {
    if (reproductor.volumen > 0) {
      volumenAntes = reproductor.volumen;
      reproductor.ponerVolumen(0);
    } else reproductor.ponerVolumen(volumenAntes || 0.8);
    pintarVolumen();
  };
  // Sonido: abre la página (y si ya está abierta, vuelve atrás).
  $("br-sonido").onclick = () => (location.hash === "#/musica/sonido" ? history.back() : (location.hash = "#/musica/sonido"));
  const marcarSonido = () => $("br-sonido").classList.toggle("encendido", location.hash === "#/musica/sonido");
  window.addEventListener("hashchange", marcarSonido);
  marcarSonido();
  $("br-cola").onclick = () => {
    const abrir = panel.hidden;
    panel.hidden = !abrir;
    $("br-cola").setAttribute("aria-expanded", String(abrir));
    $("br-cola").innerHTML = abrir ? iconos.bajar : iconos.subir;
    if (abrir) pintarCola();
    marcarLetra();
  };
  // Letra: abre el panel en la pestaña Letra (y si ya está ahí, lo cierra).
  $("br-letra").onclick = () => {
    if (!panel.hidden && vistaPanel === "letra") return $("br-cola").click();
    vistaPanel = "letra";
    if (panel.hidden) $("br-cola").click();
    else pintarCola();
    marcarLetra();
  };
  // Acordes: la canción que suena, en el Cancionero (o el Cancionero, si no suena nada).
  $("br-acordes").onclick = () => (reproductor.actual ? abrirEnCancionero(reproductor.actual) : ir("#/musica/ensayo/cancionero"));
  $("br-karaoke").onclick = (e) => {
    confirmar(e.currentTarget);
    if (!panel.hidden) $("br-cola").click();
    abrirKaraoke();
  };
  const marcarLetra = () => {
    const on = !panel.hidden && vistaPanel === "letra";
    $("br-letra").classList.toggle("encendido", on);
    $("br-letra").setAttribute("aria-pressed", String(on));
  };

  // ----- Lo que se ve -----
  function pintarVolumen() {
    volumen.value = Math.round(reproductor.volumen * 100);
    pintarRelleno(volumen);
    $("br-silencio").innerHTML = reproductor.volumen > 0 ? iconos.volumen : iconos.silencio;
  }

  let pedidoTono = 0;
  function pintarCancion() {
    const c = reproductor.actual;
    barra.classList.toggle("vacia", !c);
    // Tono vivo de la portada (tono.js): tiñe la barra y, si se eligió, toda la app.
    const yo = ++pedidoTono;
    tonoDe(c).then((tono) => {
      if (yo !== pedidoTono) return; // ya cambió la canción
      if (tono) document.documentElement.style.setProperty("--tono", tono);
      else document.documentElement.style.removeProperty("--tono");
    });
    $("br-cancion").innerHTML = c
      ? `<button class="br-ver" id="br-ver-cancion" title="Ver la canción en su disco">${portadaHTML(c, "br-portada")}</button>
         <div class="br-textos"><div class="br-titulo">${texto(c.titulo)}${reproductor.tieneFlac
           ? ` <button class="marca-flac boton-flac ${reproductor.suenaFlac ? "encendido" : ""}" id="br-flac" aria-pressed="${reproductor.suenaFlac}" title="${reproductor.suenaFlac ? "Sonando en FLAC" : "Sonando en MP3 · pulsa para FLAC"}">FLAC</button>`
           : reproductor.suenaFlac ? ` <span class="marca-flac">FLAC</span>` : ""}</div>
         <div class="br-artista">${c.artista ? `<button class="enlace" id="br-ver-artista" title="Ver ${texto(c.artista)}">${texto(c.artista)}</button>` : ""}${
           c.disco ? `${c.artista ? " · " : ""}<button class="enlace" id="br-ver-disco" title="Ver ${texto(c.disco)}">${texto(c.disco)}</button>` : ""}</div>
         ${htmlEstrellas(c, "br-estrellas")}</div>
         ${htmlCorazon(c, "br-boton")}`
      : `<div class="br-portada sin-portada">${iconos.nota}</div><div class="br-textos"><div class="br-artista">Nada sonando</div></div>`;
    const botonFlac = $("br-cancion").querySelector("#br-flac");
    if (botonFlac) botonFlac.onclick = (e) => { e.stopPropagation(); reproductor.alternarFlac(); };
    conectarEstrellas($("br-cancion"));
    // Artista y disco llevan a la Colección: el disco abierto, o la lista filtrada por el artista.
    const verArtista = $("br-cancion").querySelector("#br-ver-artista");
    if (verArtista) verArtista.onclick = () => ir(rutaArtista(c.artista));
    // La carátula lleva a la canción, dentro de su disco.
    const verCancion = $("br-cancion").querySelector("#br-ver-cancion");
    if (verCancion) verCancion.onclick = () => ir(`#/musica/coleccion/${c.discoId}/${c.id}`);
    const verDisco = $("br-cancion").querySelector("#br-ver-disco");
    if (verDisco) verDisco.onclick = () => ir(`#/musica/coleccion/${c.discoId}`);
    $("br-aleatorio").classList.toggle("encendido", reproductor.aleatorio);
    $("br-repetir").classList.toggle("encendido", reproductor.repetir !== "no");
    $("br-repetir").innerHTML = reproductor.repetir === "una" ? iconos.repetirUna : iconos.repetir;
    $("br-repetir").title = { no: "Repetir", todas: "Repetir todas", una: "Repetir una" }[reproductor.repetir];
    if (!panel.hidden) pintarCola();
  }

  function pintarCola() {
    const lista = reproductor.cola.lista();
    const pos = reproductor.cola.pos;
    const fila = (c, i) => `
      <li class="${i === pos ? "sonando" : ""}" data-pos="${i}">
        ${portadaHTML(c, "cola-portada")}
        <div class="cola-textos"><div>${texto(c.titulo)}</div><div class="apagado">${texto(c.artista)}</div></div>
        ${htmlCorazon(c)}
        <span class="apagado mono">${reloj(c.duracionMs / 1000)}</span>
        ${i === pos ? "" : `<button class="br-boton chico" data-quitar="${i}" title="Quitar">${iconos.quitar}</button>`}
      </li>`;
    if (vistaPanel === "historial") return pintarHistorial();
    if (vistaPanel === "letra") {
      return pintarLetra(panel, reproductor.actual, pestanasPanel(), { buscar: (t) => reproductor.buscar(t) })
        .then(() => { activarPestanasPanel(); moverLetra(panel, reproductor.motor.actual || 0); });
    }
    panel.innerHTML = pestanasPanel() + (lista.length
      ? `<div class="cola-acciones"><button class="boton con-icono" id="cola-guardar">${iconos.lista}Guardar como lista</button></div>
         <h3>Sonando</h3><ul class="lista-cola">${fila(lista[pos], pos)}</ul>
         <h3>A continuación</h3>
         <ul class="lista-cola">${lista.map((c, i) => (i > pos ? fila(c, i) : "")).join("") || `<li class="apagado">—</li>`}</ul>
         ${pos > 0 ? `<h3>Ya sonaron</h3><ul class="lista-cola pasadas">${lista.map((c, i) => (i < pos ? fila(c, i) : "")).join("")}</ul>` : ""}`
      : `<p class="apagado vacio">La cola está vacía.</p>`);
    activarPestanasPanel();
    const guardar = panel.querySelector("#cola-guardar");
    if (guardar) guardar.onclick = () => crearListaCon(lista, `Cola del ${new Date().toLocaleDateString("es-CL", { day: "numeric", month: "long" })}`);
    panel.querySelectorAll("li[data-pos]").forEach((li) => {
      const i = Number(li.dataset.pos);
      li.onclick = (e) => {
        const quitar = e.target.closest("[data-quitar]");
        if (quitar) reproductor.quitar(Number(quitar.dataset.quitar));
        else reproductor.irA(i);
      };
      li.oncontextmenu = (e) => menuContextual(e, [
        { texto: "Reproducir ahora", icono: iconos.reproducir, accion: () => reproductor.irA(i) },
        ...(i === pos ? [] : [{ texto: "Quitar de la cola", icono: iconos.quitar, accion: () => reproductor.quitar(i) }]),
        ...(lista[i].discoId ? [{ texto: "Ver el disco", icono: iconos.coleccion, accion: () => ir(`#/musica/coleccion/${lista[i].discoId}`) }] : []),
        ...opcionesDeListas(() => [lista[i]], `«${lista[i].titulo}»`, lista[i]),
      ]);
    });
  }

  // ----- Pestañas del panel: Cola | Historial -----
  let vistaPanel = "cola";
  const pestanasPanel = () => `
    <nav class="pestanas panel-pestanas" role="tablist">
      <button role="tab" data-vista="cola" aria-selected="${vistaPanel === "cola"}">Cola</button>
      <button role="tab" data-vista="historial" aria-selected="${vistaPanel === "historial"}">Historial</button>
      <button role="tab" data-vista="letra" aria-selected="${vistaPanel === "letra"}">Letra</button>
    </nav>`;
  function activarPestanasPanel() {
    panel.querySelectorAll("[data-vista]").forEach((b) => {
      b.onclick = () => { vistaPanel = b.dataset.vista; pintarCola(); marcarLetra(); };
    });
  }

  // Historial: las últimas canciones escuchadas (más de la mitad), agrupadas por día.
  let pedidoHistorial = 0;
  async function pintarHistorial() {
    const yo = ++pedidoHistorial;
    if (!panel.querySelector(".lista-historial")) panel.innerHTML = pestanasPanel() + `<p class="apagado vacio">Cargando…</p>`;
    activarPestanasPanel();
    const lista = await llamar("musica.Servicio.Historial").catch(() => []);
    if (yo !== pedidoHistorial || vistaPanel !== "historial" || panel.hidden) return;
    let dia = "";
    const filas = lista.map((c, i) => {
      const fecha = new Date(c.fecha * 1000);
      const etiqueta = nombreDia(fecha);
      const titulo = etiqueta !== dia ? `<li class="dia">${(dia = etiqueta)}</li>` : "";
      return `${titulo}<li data-i="${i}" class="${c.id === reproductor.actual?.id ? "sonando" : ""}">
        ${portadaHTML(c, "cola-portada")}
        <div class="cola-textos"><div>${texto(c.titulo)}</div><div class="apagado">${texto(c.artista)} · ${texto(c.disco)}</div></div>
        ${htmlCorazon(c)}
        <span class="apagado mono">${fecha.toLocaleTimeString("es-CL", { hour: "2-digit", minute: "2-digit", hourCycle: "h23" })}</span>
      </li>`;
    }).join("");
    panel.innerHTML = pestanasPanel() + (lista.length
      ? `<ul class="lista-cola lista-historial">${filas}</ul>`
      : `<p class="apagado vacio">Todavía no hay canciones escuchadas.</p>`);
    activarPestanasPanel();
    panel.querySelectorAll(".lista-historial li[data-i]").forEach((li) => {
      const c = lista[Number(li.dataset.i)];
      li.onclick = () => reproductor.reproducir([c], 0);
      li.oncontextmenu = (e) => menuContextual(e, [
        { texto: "Reproducir ahora", icono: iconos.reproducir, accion: () => reproductor.reproducir([c], 0) },
        { texto: "Reproducir a continuación", icono: iconos.aContinuacion, accion: () => { reproductor.reproducirAContinuacion([c]); confirmar(li, `«${c.titulo}» sonará a continuación`); } },
        { texto: "Agregar al final de la cola", icono: iconos.alFinal, accion: () => { reproductor.agregarAlFinal([c]); confirmar(li, `«${c.titulo}» agregada al final de la cola`); } },
        opcionKaraoke([c], `«${c.titulo}»`, li),
        { texto: "Ver el disco", icono: iconos.coleccion, accion: () => ir(`#/musica/coleccion/${c.discoId}`) },
        ...opcionesDeListas(() => [c], `«${c.titulo}»`, c),
      ]);
    });
  }

  reproductor.addEventListener("cambio", pintarCancion);
  alCalificar((id, n) => {
    actualizarCalificacion(reproductor.cola.lista(), id, n);
    if (reproductor.actual?.id === id) pintarCancion();
  });
  reproductor.addEventListener("estado", (e) => {
    $("br-play").innerHTML = e.detail.sonando ? iconos.pausa : iconos.reproducir;
    $("br-play").title = e.detail.sonando ? "Pausa" : "Reproducir";
  });
  reproductor.addEventListener("tiempo", ({ detail: { actual, total } }) => {
    $("br-total").textContent = reloj(total);
    if (arrastrando) return;
    $("br-tiempo").textContent = reloj(actual);
    if (!panel.hidden && vistaPanel === "letra") moverLetra(panel, actual);
    avance.value = total ? Math.round((actual / total) * 1000) : 0;
    pintarRelleno(avance);
  });

  // Botones de la barra de tareas de Windows (internal/barratareas): al pasar el mouse por el ícono.
  const contarABarra = () => llamar("app.Servicio.EstadoBarra", reproductor.sonando, Boolean(reproductor.actual)).catch(() => {});
  reproductor.addEventListener("cambio", contarABarra);
  reproductor.addEventListener("estado", contarABarra);
  escuchar("app:barra", (accion) => reproductor[accion]?.()); // anterior, alternar o siguiente

  // La cola se cierra al hacer clic fuera de ella.
  document.addEventListener("click", (e) => {
    if (!e.target.isConnected) return; // clic dentro de la cola que la redibujó (p. ej. quitar)
    if (!panel.hidden && !e.target.closest("#panel-cola, #br-cola, #br-letra, .menu-contextual, dialog")) $("br-cola").click();
  });

  // Esc cierra el panel de la cola (si no hay un menú o una ventanita encima, que se cierran
  // antes). Los demás atajos están en teclado/atajos.js. En fase de captura: así se mira si
  // hay un menú antes de que se cierre con esta misma tecla.
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && !panel.hidden && !encima()) $("br-cola").click();
  }, true);

  // La búsqueda automática encontró la letra de lo que suena: se muestra al tiro.
  escuchar("musica:letras", (e) => {
    if (e.cancion && e.cancion === reproductor.actual?.id && !panel.hidden && vistaPanel === "letra") {
      pintarLetra(panel, reproductor.actual, pestanasPanel(), { forzar: true, buscar: (t) => reproductor.buscar(t) })
        .then(activarPestanasPanel);
    }
  });

  pintarCancion();
  pintarVolumen();
  pintarRelleno(avance);
}

// «Hoy», «Ayer» o la fecha («lunes 14 de diciembre»).
function nombreDia(fecha) {
  const inicio = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const dias = Math.round((inicio(new Date()) - inicio(fecha)) / 86400000);
  if (dias === 0) return "Hoy";
  if (dias === 1) return "Ayer";
  return fecha.toLocaleDateString("es-CL", { weekday: "long", day: "numeric", month: "long" });
}
