// Videojuegos › Catálogo: el estante con las cajas y, al lado, la ficha del juego elegido.
//
// Clic en una caja la elige; doble clic (o Intro sobre la ya elegida) la abre en RetroArch.
// Órdenes, filtros y consolas están en videojuegos/catalogo.js; los datos, en internal/juegos.
import { llamar, escuchar } from "../go.js";
import { texto, cuantos, numero, hace, peso, plano } from "../formato.js";
import { iconos } from "../iconos.js";
import { avisar, confirmar, menuContextual } from "../aviso.js";
import { ORDENES, FILTROS, CONSOLAS, elegir, valoresDe, textoFiltro, consolasDe, nombreConsola, formaDeCasilla, colorDeCaja, partirTitulo, tiempoJugado } from "../videojuegos/catalogo.js";
import { hoy, mostrarFecha } from "../videojuegos/fechas.js";
import { conPremio } from "../videojuegos/premio.js";
import { elegirCualEs } from "../videojuegos/elegir-juego.js";
import { verLogros } from "../videojuegos/logros-juego.js";

const RETROARCH = "https://www.retroarch.com/?page=platforms";

// Se recuerda mientras la app está abierta.
const memoria = { elegido: 0, busqueda: "", filtros: {} };
// Lo usa el aviso de la mascota: deja a la vista los juegos jugados con logros en inglés.
export const verPorTraducir = () => Object.assign(memoria, { busqueda: "", filtros: { porTraducir: true } });

export function paginaCatalogo() {
  return `
    <div class="juegos">
      <header class="cabecera-coleccion">
        <div><h2 class="titulo-pagina">Catálogo</h2><p class="apagado" id="resumen">&nbsp;</p></div>
      </header>
      <div class="herramientas" id="herramientas" hidden>
        <label class="buscador">${iconos.buscar}<input id="buscar-juego" type="search" placeholder="Buscar juego…" aria-label="Buscar juego"></label>
        <div class="desplegable">
          <button class="boton-herramienta" id="btn-filtros" aria-haspopup="menu" aria-expanded="false">${iconos.filtro}Filtros${iconos.abajo}</button>
          <div class="menu" id="menu-filtros" role="menu" hidden></div>
        </div>
        <div class="chips" id="chips"></div>
        <span class="espacio"></span>
        <div class="desplegable">
          <button class="boton-herramienta" id="btn-ordenar" aria-haspopup="menu" aria-expanded="false">${iconos.ordenar}<span class="apagado">Ordenar:</span><b id="orden-nombre"></b>${iconos.abajo}</button>
          <div class="menu derecha" id="menu-ordenar" role="menu" hidden></div>
        </div>
      </div>
      <div class="estante" id="estante" hidden>
        <div class="cajas" id="cajas"></div>
        <aside class="panel ficha-juego" id="ficha" aria-label="Juego elegido"></aside>
      </div>
      <div class="panel sin-juegos" id="sin-juegos" hidden>
        <button class="boton principal con-icono" id="agregar-juegos">${iconos.carpeta}Agregar carpeta de juegos</button>
      </div>
    </div>`;
}

const caja = (j, clase = "") => {
  const color = `--caja:${colorDeCaja(j.titulo)}`;
  if (j.portada) return `<span class="caja con-portada ${clase}" style="${color}"><img src="/juegos/portada/${j.portada}" alt="" loading="lazy" draggable="false"></span>`;
  const [grande, chico] = partirTitulo(j.titulo);
  return `<span class="caja ${clase}" style="${color}"><b>${texto(grande)}</b>${chico ? `<span>${texto(chico)}</span>` : ""}<i>${texto(nombreConsola(j.consola))}</i></span>`;
};

