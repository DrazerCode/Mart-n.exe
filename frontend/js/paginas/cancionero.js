// Ensayo › Cancionero (v0.10): canciones con sus acordes.
//   - ensayo/cancion.js: leer y escribir ChordPro, transponer, tono
//   - ensayo/hoja.js: el dibujo de los acordes sobre la letra
//   - ensayo/deslizador.js: mueve la letra sola
//   - ensayo/guion.js: en qué segundo va cada línea y cada acorde
//   - ensayo/filtros-cancionero.js: qué canciones se ven
//   - paginas/cancionero-ventanas.js: ventanas para agregar y editar, y el menú para elegir un acorde
//
// A la izquierda la lista (se puede guardar) y a la derecha la canción abierta. Los acordes se
// guardan como suenan; lo que se ve depende de Tono y Cejilla: visto = guardado + tono − cejilla.
//
// Todo se guarda solo, un momento después de cada cambio. Se recuerda en localStorage:
//   cancionero { instrumento, lista: ¿se ve?, abierta: id, grupo, tablatura: ¿se ve?, cual: { hoja: tablatura } }
//
// Una canción puede tener tablaturas (Ensayo › Tablaturas): se ven al lado de la letra (visor-tablatura.js).
import { iconos } from "../iconos.js";
import { texto } from "../formato.js";
import { escuchar, llamar } from "../go.js";
import { avisar, confirmar, menuContextual, pedirTexto, preguntar } from "../aviso.js";
import { INSTRUMENTOS, afinacionesDe } from "../ensayo/afinaciones.js";
import { leerAcorde, notasQueSuenan, posiciones } from "../ensayo/acordes.js";
import { svgDiagrama } from "../ensayo/diagrama.js";
import { callarAcorde, tocarAcorde } from "../ensayo/cuerda.js";
import {
  acordesDe, diatonicos, escribirCancion, leerCancion, tonoDeTexto,
  transponer, transponerLineas, transponerTexto, transponerTono, usaBemoles, borradorDetectado, desdeLetra,
} from "../ensayo/cancion.js";
import { htmlHoja, marcarAcorde, marcarLinea } from "../ensayo/hoja.js";
import { montarEditor } from "../ensayo/editor-hoja.js";
import { buscadosDe, claveDe, desplegar, guionDe, lugarEn, paraGo, tiemposDeLineas } from "../ensayo/guion.js";
import { Deslizador, VELOCIDAD, encajar, velocidadPara } from "../ensayo/deslizador.js";
import { SIN_FILTROS, cuantosFiltros, filtrar, valoresDe } from "../ensayo/filtros-cancionero.js";
import { leerLetra } from "../coleccion/letra.js";
import { reproductor } from "../motor-audio/reproductor.js";
import { editarTexto, elegirAcorde, elegirCancion, elegirDeLista, pegarAcordes } from "./cancionero-ventanas.js";
import { abrirGuitarPro, pegarTablatura } from "./tablaturas-ventanas.js";
import { montarVisor } from "./visor-tablatura.js";
import { abrirTablatura } from "../ensayo/abrir-tablatura.js";
import { subeLaCejilla } from "../ensayo/tablatura-ajustes.js";
import { abrirEscenario, escenarioAvanza } from "../ensayo/escenario.js";
import { acordeActual, acordesDetectados } from "../ensayo/acorde-actual.js";
import { tiempoEnsayo } from "../ensayo/tiempo-ensayo.js";
import { tomarPedida } from "../ensayo/abrir-cancionero.js";
import { llenarPantalla } from "../ensayo/llenar-pantalla.js";

const ESPERA_GUARDAR = 500;
// Desde qué puntaje una hoja calza con la canción (internal/acordes/ubicar.go). Con 15 canciones
// anotadas por músicos, las hojas correctas dieron de −1,4 a 0, y las ajenas, de −2,5 a −0,8.
const CALZA = -1.5;

const html = () => `
  <div class="cancionero" id="cn">
    <aside class="panel cn-lista" id="cn-panel-lista" aria-label="Canciones">
      <div class="cn-fila-buscar">
        <label class="buscador">${iconos.buscar}<input type="search" id="cn-buscar" placeholder="Canción o artista" aria-label="Buscar canción" autocomplete="off" spellcheck="false"></label>
        <button class="boton-redondo" id="cn-guardar-lista" title="Guardar la lista" aria-label="Guardar la lista">${iconos.volver}</button>
      </div>
      <div class="cn-fila-buscar">
        <button class="boton-herramienta cn-grupo" id="cn-grupo"></button>
        <button class="boton-herramienta" id="cn-ver-filtros" aria-expanded="false" title="Filtros" aria-label="Filtros">${iconos.filtro}<span id="cn-cuantos"></span></button>
      </div>
      <div class="cn-filtros" id="cn-filtros" hidden></div>
      <div class="cn-canciones" id="cn-canciones"></div>
      <button class="boton principal con-icono" id="cn-agregar">${iconos.mas}Agregar canción</button>
    </aside>
    <section class="cn-cancion" id="cn-cancion"></section>
  </div>`;

function leerAjustes() {
  const fabrica = { instrumento: "guitarra", lista: true, abierta: 0, grupo: "todas", tablatura: true, cual: {} };
  try {
    const a = { ...fabrica, ...JSON.parse(localStorage.getItem("cancionero") || "{}") };
    if (!INSTRUMENTOS.some((i) => i.id === a.instrumento)) a.instrumento = "guitarra";
    return a;
  } catch { return fabrica; }
}

