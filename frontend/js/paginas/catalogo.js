// Videojuegos › Catálogo: el estante con las cajas y, al lado, la ficha del juego elegido.
//
// Clic en una caja la elige; doble clic (o Intro sobre la ya elegida) la abre en RetroArch.
// Órdenes, filtros y colores están en videojuegos/catalogo.js; los datos, en internal/juegos.
import { llamar, escuchar } from "../go.js";
import { texto, cuantos, hace, peso, plano } from "../formato.js";
import { iconos } from "../iconos.js";
import { avisar, confirmar, menuContextual } from "../aviso.js";
import { CONSOLAS, ORDENES, FILTROS, elegir, colorDeCaja, partirTitulo, tiempoJugado } from "../videojuegos/catalogo.js";

const RETROARCH = "https://www.retroarch.com/?page=platforms";

// Se recuerda mientras la app está abierta.
const memoria = { elegido: 0, busqueda: "", filtros: [] };

export function paginaCatalogo() {
  return `
    <div class="juegos">
      <header class="cabecera-coleccion">
        <div><h2 class="titulo-pagina">Catálogo</h2><p class="apagado" id="resumen">&nbsp;</p></div>
      </header>
      <div class="herramientas" id="herramientas" hidden>
        <label class="buscador">${iconos.buscar}<input id="buscar-juego" type="search" placeholder="Buscar juego…" aria-label="Buscar juego"></label>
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
  const [grande, chico] = partirTitulo(j.titulo);
  return `<span class="caja ${clase}" style="--caja:${colorDeCaja(j.titulo)}"><b>${texto(grande)}</b>${chico ? `<span>${texto(chico)}</span>` : ""}<i>${texto(CONSOLAS[j.consola] || "")}</i></span>`;
};

export function activarCatalogo(raiz) {
  const $ = (id) => raiz.querySelector("#" + id);
  let salio = false;      // ya se pasó a otra página: lo que llegue tarde de Go no se dibuja
  let juegos = [], vista = [];
  let emulador = null;    // null = todavía no se sabe
  let jugando = 0;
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
  async function mirarEmulador() {
    const [e, j] = await Promise.all([
      llamar("videojuegos.Servicio.Emulador").catch(() => null),
      llamar("videojuegos.Servicio.Jugando").catch(() => 0),
    ]);
    if (salio || (JSON.stringify(e) === JSON.stringify(emulador) && j === jugando)) return;
    emulador = e; jugando = j;
    pintarFicha();
  }

  // ---------- Estante ----------
  function pintar() {
    const hay = juegos.length > 0;
    $("herramientas").hidden = $("estante").hidden = !hay;
    $("sin-juegos").hidden = hay;
    $("chips").innerHTML = Object.entries(FILTROS).map(([id, f]) => {
      const si = memoria.filtros.includes(id);
      return `<button class="chip ${si ? "encendido" : ""}" data-filtro="${id}" aria-pressed="${si}">${f.nombre}</button>`;
    }).join("");
    $("chips").querySelectorAll("[data-filtro]").forEach((b) => {
      b.onclick = () => {
        const id = b.dataset.filtro;
        memoria.filtros = memoria.filtros.includes(id) ? memoria.filtros.filter((f) => f !== id) : [...memoria.filtros, id];
        pintar();
      };
    });
    $("orden-nombre").textContent = ORDENES[orden].nombre;
    pintarCajas();
  }

  function pintarCajas() {
    vista = elegir(juegos, { orden, busqueda: memoria.busqueda, filtros: memoria.filtros });
    if (!vista.some((j) => j.id === memoria.elegido)) memoria.elegido = vista[0]?.id || 0;
    const parte = vista.length !== juegos.length ? `${vista.length} de ` : "";
    $("resumen").textContent = juegos.length ? `${parte}${cuantos(juegos.length, "juego", "juegos")} · ${[...new Set(juegos.map((j) => CONSOLAS[j.consola]))].join(", ")}` : "";
    $("cajas").innerHTML = vista.map((j) => `
      <button class="juego ${j.disponible ? "" : "lejos"}" data-juego="${j.id}" aria-pressed="${j.id === memoria.elegido}" title="${texto(j.titulo)}">
        ${caja(j)}${j.favorito ? `<span class="juego-fav">${iconos.corazon}</span>` : ""}
      </button>`).join("") || `<p class="apagado vacio">Nada por aquí</p>`;
    pintarFicha();
  }

  function elegirJuego(id) {
    memoria.elegido = id;
    $("cajas").querySelectorAll("[data-juego]").forEach((b) => b.setAttribute("aria-pressed", String(Number(b.dataset.juego) === id)));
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
    ]);
  };

  // ---------- Ficha ----------
  function pintarFicha() {
    const j = elegido();
    $("ficha").hidden = !j;
    if (!j) return;
    const falta = emulador?.falta;
    const boton = jugando === j.id ? `<button class="boton-pildora acento" disabled>${iconos.mando}Jugando</button>`
      : falta === "retroarch" ? `<a class="boton-pildora acento" href="${RETROARCH}" target="_blank" rel="noopener">${iconos.descargar}Conseguir RetroArch</a>`
      : `<button class="boton-pildora acento" id="jugar" ${falta || !j.disponible || jugando ? "disabled" : ""}>${iconos.reproducir}Jugar</button>`;
    const problema = !j.disponible ? "Carpeta sin conexión" : falta === "nucleo" ? `A RetroArch le falta el núcleo Snes9x` : "";
    const datos = [
      ["Jugado", j.veces ? tiempoJugado(j.segundos) : "Nunca"],
      ["Veces", j.veces || ""],
      ["Última vez", j.ultimaVez ? hace(j.ultimaVez) : ""],
      ["Región", j.region],
      ["Versión", j.version],
      ["Idioma", j.espanol ? "Español" : ""],
      ["Tamaño", peso(j.tamano)],
    ].filter(([, v]) => v);
    $("ficha").innerHTML = `
      ${caja(j, "grande")}
      <div><h3>${texto(j.titulo)}</h3><p class="apagado">${texto(CONSOLAS[j.consola] || "")}</p></div>
      <div class="ficha-botones">
        ${boton}
        <button class="boton-redondo corazon-juego ${j.favorito ? "lleno" : ""}" id="favorito" aria-pressed="${j.favorito}" title="${j.favorito ? "Quitar de favoritos" : "Agregar a favoritos"}">${iconos.corazon}</button>
      </div>
      ${falta === "retroarch" ? `<button class="boton" id="elegir-retroarch">Ya lo tengo</button>` : ""}
      ${problema ? `<p class="ficha-problema">${problema}</p>` : ""}
      <dl>${datos.map(([k, v]) => `<dt>${k}</dt><dd>${texto(v)}</dd>`).join("")}</dl>
      <p class="mono apagado ficha-archivo">${texto(j.archivo)}</p>`;
    if ($("jugar")) $("jugar").onclick = () => jugar(j);
    $("favorito").onclick = () => alternarFavorito(j);
    if ($("elegir-retroarch")) $("elegir-retroarch").onclick = async () => { await llamar("videojuegos.Servicio.ElegirRetroArch").catch(() => {}); mirarEmulador(); };
  }

  async function jugar(j) {
    try {
      await llamar("videojuegos.Servicio.Jugar", j.id);
      avisar(`Abriendo «${j.titulo}»`);
    } catch (e) { avisar(e?.message || String(e)); }
    if (!salio) mirarEmulador();
  }

  async function alternarFavorito(j) {
    j.favorito = !j.favorito;
    try { await llamar("videojuegos.Servicio.PonerFavorito", j.id, j.favorito); }
    catch { j.favorito = !j.favorito; avisar("No se pudo guardar"); }
    if (salio) return;
    pintarCajas();
    confirmar($("favorito"), j.favorito ? `«${j.titulo}» en favoritos` : `«${j.titulo}» fuera de favoritos`);
  }

  // ---------- Buscar y ordenar ----------
  $("buscar-juego").value = memoria.busqueda;
  $("buscar-juego").oninput = (e) => {
    if (plano(memoria.busqueda) === plano(memoria.busqueda = e.target.value)) return;
    pintarCajas();
  };
  function menuOrdenar(abrir) {
    $("menu-ordenar").hidden = !abrir;
    $("btn-ordenar").setAttribute("aria-expanded", String(abrir));
    if (!abrir) return;
    $("menu-ordenar").innerHTML = `<div class="menu-titulo">Ordenar por</div>${Object.entries(ORDENES).map(([id, o]) => `
      <button role="menuitemradio" aria-checked="${id === orden}" data-orden="${id}"><span>${o.nombre}</span><span class="marca">${id === orden ? "✓" : ""}</span></button>`).join("")}`;
    $("menu-ordenar").querySelectorAll("[data-orden]").forEach((b) => {
      b.onclick = () => { orden = b.dataset.orden; localStorage.setItem("juegos.orden", orden); menuOrdenar(false); $("btn-ordenar").focus(); pintar(); };
    });
  }
  $("btn-ordenar").onclick = () => menuOrdenar($("menu-ordenar").hidden);
  const fuera = (e) => { if (!e.target.closest(".desplegable")) menuOrdenar(false); };
  const tecla = (e) => { if (e.key === "Escape" && !$("menu-ordenar").hidden) { menuOrdenar(false); $("btn-ordenar").focus(); } };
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
  const dejar = escuchar("videojuegos:fin", (p) => { if (p.problema) avisar(p.problema); mirarEmulador(); cargar(); });
  window.addEventListener("focus", mirarEmulador);
  cargar().then(alDia);
  mirarEmulador();
  return () => {
    salio = true;
    dejar();
    window.removeEventListener("focus", mirarEmulador);
    document.removeEventListener("click", fuera);
    document.removeEventListener("keydown", tecla);
  };
}