export function activarCatalogo(raiz) {
  const $ = (id) => raiz.querySelector("#" + id);
  let salio = false;      // ya se pasó a otra página: lo que llegue tarde de Go no se dibuja
  let juegos = [], vista = [];
  let emuladores = null;  // por consola; null = todavía no se sabe
  let jugando = 0;
  let avance = null;      // búsqueda de portadas en curso
  let orden = localStorage.getItem("juegos.orden") || "nombre";
  if (!ORDENES[orden]) orden = "nombre";
  const elegido = () => juegos.find((j) => j.id === memoria.elegido);

  // ---------- Datos ----------
  async function cargar() {
    const lista = await llamar("videojuegos.Servicio.Juegos").catch(() => null);
    if (salio || !lista) return;
    juegos = lista;
    pintar();
  }
  // Mirar las carpetas cuesta casi nada: se hace al entrar, y solo se redibuja si algo cambió.
  const alDia = () => llamar("videojuegos.Servicio.Leer").then((n) => { if (n && !salio) return cargar(); }).catch(() => {});
  async function mirarEmuladores() {
    const [e, j] = await Promise.all([
      llamar("videojuegos.Servicio.Emuladores").catch(() => null),
      llamar("videojuegos.Servicio.Jugando").catch(() => 0),
    ]);
    if (salio || (JSON.stringify(e) === JSON.stringify(emuladores) && j === jugando)) return;
    emuladores = e; jugando = j;
    pintarFicha();
  }

  // ---------- Filtros ----------
  function filtrar(tipo, valor) {
    const { [tipo]: antes, ...otros } = memoria.filtros;
    memoria.filtros = valor === undefined || antes === valor ? otros : { ...otros, [tipo]: valor };
    pintar();
  }
  // A la vista: las consolas (si hay más de una), Favoritos y Sin jugar, y lo elegido en el menú.
  function pintarChips() {
    const f = memoria.filtros;
    const chip = (tipo, valor, nombre) => {
      const si = f[tipo] === valor;
      return `<button class="chip ${si ? "encendido" : ""}" data-tipo="${tipo}" data-valor="${texto(valor)}" aria-pressed="${si}">${texto(nombre)}${si && !FILTROS[tipo].chips ? iconos.quitar : ""}</button>`;
    };
    const consolas = consolasDe(juegos);
    $("chips").innerHTML = [
      ...(consolas.length > 1 ? consolas.map((id) => chip("consola", id, nombreConsola(id))) : []),
      chip("favoritos", true, "Favoritos"), chip("sinJugar", true, "Sin jugar"),
      ...Object.entries(f).filter(([t]) => !FILTROS[t].chips).map(([t, v]) => chip(t, v, textoFiltro(t, v))),
    ].join("");
    $("chips").querySelectorAll("[data-tipo]").forEach((b) => {
      const { tipo, valor } = b.dataset;
      b.onclick = () => filtrar(tipo, FILTROS[tipo].valores && !FILTROS[tipo].chips ? undefined : tipo === "consola" ? valor : true);
    });
  }
  function pintarMenuFiltros() {
    const menu = $("menu-filtros");
    menu.innerHTML = Object.entries(FILTROS).filter(([, f]) => !f.chips).map(([t, f]) => {
      const si = memoria.filtros[t] !== undefined;
      const n = f.valores ? valoresDe(juegos, t, memoria.filtros).length : elegir(juegos, { filtros: { ...memoria.filtros, [t]: true } }).length;
      return `<button role="menuitem" data-filtro="${t}" ${si ? 'aria-checked="true"' : ""} ${n || si ? "" : "disabled"}><span>${f.nombre}</span><span class="apagado">${si && f.valores ? texto(textoFiltro(t, memoria.filtros[t])) : numero(n)}</span></button>`;
    }).join("");
    menu.querySelectorAll("[data-filtro]").forEach((b) => {
      b.onclick = (e) => {
        e.stopPropagation();
        const t = b.dataset.filtro;
        if (FILTROS[t].valores) return pintarValores(t);
        cerrarMenus(true);
        filtrar(t, true);
      };
    });
  }
  function pintarValores(tipo) {
    const menu = $("menu-filtros"), valores = valoresDe(juegos, tipo, memoria.filtros);
    menu.innerHTML = `
      <button class="menu-volver" data-volver>${iconos.volver}<span>${FILTROS[tipo].nombre}</span></button>
      ${valores.length > 12 ? `<input class="menu-buscar" type="search" placeholder="Buscar…" aria-label="Buscar ${FILTROS[tipo].nombre.toLowerCase()}">` : ""}
      <div class="menu-valores">${valores.map((v) => `<button role="menuitemradio" aria-checked="${memoria.filtros[tipo] === v.valor}" data-valor="${texto(v.texto)}"><span>${texto(v.texto)}</span><span class="apagado">${numero(v.cuantos)}</span></button>`).join("")}</div>`;
    menu.querySelector("[data-volver]").onclick = (e) => { e.stopPropagation(); pintarMenuFiltros(); menu.querySelector("button").focus(); };
    const campo = menu.querySelector(".menu-buscar");
    if (campo) campo.oninput = () => menu.querySelectorAll("[data-valor]").forEach((b) => { b.hidden = !plano(b.dataset.valor).includes(plano(campo.value.trim())); });
    (campo || menu.querySelector("[data-valor]"))?.focus();
    menu.querySelectorAll("[data-valor]").forEach((b, i) => { b.onclick = () => { cerrarMenus(true); filtrar(tipo, valores[i].valor); }; });
  }

  // ---------- Estante ----------
  function pintar() {
    const hay = juegos.length > 0;
    $("herramientas").hidden = $("estante").hidden = !hay;
    $("sin-juegos").hidden = hay;
    // Una consola que ya no está no puede dejar el estante vacío.
    if (memoria.filtros.consola && !consolasDe(juegos).includes(memoria.filtros.consola)) delete memoria.filtros.consola;
    pintarChips();
    $("orden-nombre").textContent = ORDENES[orden].nombre;
    pintarCajas();
  }

  function pintarResumen() {
    if (!juegos.length) { $("resumen").textContent = ""; return; }
    const ids = consolasDe(juegos);
    const parte = vista.length !== juegos.length ? `${numero(vista.length)} de ` : "";
    $("resumen").textContent = [
      parte + cuantos(juegos.length, "juego", "juegos"),
      ids.length > 1 ? cuantos(ids.length, "consola", "consolas") : nombreConsola(ids[0]),
      avance && !avance.fin ? `buscando portadas, ${numero(avance.hechos)} de ${numero(avance.total)}` : avance?.problema ? "sin conexión para buscar portadas" : "",
    ].filter(Boolean).join(" · ");
  }

  const htmlJuego = (j) => `
    <button class="juego ${j.disponible ? "" : "lejos"}" data-juego="${j.id}" title="${texto(j.titulo)}" aria-label="${texto(j.titulo)}">
      ${caja(j)}${j.favorito ? `<span class="juego-fav">${iconos.corazon}</span>` : ""}
    </button>`.trim();
  let pintados = []; // [id, html] de cada caja en pantalla: al llegar portadas cambian solo las suyas

  function pintarCajas() {
    vista = elegir(juegos, { orden, busqueda: memoria.busqueda, filtros: memoria.filtros });
    if (!vista.some((j) => j.id === memoria.elegido)) memoria.elegido = vista[0]?.id || 0;
    pintarResumen();
    const cajas = $("cajas");
    cajas.style.setProperty("--forma", formaDeCasilla(vista));
    cajas.classList.toggle("altas", formaDeCasilla(vista) < 1);
    const nuevos = vista.map((j) => [j.id, htmlJuego(j)]);
    if (nuevos.length && nuevos.length === pintados.length && nuevos.every(([id], i) => id === pintados[i][0])) {
      const conFoco = document.activeElement?.dataset?.juego;
      nuevos.forEach(([, html], i) => { if (html !== pintados[i][1]) cajas.children[i].outerHTML = html; });
      if (conFoco && !cajas.contains(document.activeElement)) cajas.querySelector(`[data-juego="${conFoco}"]`)?.focus({ preventScroll: true });
    } else {
      cajas.innerHTML = nuevos.map(([, html]) => html).join("") || `<p class="apagado vacio">Nada por aquí</p>`;
    }
    pintados = nuevos;
    marcarElegido();
    pintarFicha();
  }
  const marcarElegido = () => $("cajas").querySelectorAll("[data-juego]").forEach((b) => b.setAttribute("aria-pressed", String(Number(b.dataset.juego) === memoria.elegido)));

  function elegirJuego(id) {
    memoria.elegido = id;
    marcarElegido();
    pintarFicha();
  }
  const juegoDe = (e) => { const b = e.target.closest("[data-juego]"); return b && juegos.find((j) => j.id === Number(b.dataset.juego)); };
  $("cajas").onclick = (e) => {
    const j = juegoDe(e);
    if (!j) return;
    // detail es 0 cuando el «clic» viene de Intro: sobre la caja ya elegida, juega.
    if (e.detail === 0 && j.id === memoria.elegido) return jugar(j);
    elegirJuego(j.id);
  };
  $("cajas").ondblclick = (e) => { const j = juegoDe(e); if (j) jugar(j); };
  $("cajas").oncontextmenu = (e) => {
    const j = juegoDe(e);
    if (!j) return;
    elegirJuego(j.id);
    menuContextual(e, [
      { texto: "Jugar", icono: iconos.reproducir, accion: () => jugar(j) },
      { texto: j.favorito ? "Quitar de favoritos" : "Agregar a favoritos", icono: iconos.corazon, accion: () => alternarFavorito(j) },
      { texto: j.terminado ? "Todavía no lo termino" : "Lo terminé", icono: iconos.listo, accion: () => alternarTerminado(j) },
      { texto: "¿Qué juego es?", icono: iconos.editar, accion: () => corregir(j) },
    ]);
  };

  // ---------- Ficha ----------
  function pintarFicha() {
    const j = elegido();
    $("ficha").hidden = !j;
    if (!j) return;
    const e = emuladores?.[j.consola], falta = e?.falta;
    const boton = jugando === j.id ? `<button class="boton-pildora acento" disabled>${iconos.mando}Jugando</button>`
      : falta === "retroarch" ? `<a class="boton-pildora acento" href="${RETROARCH}" target="_blank" rel="noopener">${iconos.descargar}Conseguir RetroArch</a>`
      : `<button class="boton-pildora acento" id="jugar" ${falta || !j.disponible || jugando ? "disabled" : ""}>${iconos.reproducir}Jugar</button>`;
    const problema = !j.disponible ? "Carpeta sin conexión" : falta === "nucleo" ? `A RetroArch le falta el núcleo ${e.sugerido}` : "";
    const datos = [
      ["Género", j.genero],
      ["Estudio", j.estudio],
      ["Jugadores", j.jugadores > 1 ? `1 a ${j.jugadores}` : j.jugadores || ""],
      ["Región", j.region],
      ["Versión", j.version],
      ["Idioma", j.espanol ? "Español" : ""],
      ["Jugado", j.veces ? tiempoJugado(j.segundos) : "Nunca"],
      ["Veces", j.veces || ""],
      ["Última vez", j.ultimaVez ? hace(j.ultimaVez) : ""],
      ["Terminado", mostrarFecha(j.terminado)],
    ].filter(([, v]) => v);
    const tamano = j.tamano >= 1e9 ? `${(j.tamano / 1e9).toLocaleString("es-CL", { maximumFractionDigits: 1 })} GB` : peso(j.tamano);
    $("ficha").style.setProperty("--forma", CONSOLAS[j.consola]?.forma || 1);
    $("ficha").innerHTML = `
      ${caja(j, "grande")}
      <div><h3>${texto(j.titulo)}</h3><p class="apagado">${[nombreConsola(j.consola), j.anio].filter(Boolean).map(texto).join(" · ")}</p></div>
      <div class="ficha-botones">
        ${boton}
        <button class="boton-redondo corazon-juego ${j.favorito ? "lleno" : ""}" id="favorito" aria-pressed="${j.favorito}" title="${j.favorito ? "Quitar de favoritos" : "Agregar a favoritos"}">${iconos.corazon}</button>
      </div>
      <button class="boton-pildora terminado-juego ${j.terminado ? "lleno" : ""}" id="terminado" aria-pressed="${Boolean(j.terminado)}">${iconos.listo}${j.terminado ? "Terminado" : "Lo terminé"}</button>
      ${j.logros ? `<button class="logros-juego" id="logros" ${j.otraVersion ? `title="RetroAchievements no reconoce este archivo"` : ""}>${iconos.trofeo}<span>${j.otraVersion ? "Logros solo con otra versión" : `${numero(j.ganados)} de ${cuantos(j.logros, "logro", "logros")}`}</span>
        <i style="--parte:${Math.min(100, (j.ganados / j.logros) * 100)}%"></i></button>` : ""}
      ${falta === "retroarch" ? `<button class="boton" id="elegir-retroarch">Ya lo tengo</button>` : ""}
      ${problema ? `<p class="ficha-problema">${texto(problema)}</p>` : ""}
      <dl>${datos.map(([k, v]) => `<dt>${k}</dt><dd>${texto(v)}</dd>`).join("")}</dl>
      <div class="ficha-pie">
        <p class="mono apagado ficha-archivo">${texto(j.archivo)} · ${tamano}</p>
        <button class="boton-redondo chico" id="corregir" title="¿Qué juego es?">${iconos.editar}</button>
      </div>`;
    if ($("jugar")) $("jugar").onclick = () => jugar(j);
    $("favorito").onclick = () => alternarFavorito(j);
    $("terminado").onclick = () => alternarTerminado(j);
    $("corregir").onclick = () => corregir(j);
    if ($("logros")) $("logros").onclick = () => verLogros(j).then(() => { if (!salio) cargar(); });
    if ($("elegir-retroarch")) $("elegir-retroarch").onclick = async () => { await llamar("videojuegos.Servicio.ElegirRetroArch").catch(() => {}); mirarEmuladores(); };
  }

  async function jugar(j) {
    try {
      await llamar("videojuegos.Servicio.Jugar", j.id);
      avisar(`Abriendo «${j.titulo}»`);
    } catch (e) { avisar(e?.message || String(e)); }
    if (!salio) mirarEmuladores();
  }

  async function alternarFavorito(j) {
    j.favorito = !j.favorito;
    try { await llamar("videojuegos.Servicio.PonerFavorito", j.id, j.favorito); }
    catch { j.favorito = !j.favorito; avisar("No se pudo guardar"); }
    if (salio) return;
    pintarCajas();
    confirmar($("favorito"), j.favorito ? `«${j.titulo}» en favoritos` : `«${j.titulo}» fuera de favoritos`);
  }

  async function alternarTerminado(j) {
    const fecha = j.terminado ? "" : hoy(), poner = () => llamar("videojuegos.Servicio.PonerTerminado", j.id, fecha);
    try { await (fecha ? conPremio(j.consola, poner) : poner()); j.terminado = fecha; }
    catch { avisar("No se pudo guardar"); }
    if (salio) return;
    pintarCajas();
    confirmar($("terminado"));
  }

  async function corregir(j) {
    const oficial = await elegirCualEs(j);
    if (oficial === null) return;
    try { await llamar("videojuegos.Servicio.EsEsteJuego", j.id, oficial); }
    catch (e) { avisar(e?.message || String(e)); }
    if (!salio) cargar();
  }

  // ---------- Buscar y ordenar ----------
  $("buscar-juego").value = memoria.busqueda;
  $("buscar-juego").oninput = (e) => {
    if (plano(memoria.busqueda) === plano(memoria.busqueda = e.target.value)) return;
    pintarCajas();
  };
  function pintarMenuOrdenar() {
    $("menu-ordenar").innerHTML = `<div class="menu-titulo">Ordenar por</div>${Object.entries(ORDENES).map(([id, o]) => `
      <button role="menuitemradio" aria-checked="${id === orden}" data-orden="${id}"><span>${o.nombre}</span><span class="marca">${id === orden ? "✓" : ""}</span></button>`).join("")}`;
    $("menu-ordenar").querySelectorAll("[data-orden]").forEach((b) => {
      b.onclick = () => { orden = b.dataset.orden; localStorage.setItem("juegos.orden", orden); cerrarMenus(true); pintar(); };
    });
  }
  const MENUS = [["btn-filtros", "menu-filtros", pintarMenuFiltros], ["btn-ordenar", "menu-ordenar", pintarMenuOrdenar]];
  // conFoco: el foco vuelve al botón que abrió el menú.
  function cerrarMenus(conFoco = false) {
    for (const [boton, menu] of MENUS) {
      if (conFoco && !$(menu).hidden) $(boton).focus();
      $(menu).hidden = true;
      $(boton).setAttribute("aria-expanded", "false");
    }
  }
  for (const [boton, menu, dibujar] of MENUS) {
    $(boton).onclick = (e) => {
      e.stopPropagation();
      const abrir = $(menu).hidden;
      cerrarMenus();
      if (!abrir) return;
      dibujar();
      $(menu).hidden = false;
      $(boton).setAttribute("aria-expanded", "true");
    };
  }
  const fuera = (e) => { if (!e.target.closest(".menu")) cerrarMenus(); };
  const tecla = (e) => { if (e.key === "Escape") cerrarMenus(true); };
  document.addEventListener("click", fuera);
  document.addEventListener("keydown", tecla);

  $("agregar-juegos").onclick = async (e) => {
    const b = e.currentTarget;
    b.disabled = true;
    try { if (await llamar("videojuegos.Servicio.AgregarCarpeta")) await cargar(); }
    catch (err) { avisar(err?.message || String(err)); }
    b.disabled = false;
  };

  // Al cerrar el juego se ve lo jugado; al volver a la ventana, si ya se instaló RetroArch.
  const dejar = [
    escuchar("videojuegos:fin", (p) => { if (p.problema) avisar(p.problema); mirarEmuladores(); cargar(); }),
    escuchar("videojuegos:logros", cargar),
    escuchar("videojuegos:avance", (a) => { avance = a; cargar(); }),
  ];
  window.addEventListener("focus", mirarEmuladores);
  cargar().then(alDia);
  mirarEmuladores();
  return () => {
    salio = true;
    dejar.forEach((f) => f());
    window.removeEventListener("focus", mirarEmuladores);
    document.removeEventListener("click", fuera);
    document.removeEventListener("keydown", tecla);
  };
}