export function activarCancionero(caja) {
  caja.innerHTML = html();
  const $ = (id) => caja.querySelector(`#${id}`);
  const ajustes = leerAjustes();
  const recordar = () => localStorage.setItem("cancionero", JSON.stringify(ajustes));
  let datos = { hojas: [], cancioneros: [] };
  let filtros = { ...SIN_FILTROS };
  let h = null;            // la hoja abierta
  let editando = false;
  let historia = [];       // cómo estaba antes de cada cambio, para Deshacer
  let editor = null;       // el de la hoja, mientras se edita
  let ultimaLetra = 0;
  let guion = [];          // qué línea y qué acorde van en cada segundo (guion.js)
  let ubicando = null;     // hoja cuyos acordes se están ubicando en el tiempo
  let deslizador = null;
  let tablaturas = [];     // todas las de Ensayo › Tablaturas
  let visor = null;        // la que se ve al lado de la letra
  let vivo = true;
  let esperando = null;    // hoja cuyos acordes se están detectando
  const formas = new Map(); // «instrumento|acorde» → posición más cómoda

  // ---------- Guardar ----------
  let reloj = 0;
  let guardando = Promise.resolve();
  function guardar() {
    clearTimeout(reloj);
    reloj = setTimeout(guardarYa, ESPERA_GUARDAR);
  }
  function guardarYa() {
    clearTimeout(reloj);
    reloj = 0;
    const esta = h;
    if (!esta) return guardando;
    // En fila: una hoja nueva recibe su id antes de que se guarde de nuevo.
    guardando = guardando.then(async () => {
      const { sincronizada, ...datosHoja } = esta; // los tiempos no se guardan
      const id = await llamar("musica.Servicio.GuardarHoja", datosHoja);
      const nueva = !esta.id;
      esta.id = id;
      if (nueva) {
        if (!datos.hojas.some((x) => x.id === id)) datos.hojas.push(esta);
        ajustes.abierta = id;
        if (esta === h) tiempoEnsayo.hoja = id;
        recordar();
      }
      if (vivo) dibujarLista();
    }).catch((e) => avisar(`No se pudo guardar: ${e?.message || e}`));
    return guardando;
  }
  const foto = () => ({ texto: h.texto, tono: h.tono, cejilla: h.cejilla, transporte: h.transporte });
  function cambiarTexto(nuevo, { conHistoria = true } = {}) {
    if (nuevo === h.texto) return;
    if (conHistoria) historia.push(foto());
    h.texto = nuevo;
    h.acordes = acordesDe(nuevo);
    h.tono = tonoDeTexto(nuevo);
    guardar();
  }

  // ---------- Lista ----------
  function dibujarLista() {
    const lista = filtrar(datos.hojas, { ...filtros, grupo: ajustes.grupo, busca: $("cn-buscar").value });
    const grupo = datos.cancioneros.find((g) => g.id === ajustes.grupo);
    $("cn-grupo").innerHTML = `<span>${texto(grupo?.nombre || "Todas")}</span><span class="apagado mono">${lista.length}</span>${iconos.abajo}`;
    const n = cuantosFiltros(filtros);
    $("cn-cuantos").textContent = n || "";
    $("cn-ver-filtros").classList.toggle("encendido", n > 0);
    $("cn-canciones").innerHTML = lista.map((x) => `
      <div class="cn-fila${x === h ? " elegida" : ""}" data-hoja="${x.id}">
        <div class="cn-textos"><div>${texto(x.titulo)}</div><div class="apagado">${texto(x.artista)}</div></div>
        <span class="mono cn-tono">${texto(transponerTono(x.tono, x.transporte))}</span>
      </div>`).join("") || `<p class="apagado vacio">${datos.hojas.length ? "Ninguna calza." : "Sin canciones todavía."}</p>`;
    caja.querySelectorAll("[data-hoja]").forEach((f) => {
      const x = datos.hojas.find((y) => y.id === Number(f.dataset.hoja));
      f.onclick = () => abrir(x);
      f.oncontextmenu = (e) => menuContextual(e, opcionesDe(x));
    });
  }
  const elegirGrupo = (id) => { ajustes.grupo = id; recordar(); dibujarLista(); };

  $("cn-grupo").onclick = (e) => {
    e.stopPropagation();
    const r = e.currentTarget.getBoundingClientRect();
    const grupo = datos.cancioneros.find((g) => g.id === ajustes.grupo);
    menuContextual({ clientX: r.left, clientY: r.bottom + 6 }, [
      { texto: "Todas", marca: !grupo, accion: () => elegirGrupo("todas") },
      ...datos.cancioneros.map((g) => ({
        texto: g.nombre, marca: g === grupo, detalle: String(datos.hojas.filter((x) => x.cancioneros.includes(g.id)).length), accion: () => elegirGrupo(g.id),
      })),
      "-",
      { texto: "Nuevo cancionero…", icono: iconos.mas, accion: () => crearGrupo() },
      ...(grupo ? [
        { texto: "Cambiar el nombre…", icono: iconos.editar, accion: () => renombrarGrupo(grupo) },
        { texto: `Borrar «${grupo.nombre}»`, icono: iconos.borrar, accion: () => borrarGrupo(grupo) },
      ] : []),
    ]);
  };
  async function crearGrupo(hoja = null) {
    const nombre = await pedirTexto({ titulo: "Nuevo cancionero", boton: "Crear" });
    if (!nombre) return;
    const id = await llamar("musica.Servicio.CrearCancionero", nombre);
    datos.cancioneros.push({ id, nombre });
    datos.cancioneros.sort((a, b) => a.nombre.localeCompare(b.nombre, "es"));
    if (hoja) await ponerEn(hoja, { id, nombre }, true);
    else elegirGrupo(id);
  }
  async function renombrarGrupo(g) {
    const nombre = await pedirTexto({ titulo: "Nombre del cancionero", valor: g.nombre });
    if (!nombre) return;
    await llamar("musica.Servicio.RenombrarCancionero", g.id, nombre);
    g.nombre = nombre;
    dibujarLista();
  }
  async function borrarGrupo(g) {
    if (!(await preguntar({ titulo: `¿Borrar «${g.nombre}»?`, texto: "Sus canciones se quedan.", boton: "Borrar", peligro: true }))) return;
    await llamar("musica.Servicio.BorrarCancionero", g.id);
    datos.cancioneros = datos.cancioneros.filter((x) => x !== g);
    datos.hojas.forEach((x) => { x.cancioneros = x.cancioneros.filter((id) => id !== g.id); });
    elegirGrupo("todas");
  }
  async function ponerEn(hoja, g, si) {
    await llamar("musica.Servicio.PonerEnCancionero", g.id, hoja.id, si);
    hoja.cancioneros = si ? [...new Set([...hoja.cancioneros, g.id])] : hoja.cancioneros.filter((id) => id !== g.id);
    avisar(`«${hoja.titulo}» ${si ? "en" : "fuera de"} «${g.nombre}»`);
    dibujarLista();
  }
  const opcionesDe = (x) => [
    ...datos.cancioneros.map((g) => {
      const esta = x.cancioneros.includes(g.id);
      return { texto: g.nombre, icono: iconos.lista, marca: esta, accion: () => ponerEn(x, g, !esta) };
    }),
    { texto: "Nuevo cancionero…", icono: iconos.mas, accion: () => crearGrupo(x) },
    "-",
    { texto: "Buscar acordes en internet…", icono: iconos.buscar, accion: () => { if (x !== h) abrir(x); buscarAcordes(); } },
    ...(x.cancionId ? [{ texto: "Detectar acordes", icono: iconos.nota, accion: () => { if (x !== h) abrir(x); ponerDetectados({ pedido: true }); } }] : []),
    ...(x.cancionId ? [] : [ // las de la Colección usan la portada de su disco
      { texto: x.portada ? "Cambiar portada…" : "Cargar portada…", icono: iconos.nota, accion: () => cargarPortada(x) },
      ...(x.portada ? [{ texto: "Quitar portada", icono: iconos.quitar, accion: () => quitarPortada(x) }] : []),
    ]),
    { texto: "Editar como texto…", icono: iconos.editar, accion: () => { abrir(x); comoTexto(); } },
    { texto: "Borrar", icono: iconos.borrar, accion: () => borrar(x) },
  ];
  async function cargarPortada(x) {
    try {
      const huella = await llamar("musica.Servicio.ElegirPortadaHoja", x.id);
      if (huella) ponerPortada(x, huella);
    } catch (e) { avisar(`No se pudo cargar la portada: ${e?.message || e}`); }
  }
  async function quitarPortada(x) {
    await llamar("musica.Servicio.QuitarPortadaHoja", x.id);
    ponerPortada(x, "");
  }
  function ponerPortada(x, huella) {
    x.portada = huella;
    if (!vivo) return;
    avisar(huella ? `Portada de «${x.titulo}» guardada` : `«${x.titulo}» sin portada`);
    if (x === h) { const seguia = editando; dibujarCancion(); if (seguia) editar(true); }
  }
  async function borrar(x) {
    if (!(await preguntar({ titulo: `¿Borrar «${x.titulo}» del Cancionero?`, texto: x.cancionId ? "La canción sigue en la Colección." : "", boton: "Borrar", peligro: true }))) return;
    if (x === h) { clearTimeout(reloj); reloj = 0; }
    await guardando;
    await llamar("musica.Servicio.BorrarHoja", x.id);
    datos.hojas = datos.hojas.filter((y) => y !== x);
    if (x === h) abrir(null);
    dibujarLista();
  }

  // ---------- Filtros ----------
  function dibujarFiltros() {
    const v = valoresDe(datos.hojas);
    const elegir = (clave, nombre, valores) => `
      <label>${nombre}<select data-filtro="${clave}"><option value="">Todos</option>${valores.map((x) => `<option ${filtros[clave] === x ? "selected" : ""}>${texto(x)}</option>`).join("")}</select></label>`;
    $("cn-filtros").innerHTML = `
      ${elegir("artista", "Artista", v.artistas)}${elegir("genero", "Género", v.generos)}${elegir("tono", "Tono", v.tonos)}
      <label>Acordes<input type="text" class="mono" id="cn-f-acordes" value="${texto(filtros.acordes)}" placeholder="Am F C G" autocomplete="off" spellcheck="false"></label>
      <div class="cn-fila-buscar">
        <div class="opciones" role="group" aria-label="Cómo buscar los acordes">
          <button data-modo-acordes="todos" aria-pressed="${filtros.modo === "todos"}">Los tiene</button>
          <button data-modo-acordes="solo" aria-pressed="${filtros.modo === "solo"}">Solo estos</button>
        </div>
        <button class="boton chico" id="cn-limpiar">Limpiar</button>
      </div>`;
    caja.querySelectorAll("[data-filtro]").forEach((s) => { s.onchange = () => { filtros[s.dataset.filtro] = s.value; dibujarLista(); }; });
    $("cn-f-acordes").oninput = (e) => { filtros.acordes = e.target.value; dibujarLista(); };
    caja.querySelectorAll("[data-modo-acordes]").forEach((b) => {
      b.onclick = () => {
        filtros.modo = b.dataset.modoAcordes;
        caja.querySelectorAll("[data-modo-acordes]").forEach((o) => o.setAttribute("aria-pressed", String(o === b)));
        dibujarLista();
      };
    });
    $("cn-limpiar").onclick = () => { filtros = { ...SIN_FILTROS }; dibujarFiltros(); dibujarLista(); };
  }
  $("cn-ver-filtros").onclick = () => {
    const ver = $("cn-filtros").hidden;
    if (ver) dibujarFiltros();
    $("cn-filtros").hidden = !ver;
    $("cn-ver-filtros").setAttribute("aria-expanded", String(ver));
  };
  $("cn-buscar").oninput = () => dibujarLista();

  // ---------- La lista se guarda y vuelve ----------
  function mostrarLista(si) {
    ajustes.lista = si;
    recordar();
    pintarLista();
    $(si ? "cn-buscar" : "cn-sacar-lista")?.focus();
  }
  function pintarLista() {
    $("cn").classList.toggle("sin-lista", !ajustes.lista);
    const b = $("cn-sacar-lista");
    if (b) b.hidden = ajustes.lista;
  }
  $("cn-guardar-lista").onclick = () => mostrarLista(false);

  // ---------- Agregar ----------
  $("cn-agregar").onclick = (e) => {
    e.stopPropagation();
    const r = e.currentTarget.getBoundingClientRect();
    menuContextual({ clientX: r.left, clientY: r.top - 104 }, [
      { texto: "De la Colección…", icono: iconos.coleccion, accion: async () => { const c = await elegirCancion(); if (c) agregarDeColeccion(c); } },
      { texto: "Canción propia…", icono: iconos.editar, accion: () => agregarPropia() },
    ]);
  };
  const vacia = () => ({ id: 0, cancionId: 0, titulo: "", artista: "", genero: "", tono: "", transporte: 0, cejilla: 0, velocidad: 0, texto: "", acordes: [], cancioneros: [], duracionMs: 0 });

  async function agregarDeColeccion(c) {
    const ya = datos.hojas.find((x) => x.cancionId === c.id);
    if (ya) return abrir(ya);
    const vuelta = await llamar("musica.Servicio.HojaDeCancion", c.id).catch(() => null); // perdió su archivo y volvió
    if (vuelta) {
      await cargar();
      return abrir(datos.hojas.find((x) => x.id === vuelta.id));
    }
    const [letra, oidos] = await Promise.all([llamar("musica.Servicio.Letra", c.id).catch(() => ""), acordesDetectados(c.id, true)]);
    if (!vivo) return;
    const suena = borradorDetectado(leerLetra(letra), oidos.tramos);
    abrir({
      ...vacia(), cancionId: c.id, titulo: c.titulo, artista: c.artista, duracionMs: c.duracionMs,
      texto: suena, acordes: acordesDe(suena), tono: oidos.tono || tonoDeTexto(suena),
    });
    if (oidos.estado === 0) { esperando = h; pintarEspera(); } // llegan en unos segundos (alDetectar)
    await alGrupo(guardarYa());
  }
  // Pone los acordes detectados en la hoja abierta. Con acordes ya puestos, solo si Martin lo pide.
  async function ponerDetectados({ pedido = false } = {}) {
    const esta = h;
    const [letra, oidos] = await Promise.all([llamar("musica.Servicio.Letra", esta.cancionId).catch(() => ""), acordesDetectados(esta.cancionId, true)]);
    if (esta !== h || !vivo) return;
    if (oidos.estado === 0) { esperando = h; return pintarEspera(); }
    esperando = null;
    pintarEspera();
    if (!oidos.tramos.some((x) => x.a)) { if (pedido) avisar("No se reconocieron acordes en esa canción"); return; }
    const intacta = h.texto === desdeLetra(leerLetra(letra).lineas); // la letra tal como llegó
    if (!pedido && !intacta) return; // Martin ya escribió algo: no se pisa
    if (h.texto.trim() && !intacta && !(await preguntar({ titulo: "¿Reemplazar lo escrito?", texto: "Queda la letra de la canción con los acordes detectados.", boton: "Reemplazar" }))) return;
    if (esta !== h || !vivo) return;
    cambiarTexto(borradorDetectado(leerLetra(letra), oidos.tramos));
    if (oidos.tono) h.tono = oidos.tono;
    dibujarHoja();
    dibujarLista();
  }
  function pintarEspera() {
    const e = $("cn-espera");
    if (!e) return;
    e.hidden = !h || (esperando !== h && ubicando !== h);
    e.textContent = esperando === h ? "Detectando acordes…" : "Ubicando los acordes…";
  }
  // Buscar acordes (0.10.4): se abre el navegador, Martin copia de la página que prefiera y pega.
  async function buscarAcordes() {
    const esta = h;
    const limpio = (s) => s.replace(/\([^)]*\)|\[[^\]]*\]/g, " ").replace(/\s+/g, " ").trim();
    const buscar = () => llamar("musica.Servicio.BuscarAcordesEnInternet", `${limpio(esta.titulo) || esta.titulo} ${esta.artista} acordes`).catch((e) => avisar(`No se pudo abrir el navegador: ${e?.message || e}`));
    buscar();
    const r = await pegarAcordes(esta, buscar);
    if (!r || h !== esta || !vivo) return;
    // Lo pegado son posturas. Se guarda como suena: para eso hay que saber cuántos semitonos
    // sube la canción. Lo dice la grabación; sin ella, la cejilla que anote la página.
    let sube = r.cejilla;
    let aviso = "";
    if (esta.cancionId) {
      ubicando = esta;
      pintarEspera();
      const pasos = desplegar(leerCancion(r.texto));
      const buscados = buscadosDe(pasos, tiemposDeLineas(pasos, esta.sincronizada));
      const u = await llamar("musica.Servicio.UbicarAcordes", esta.cancionId, paraGo(buscados), true).catch(() => null);
      ubicando = null;
      if (h !== esta || !vivo) return;
      pintarEspera();
      if (u && u.puntaje >= CALZA) sube = u.tono;
      else if (u) aviso = "Esos acordes no calzan con la canción: revisa que sea la misma versión";
    }
    historia.push(foto());
    // Hasta 7, con cejilla. Más es que la canción suena más abajo que la hoja (guitarra en Mi♭):
    // se ven las mismas posturas, con el tono corrido.
    h.cejilla = sube <= 7 ? sube : 0;
    h.transporte = sube <= 7 ? 0 : 12 - sube;
    cambiarTexto(comoSuena(r.texto, sube <= 7 ? sube : sube - 12), { conHistoria: false });
    guardar();
    dibujarHoja();
    dibujarLista();
    const n = (k) => `${k} ${k === 1 ? "semitono" : "semitonos"}`;
    avisar(aviso || (sube === 0 ? "Acordes listos" : sube <= 7 ? `Acordes listos, con cejilla en el traste ${sube}` : `La canción suena ${n(12 - sube)} más abajo que esos acordes`));
  }
  const dejarDeEscuchar = escuchar("musica:acordes", (e) => {
    if (esperando && esperando === h && e?.cancion === h.cancionId) ponerDetectados();
  });
  async function agregarPropia() {
    const r = await editarTexto(vacia(), { nueva: true });
    if (!r) return;
    const suena = comoSuena(r.texto, r.cejilla);
    abrir({ ...vacia(), ...r, texto: suena, tono: tonoDeTexto(suena), acordes: acordesDe(suena) });
    await alGrupo(guardarYa());
  }
  // Lo que se agrega mirando un cancionero queda en ese cancionero.
  async function alGrupo(guardada) {
    const nueva = h;
    await guardada;
    const g = datos.cancioneros.find((x) => x.id === ajustes.grupo);
    if (g && nueva.id) await ponerEn(nueva, g, true);
  }

  // ---------- La canción abierta ----------
  const corrido = () => h.transporte - h.cejilla;
  const tonoVisto = () => transponerTono(h.tono, corrido());
  // De lo que se ve (posturas) a lo que suena, que es lo que se guarda.
  const comoSuena = (visto, semitonos) => transponerTexto(visto, semitonos, usaBemoles(transponerTono(tonoDeTexto(visto), semitonos)));
  const lineasVistas = () => transponerLineas(leerCancion(h.texto), corrido(), usaBemoles(tonoVisto()));

  function abrir(hoja) {
    if (reloj) guardarYa();
    deslizador?.parar();
    visor?.soltar();
    visor = null;
    h = hoja;
    editando = false;
    historia = [];
    guion = [];
    if (h?.id) { ajustes.abierta = h.id; recordar(); }
    tiempoEnsayo.hoja = h?.id || 0;
    caja.querySelectorAll("[data-hoja]").forEach((f) => f.classList.toggle("elegida", Number(f.dataset.hoja) === h?.id));
    dibujarCancion();
    if (h?.cancionId) buscarTiempos(h);
  }
  async function buscarTiempos(esta) {
    const letra = leerLetra(await llamar("musica.Servicio.Letra", esta.cancionId).catch(() => ""));
    if (esta !== h || !vivo) return;
    h.sincronizada = letra.sincronizada ? letra.lineas : null;
    calzarTiempos();
  }
  // Arma el guion con lo que ya se sabe: los tiempos de la letra y, si se calcularon, los de cada
  // acorde. Si faltan, se calculan recién cuando la canción suena.
  function calzarTiempos() {
    if (!h.cancionId) return;
    const pasos = desplegar(leerCancion(h.texto));
    const lineas = tiemposDeLineas(pasos, h.sincronizada);
    const buscados = buscadosDe(pasos, lineas);
    let guardada = null;
    try { guardada = JSON.parse(h.ubicacion || "null"); } catch { /* se calcula de nuevo */ }
    const sirve = guardada?.clave === claveDe(buscados);
    guion = guionDe(pasos, lineas, buscados, sirve ? guardada.tiempos : []);
    seguirCancion();
    if (!sirve && !editando && h.sincronizada !== undefined && suenaEsta()) ubicar(buscados);
  }
  async function ubicar(buscados) {
    if (ubicando || paraGo(buscados).length < 4 || !h.id) return;
    const esta = ubicando = h;
    pintarEspera();
    const u = await llamar("musica.Servicio.UbicarAcordes", esta.cancionId, paraGo(buscados), false).catch(() => null);
    ubicando = null;
    // Si la hoja no calza con la canción, se guarda sin tiempos: que no lo intente cada vez.
    esta.ubicacion = JSON.stringify({ clave: claveDe(buscados), tiempos: u && u.puntaje >= CALZA ? u.tiempos : [] });
    llamar("musica.Servicio.GuardarUbicacion", esta.id, esta.ubicacion).catch(() => {});
    if (h !== esta || !vivo) return;
    pintarEspera();
    calzarTiempos();
  }

  const paso = (id, nombre, valor, menos, mas) => `
    <div class="cn-paso" role="group" aria-label="${nombre}">
      <span class="apagado">${nombre}</span>
      <button class="boton-redondo" id="${id}-menos" aria-label="${menos}">−</button>
      <button class="mono cn-valor" id="${id}" title="Volver a 0">${valor}</button>
      <button class="boton-redondo" id="${id}-mas" aria-label="${mas}">+</button>
    </div>`;

  function dibujarCancion() {
    const zona = $("cn-cancion");
    const sacar = `<button class="boton-redondo" id="cn-sacar-lista" title="Mostrar la lista" aria-label="Mostrar la lista" hidden>${iconos.lista}</button>`;
    if (!h) {
      zona.innerHTML = `<div class="cn-cabecera">${sacar}</div>`;
      $("cn-sacar-lista").onclick = () => mostrarLista(true);
      pintarLista();
      return;
    }
    zona.innerHTML = `
      <div class="cn-cabecera">
        ${sacar}
        ${h.portada ? `<img class="cn-portada" src="/medios/portada/${h.portada}/300" alt="">` : ""}
        <div class="cn-titulo"><h3>${texto(h.titulo)}</h3><span class="apagado">${texto(h.artista)}</span></div>
        <span class="espacio"></span>
        <span class="apagado" id="cn-espera" role="status" hidden>Detectando acordes…</span>
        ${h.cancionId ? `<button class="boton-herramienta" id="cn-tocar" title="Reproducir">${iconos.reproducir}<span>Reproducir</span></button>` : ""}
        <button class="boton-herramienta" id="cn-editar" title="Editar" aria-pressed="false">${iconos.editar}<span>Editar</span></button>
        <button class="boton-herramienta" id="cn-tablatura" title="Tablatura" aria-pressed="false">${iconos.tablatura}<span>Tablatura</span></button>
        <button class="boton-herramienta" id="cn-escenario" title="Escenario">${iconos.escenario}<span>Escenario</span></button>
        <button class="boton-redondo" id="cn-opciones" title="Más" aria-label="Más opciones">⋯</button>
      </div>
      <div class="cn-controles">
        ${paso("cn-tono", "Tono", "", "Bajar medio tono", "Subir medio tono")}
        ${paso("cn-cejilla", "Cejilla", "", "Bajar la cejilla", "Subir la cejilla")}
        <div class="opciones" role="group" aria-label="Instrumento">
          ${INSTRUMENTOS.map((i) => `<button data-instrumento="${i.id}" aria-pressed="${i.id === ajustes.instrumento}">${i.nombre}</button>`).join("")}
        </div>
        <div class="cn-deslizar" id="cn-zona-deslizar" hidden>
          <button class="boton-herramienta" id="cn-deslizar" aria-pressed="false"></button>
          <input type="range" class="deslizador" id="cn-velocidad" min="${VELOCIDAD.min}" max="${VELOCIDAD.max}" aria-label="Velocidad" title="Velocidad">
        </div>
      </div>
      <div class="cn-edicion" id="cn-edicion" hidden>
        <button class="boton chico" id="cn-deshacer">${iconos.restablecer}Deshacer</button>
        <button class="boton chico con-icono" id="cn-parte">${iconos.mas}Parte</button>
        <button class="boton chico con-icono" id="cn-buscar-acordes">${iconos.buscar}Buscar acordes</button>
        <button class="boton chico" id="cn-texto">Editar como texto…</button>
      </div>
      <div class="cn-diagramas" id="cn-diagramas"></div>
      <div class="cn-par">
        <div class="panel cn-hoja" id="cn-hoja" tabindex="-1"></div>
        <section class="panel cn-visor" id="cn-visor" aria-label="Tablatura" hidden></section>
      </div>`;

    $("cn-sacar-lista").onclick = () => mostrarLista(true);
    if (h.cancionId) $("cn-tocar").onclick = tocarCancion;
    $("cn-editar").onclick = () => editar(!editando);
    $("cn-escenario").onclick = () => {
      deslizador.parar();
      abrirEscenario({
        hoja: h, lineas: lineasVistas(), tono: transponerTono(h.tono, h.transporte), guion: () => guion,
        tocar: tocarCancion,
        aVista: (a) => transponer(a, corrido(), usaBemoles(tonoVisto())),
        alCambiarVelocidad: (v) => { h.velocidad = v; guardar(); revisarDeslizador(); },
      });
    };
    $("cn-opciones").onclick = (e) => {
      e.stopPropagation();
      const r = e.currentTarget.getBoundingClientRect();
      menuContextual({ clientX: r.right - 260, clientY: r.bottom + 6 }, opcionesDe(h));
    };
    $("cn-deshacer").onclick = () => {
      const antes = historia.pop();
      if (antes === undefined) return;
      const { texto: nuevo, ...resto } = antes;
      cambiarTexto(nuevo, { conHistoria: false });
      Object.assign(h, resto);
      guardar();
      dibujarHoja();
    };
    $("cn-texto").onclick = () => comoTexto();
    $("cn-parte").onclick = () => editor?.agregarParte();
    $("cn-buscar-acordes").onclick = () => buscarAcordes();
    const mover = (que, valor) => { h[que] = valor; guardar(); dibujarHoja(); if (que === "cejilla") visor.retocar(); };
    const vuelta = (n) => (n > 11 || n < -11 ? 0 : n);
    // Ctrl + Z al editar: el Deshacer de la canción, que incluye los acordes.
    $("cn-hoja").addEventListener("keydown", (e) => {
      if (!editando || !e.ctrlKey || e.key.toLowerCase() !== "z") return;
      e.preventDefault();
      e.stopPropagation();
      $("cn-deshacer").click();
    }, true);
    $("cn-tono-menos").onclick = () => mover("transporte", vuelta(h.transporte - 1));
    $("cn-tono-mas").onclick = () => mover("transporte", vuelta(h.transporte + 1));
    $("cn-tono").onclick = () => mover("transporte", 0);
    $("cn-cejilla-menos").onclick = () => mover("cejilla", Math.max(0, h.cejilla - 1));
    $("cn-cejilla-mas").onclick = () => mover("cejilla", Math.min(11, h.cejilla + 1));
    $("cn-cejilla").onclick = () => mover("cejilla", 0);
    caja.querySelectorAll("[data-instrumento]").forEach((b) => {
      b.onclick = () => {
        ajustes.instrumento = b.dataset.instrumento;
        recordar();
        caja.querySelectorAll("[data-instrumento]").forEach((o) => o.setAttribute("aria-pressed", String(o === b)));
        dibujarDiagramas();
      };
    });

    $("cn-tablatura").onclick = (e) => {
      if (!tablaturasDe(h).length) { e.stopPropagation(); return menuTablatura(e.currentTarget); }
      ajustes.tablatura = !ajustes.tablatura;
      recordar();
      pintarTablatura();
    };
    visor?.soltar();
    visor = montarVisor($("cn-visor"), {
      opciones: opcionesTablatura,
      cejilla: (x) => subeLaCejilla(x, h),
      alElegir: (x) => { ajustes.cual = { ...ajustes.cual, [h.id]: x.id }; recordar(); },
    });

    deslizador = new Deslizador($("cn-hoja"), pintarDeslizador);
    const aMano = () => { sigueHasta = performance.now() + 5000; };
    ["wheel", "pointerdown", "keydown"].forEach((e) => $("cn-hoja").addEventListener(e, aMano, { passive: true }));
    $("cn-deslizar").onclick = () => deslizador.alternar();
    const velocidad = $("cn-velocidad");
    velocidad.oninput = () => { deslizador.velocidad = h.velocidad = Number(velocidad.value); pintarVelocidad(); guardar(); };
    pintarDeslizador(false);
    pintarLista();
    pintarTablatura();
    dibujarHoja();
    pintarTocar();
    pintarEspera();
  }

  function pintarDeslizador(andando) {
    const b = $("cn-deslizar");
    if (!b) return;
    b.innerHTML = `${andando ? iconos.pausa : iconos.bajar}<span>Deslizar</span>`;
    b.setAttribute("aria-pressed", String(andando));
    b.classList.toggle("encendido", andando);
  }
  function pintarVelocidad() {
    const v = $("cn-velocidad");
    v.value = deslizador.velocidad;
    v.style.setProperty("--relleno", `${((v.value - v.min) / (v.max - v.min)) * 100}%`);
  }
  // El deslizador solo aparece si la canción no cabe entera.
  function revisarDeslizador() {
    if (!h || !deslizador) return;
    const hace = deslizador.haceFalta;
    $("cn-zona-deslizar").hidden = !hace;
    if (!hace) deslizador.parar();
    deslizador.velocidad = h.velocidad ? encajar(h.velocidad) : velocidadPara(deslizador.recorrido, h.duracionMs / 1000);
    pintarVelocidad();
  }

  function dibujarHoja() {
    const zona = $("cn-hoja");
    const lineas = lineasVistas();
    const arriba = zona.scrollTop;
    editor?.cerrar();
    editor = null;
    if (!editando) zona.innerHTML = h.texto.trim() ? htmlHoja(lineas) : `<p class="apagado vacio">Sin letra todavía.</p>`;
    zona.classList.toggle("editando", editando);
    if (editando) activarEdicion(zona, lineas);
    zona.scrollTop = arriba;
    const semitonos = h.transporte ? ` · ${h.transporte > 0 ? "+" : "−"}${Math.abs(h.transporte)}` : "";
    $("cn-tono").textContent = `${transponerTono(h.tono, h.transporte) || "—"}${semitonos}`;
    $("cn-cejilla").textContent = h.cejilla || "0";
    $("cn-edicion").hidden = !editando;
    $("cn-deshacer").disabled = !historia.length;
    $("cn-editar").setAttribute("aria-pressed", String(editando));
    $("cn-editar").classList.toggle("encendido", editando);
    if (!editando) zona.querySelectorAll("b[data-acorde]").forEach((b) => { b.onclick = () => sonar(b.dataset.acorde); });
    dibujarDiagramas();
    revisarDeslizador();
    calzarTiempos();
  }

  // ---------- Diagramas ----------
  function formaDe(nombre) {
    const clave = `${ajustes.instrumento}|${nombre}`;
    if (!formas.has(clave)) {
      const acorde = leerAcorde(nombre);
      const cuerdas = afinacionesDe(ajustes.instrumento)[0].cuerdas; // la estándar
      const forma = acorde && posiciones(acorde, cuerdas, 1)[0];
      formas.set(clave, forma ? { ...forma, cuerdas } : null);
    }
    return formas.get(clave);
  }
  function sonar(nombre) {
    const f = formaDe(nombre);
    if (!f) return;
    // Con cejilla suena más agudo que lo que se pisa.
    const midis = notasQueSuenan(f.trastes, f.cuerdas).map((m) => m + h.cejilla);
    tocarAcorde(midis, { la: Number(localStorage.getItem("afinador.la")) || 440 }).catch((e) => avisar(`No se pudo tocar el acorde: ${e.message}`));
  }
  function dibujarDiagramas() {
    const bemoles = usaBemoles(tonoVisto());
    const nombres = [...new Set(h.acordes.map((a) => transponer(a, corrido(), bemoles)))];
    $("cn-diagramas").innerHTML = nombres.map((n) => {
      const f = formaDe(n);
      return `<button data-diagrama="${texto(n)}"><span class="mono">${texto(n)}</span>${f ? svgDiagrama(f.trastes, { dedos: f.dedos, cejilla: f.cejilla, nombre: texto(n) }) : `<span class="apagado">—</span>`}</button>`;
    }).join("");
    $("cn-diagramas").hidden = !nombres.length;
    caja.querySelectorAll("[data-diagrama]").forEach((b) => { b.onclick = () => sonar(b.dataset.diagrama); });
    seguirAcorde();
  }

  // ---------- Editar ----------
  function editar(si) {
    editando = si;
    if (!si) historia = [];
    deslizador.parar();
    dibujarHoja();
  }
  // La hoja se edita ahí mismo (ensayo/editor-hoja.js): la letra se escribe y los acordes van arriba.
  function activarEdicion(zona, lineas) {
    editor = montarEditor(zona, lineas, {
      pedirAcorde: (donde, actual) => {
        const usados = [...new Set(lineasVistas().flatMap((l) => (l.acordes || []).map((a) => a.nombre)))];
        return elegirAcorde(donde, { actual, usados, delTono: diatonicos(tonoVisto()) });
      },
      alCambiar: (vistas, { escribiendo }) => {
        // Lo que se ve lleva tono y cejilla: se guarda como suena. Al escribir, Deshacer vuelve
        // de a trozos y no letra por letra.
        const ahora = performance.now();
        const seguido = escribiendo && ahora - ultimaLetra < 1500;
        ultimaLetra = escribiendo ? ahora : 0;
        const eran = h.acordes.join(" ");
        const bemoles = usaBemoles(h.tono);
        cambiarTexto(escribirCancion(transponerLineas(vistas, -corrido(), bemoles)), { conHistoria: !seguido });
        $("cn-deshacer").disabled = !historia.length;
        if (h.acordes.join(" ") !== eran) dibujarDiagramas();
      },
    });
  }
  async function comoTexto() {
    const esta = h;
    const n = corrido();
    const visto = transponerTexto(h.texto, n, usaBemoles(tonoVisto()));
    const r = await editarTexto({ ...h, texto: visto });
    if (!r || h !== esta || !vivo) return;
    const { texto: nuevo, ...resto } = r;
    Object.assign(h, resto);
    if (nuevo !== visto || corrido() !== n) cambiarTexto(comoSuena(nuevo, -corrido()));
    guardar();
    const seguia = editando;
    dibujarCancion();
    if (seguia) editar(true);
  }

  // ---------- La tablatura, al lado ----------
  const tablaturasDe = (x) => (x?.id ? tablaturas.filter((y) => y.hoja === x.id) : []);
  function pintarTablatura() {
    const suyas = tablaturasDe(h);
    const ver = ajustes.tablatura && suyas.length > 0;
    $("cn-visor").hidden = !ver;
    $("cn-tablatura").setAttribute("aria-pressed", String(ver));
    $("cn-tablatura").classList.toggle("encendido", ver);
    visor.poner(ver ? suyas : [], ajustes.cual?.[h.id]);
    revisarDeslizador(); // la letra cambió de ancho
  }
  const agregarTablatura = () => {
    const libres = tablaturas.filter((x) => x.hoja !== h.id);
    return [
      { texto: "Pegar tablatura…", icono: iconos.letra, accion: () => traerTablatura(() => pegarTablatura({ titulo: h.titulo })) },
      { texto: "Abrir Guitar Pro…", icono: iconos.coleccion, accion: () => traerTablatura(abrirGuitarPro) },
      ...(libres.length ? [{ texto: "Elegir una de Tablaturas…", icono: iconos.enlace, accion: () => elegirTablatura(libres) }] : []),
    ];
  };
  function menuTablatura(boton) {
    const r = boton.getBoundingClientRect();
    menuContextual({ clientX: r.left, clientY: r.bottom + 6 }, agregarTablatura());
  }
  const opcionesTablatura = (x) => [
    { texto: "Editar en Tablaturas", icono: iconos.editar, accion: () => abrirTablatura(x.id) },
    { texto: "Quitar de esta canción", icono: iconos.quitar, accion: () => enlazarTablatura(x, 0) },
    "-",
    ...agregarTablatura(),
  ];
  async function traerTablatura(abrirla) {
    const esta = h;
    const nueva = await abrirla();
    if (nueva) await enlazarTablatura(nueva, esta);
  }
  async function elegirTablatura(libres) {
    const esta = h;
    const x = await elegirDeLista({
      titulo: "De Tablaturas", busca: "Tablatura",
      filas: libres.map((y) => ({ valor: y, nombre: y.titulo, detalle: [INSTRUMENTOS.find((i) => i.id === y.instrumento)?.nombre, datos.hojas.find((z) => z.id === y.hoja)?.titulo].filter(Boolean).join(" · ") })),
    });
    if (!x) return;
    const otra = x.hoja && datos.hojas.find((z) => z.id === x.hoja);
    if (otra && !(await preguntar({ titulo: `«${x.titulo}» ya es de «${otra.titulo}»`, texto: `Se quitará de ahí y quedará en «${esta.titulo}».`, boton: "Pasarla" }))) return;
    await enlazarTablatura(x, esta);
  }
  // Guarda una tablatura con su canción (0 = ninguna). Una canción recién agregada espera su id.
  async function enlazarTablatura(x, hoja) {
    const antes = x.hoja;
    try {
      if (hoja && !hoja.id) await guardando;
      x.hoja = hoja ? hoja.id : 0;
      x.id = await llamar("musica.Servicio.GuardarTablatura", x);
    } catch (e) { x.hoja = antes; return avisar(`No se pudo guardar: ${e?.message || e}`); }
    if (!tablaturas.includes(x)) tablaturas.push(x);
    if (hoja) { ajustes.tablatura = true; ajustes.cual = { ...ajustes.cual, [hoja.id]: x.id }; recordar(); }
    if (vivo && h) pintarTablatura();
  }

  // ---------- Con la música ----------
  const suenaEsta = () => Boolean(h?.cancionId && reproductor.actual?.id === h.cancionId);
  async function tocarCancion() {
    if (suenaEsta()) return reproductor.alternar();
    const esta = h;
    const c = (await llamar("musica.Servicio.TodasLasCanciones").catch(() => [])).find((x) => x.id === esta.cancionId);
    if (c) reproductor.reproducir([c], 0);
    else confirmar($("cn-tocar"), "Esa canción ya no está en la Colección");
  }
  function pintarTocar() {
    const b = $("cn-tocar");
    if (!b) return;
    const si = suenaEsta() && reproductor.sonando;
    b.title = si ? "Pausa" : "Reproducir";
    b.innerHTML = `${si ? iconos.pausa : iconos.reproducir}<span>${si ? "Pausa" : "Reproducir"}</span>`;
  }
  let sigueHasta = 0; // mientras Martin la mueve a mano, no se sigue
  function seguirCancion() {
    const zona = $("cn-hoja");
    if (!zona || editando) return;
    const { linea, acorde } = suenaEsta() ? lugarEn(guion, (reproductor.motor.actual || 0) + 0.15) : { linea: -1, acorde: null };
    marcarAcorde(zona, acorde);
    const p = marcarLinea(zona, linea);
    // Si la línea quedó fuera de la vista, la hoja la sigue; salvo que la mueva Martin o «Deslizar».
    if (!p || deslizador.andando || performance.now() < sigueHasta || !reproductor.sonando) return;
    const caja = zona.getBoundingClientRect(), r = p.getBoundingClientRect();
    if (r.top < caja.top || r.bottom > caja.bottom - r.height) zona.scrollTo({ top: p.offsetTop - zona.clientHeight * 0.25, behavior: "smooth" });
  }
  // Corre solo la fila de diagramas: scrollIntoView movía la página entera en una ventana baja.
  function diagramaALaVista(b) {
    const fila = $("cn-diagramas");
    const c = fila.getBoundingClientRect(), r = b.getBoundingClientRect();
    if (r.left < c.left) fila.scrollLeft -= c.left - r.left;
    else if (r.right > c.right) fila.scrollLeft += r.right - c.right;
  }
  // El diagrama del acorde que suena se marca (la postura, con el tono y la cejilla de la hoja).
  function seguirAcorde() {
    const suena = suenaEsta() && acordeActual.nombre ? leerAcorde(transponer(acordeActual.nombre, corrido())) : null;
    // El mismo acorde; si la hoja no lo tiene igual, el más parecido: suena G7 y la hoja dice G.
    const diagramas = [...caja.querySelectorAll("[data-diagrama]")].map((b) => ({ b, a: suena && leerAcorde(b.dataset.diagrama) }));
    const menor = (tipo) => /^m(?!aj)/.test(tipo);
    const deLaRaiz = diagramas.filter(({ a }) => a && a.raiz === suena.raiz);
    const iguales = deLaRaiz.filter(({ a }) => a.tipo === suena.tipo);
    const marcados = iguales.length ? iguales : deLaRaiz.filter(({ a }) => menor(a.tipo) === menor(suena.tipo));
    diagramas.forEach(({ b }) => {
      const si = marcados.some((x) => x.b === b);
      if (si && !b.classList.contains("suena")) diagramaALaVista(b);
      b.classList.toggle("suena", si);
    });
  }
  acordeActual.addEventListener("acorde", seguirAcorde);
  // Lo que evita que se pause el tiempo de ensayo: la letra avanzando o esta canción sonando.
  tiempoEnsayo.mientras = () => Boolean(deslizador?.andando || visor?.activo || escenarioAvanza() || (suenaEsta() && reproductor.sonando));
  const alCambiarCancion = () => { pintarTocar(); if (suenaEsta()) calzarTiempos(); else seguirCancion(); };
  reproductor.addEventListener("cambio", alCambiarCancion);
  reproductor.addEventListener("estado", pintarTocar);
  reproductor.addEventListener("tiempo", seguirCancion);

  // ---------- Tamaño: la pantalla se llena justa, y cada lado se desplaza solo ----------
  const pantalla = llenarPantalla($("cn"), () => revisarDeslizador());

  // ---------- Partir ----------
  async function cargar() {
    const r = await llamar("musica.Servicio.Cancionero").catch(() => null);
    if (!r) return;
    datos = r;
    tablaturas = (await llamar("musica.Servicio.Tablaturas").catch(() => null)) || [];
    if (ajustes.grupo !== "todas" && !datos.cancioneros.some((g) => g.id === ajustes.grupo)) ajustes.grupo = "todas";
  }
  (async () => {
    dibujarCancion();
    pantalla.medir();
    await cargar();
    if (!vivo) return;
    dibujarLista();
    const pedida = tomarPedida();
    if (pedida?.hoja) return abrir(datos.hojas.find((x) => x.id === pedida.hoja) || datos.hojas[0] || null);
    if (pedida) return agregarDeColeccion(pedida);
    const abierta = datos.hojas.find((x) => x.id === ajustes.abierta) || datos.hojas[0];
    if (abierta) abrir(abierta);
  })();

  return () => {
    if (reloj) guardarYa();
    vivo = false;
    deslizador?.parar();
    visor?.soltar();
    pantalla.soltar();
    editor?.cerrar();
    reproductor.removeEventListener("cambio", alCambiarCancion);
    reproductor.removeEventListener("estado", pintarTocar);
    reproductor.removeEventListener("tiempo", seguirCancion);
    acordeActual.removeEventListener("acorde", seguirAcorde);
    dejarDeEscuchar?.();
    callarAcorde();
    caja.innerHTML = "";
  };
}
