// Ensayo › Tablaturas (v0.11): escribir y escuchar tablaturas.
//   - ensayo/tablatura.js: la tablatura, el cursor, escribir, deshacer y los tiempos
//   - ensayo/tablatura-hoja.js: el dibujo puesto en la página (sale de tablatura-dibujo.js)
//   - ensayo/tablatura-pegar.js y paginas/tablaturas-ventanas.js: pegar una escrita como texto
//   - ensayo/tablatura-sonido.js: tocarla
//
// La lista y la cabecera son las del Cancionero (css/cancionero.css). Con el foco en la hoja se
// escribe con el teclado (alTeclear, más abajo); las teclas están también en teclado/ayuda.js.
//
// Todo se guarda solo, un momento después de cada cambio. Se recuerda en localStorage:
//   tablaturas { lista: ¿se ve?, abierta: id, metronomo, entrada }
// La velocidad, el tramo y la repetición son de la sesión: al abrir otra tablatura parten de cero.
import { iconos } from "../iconos.js";
import { texto } from "../formato.js";
import { llamar } from "../go.js";
import { avisar, menuContextual, pedirTexto, preguntar } from "../aviso.js";
import { INSTRUMENTOS, afinacionesDe, leerPlantillas, resumen } from "../ensayo/afinaciones.js";
import { COMPASES, limitar } from "../ensayo/metronomo.js";
import { tocarNota } from "../ensayo/cuerda.js";
import { leerAjustes as ajustesMetronomo, nivelesDe } from "../ensayo/metronomo-ajustes.js";
import { DURACIONES, NOMBRES, Editor, entradaDe, eventoEn, guionDe, mismoLugar } from "../ensayo/tablatura.js";
import { notaSvg, silencioSvg, yCuerda } from "../ensayo/tablatura-dibujo.js";
import { HojaTablatura } from "../ensayo/tablatura-hoja.js";
import { leerPegada } from "../ensayo/tablatura-pegar.js";
import { Toque } from "../ensayo/tablatura-sonido.js";
import { llenarPantalla } from "../ensayo/llenar-pantalla.js";
import { tiempoEnsayo } from "../ensayo/tiempo-ensayo.js";
import { salidaDeMusica } from "../ensayo/salida-musica.js";
import { abrirHoja } from "../ensayo/abrir-cancionero.js";
import { pegarTablatura } from "./tablaturas-ventanas.js";
import { elegirHoja } from "./cancionero-ventanas.js";

const ESPERA_GUARDAR = 500;
const VELOCIDAD = { min: 25, max: 150, paso: 5 }; // por ciento del tempo
const nombreInstrumento = (id) => INSTRUMENTOS.find((i) => i.id === id)?.nombre || "";
const laDeReferencia = () => Number(localStorage.getItem("afinador.la")) || 440;

const html = () => `
  <div class="cancionero" id="tb">
    <aside class="panel cn-lista" aria-label="Tablaturas">
      <div class="cn-fila-buscar">
        <label class="buscador">${iconos.buscar}<input type="search" id="tb-buscar" placeholder="Tablatura" aria-label="Buscar tablatura" autocomplete="off" spellcheck="false"></label>
        <button class="boton-redondo" id="tb-guardar-lista" title="Guardar la lista" aria-label="Guardar la lista">${iconos.volver}</button>
      </div>
      <div class="cn-canciones" id="tb-lista"></div>
      <button class="boton principal con-icono" id="tb-nueva" style="justify-content:center">${iconos.mas}Nueva tablatura</button>
    </aside>
    <section class="cn-cancion" id="tb-zona"></section>
  </div>`;

function leerAjustes() {
  const fabrica = { lista: true, abierta: 0, metronomo: false, entrada: false };
  try { return { ...fabrica, ...JSON.parse(localStorage.getItem("tablaturas") || "{}") }; } catch { return fabrica; }
}

export function activarTablaturas(caja) {
  caja.innerHTML = html();
  const $ = (id) => caja.querySelector(`#${id}`);
  const ajustes = leerAjustes();
  const recordar = () => localStorage.setItem("tablaturas", JSON.stringify(ajustes));
  let todas = [];
  let t = null;        // la abierta, como se guarda
  let ed = null;       // su Editor
  let hoja = null;     // su dibujo (HojaTablatura)
  let canciones = [];  // las del Cancionero, para enlazar
  let vivo = true;
  // Practicar
  let velocidad = 100;
  let repetir = false;
  let tramo = null;        // { de, a }: compases, incluidos
  let ancla = 0, extremo = 0; // desde y hasta dónde se eligió: el tramo puede crecer hacia atrás
  let arrastra = null;     // el compás donde empezó a arrastrar el mouse
  let relojVelocidad = 0;

  const toque = new Toque(salidaDeMusica());
  tiempoEnsayo.mientras = () => toque.activo; // sonando, no se pausa el tiempo de ensayo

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
    const esta = t;
    const datos = { ...esta }; // como está ahora: puede cambiar mientras se guarda lo anterior
    guardando = guardando.then(async () => {
      esta.id = await llamar("musica.Servicio.GuardarTablatura", { ...datos, id: esta.id });
    }).catch((e) => avisar(`No se pudo guardar: ${e?.message || e}`));
    return guardando;
  }

  // ---------- Lista ----------
  function dibujarLista() {
    const busca = $("tb-buscar").value.trim().toLowerCase();
    const lista = todas.filter((x) => x.titulo.toLowerCase().includes(busca));
    $("tb-lista").innerHTML = lista.map((x) => `
      <div class="cn-fila${x === t ? " elegida" : ""}" data-tablatura="${x.id}">
        <div class="cn-textos"><div>${texto(x.titulo)}</div><div class="apagado">${nombreInstrumento(x.instrumento)}</div></div>
      </div>`).join("") || `<p class="apagado vacio">${todas.length ? "Ninguna calza." : "Sin tablaturas todavía."}</p>`;
    caja.querySelectorAll("[data-tablatura]").forEach((f) => {
      const x = todas.find((y) => y.id === Number(f.dataset.tablatura));
      f.onclick = () => abrir(x);
      f.oncontextmenu = (e) => menuContextual(e, opcionesDe(x));
    });
  }
  $("tb-buscar").oninput = dibujarLista;
  const ordenar = () => todas.sort((a, b) => a.titulo.localeCompare(b.titulo, "es"));

  function mostrarLista(si) {
    ajustes.lista = si;
    recordar();
    pintarLista();
    $(si ? "tb-buscar" : "tb-sacar-lista")?.focus();
  }
  function pintarLista() {
    $("tb").classList.toggle("sin-lista", !ajustes.lista);
    $("tb-sacar-lista").hidden = ajustes.lista;
  }
  $("tb-guardar-lista").onclick = () => mostrarLista(false);

  const opcionesDe = (x) => [
    { texto: "Cambiar el nombre…", icono: iconos.editar, accion: () => renombrar(x) },
    { texto: "Borrar", icono: iconos.borrar, accion: () => borrar(x) },
  ];
  async function renombrar(x) {
    const titulo = await pedirTexto({ titulo: "Nombre de la tablatura", valor: x.titulo });
    if (!titulo || !vivo) return;
    if (x !== t) abrir(x);
    x.titulo = titulo;
    $("tb-titulo").textContent = titulo;
    ordenar();
    dibujarLista();
    guardar();
  }
  async function borrar(x) {
    if (!(await preguntar({ titulo: `¿Borrar «${x.titulo}»?`, texto: "No se puede deshacer.", boton: "Borrar", peligro: true }))) return;
    if (x === t) { clearTimeout(reloj); reloj = 0; }
    await guardando;
    await llamar("musica.Servicio.BorrarTablatura", x.id);
    todas = todas.filter((y) => y !== x);
    if (!vivo) return;
    if (x === t) { t = null; abrir(todas[0] || null); } else dibujarLista();
  }

  $("tb-nueva").onclick = (e) => {
    e.stopPropagation();
    const r = e.currentTarget.getBoundingClientRect();
    menuContextual({ clientX: r.left, clientY: r.top - 200 }, [
      ...INSTRUMENTOS.map((i) => ({ texto: i.nombre, icono: iconos.nota, accion: () => crear(i.id) })),
      "-",
      { texto: "Pegar tablatura…", icono: iconos.letra, accion: async () => { const nueva = await pegarTablatura(); if (nueva) agregar(nueva); } },
    ]);
  };
  async function crear(instrumento) {
    const titulo = await pedirTexto({ titulo: "Nueva tablatura", boton: "Crear" });
    if (!titulo || !vivo) return;
    const [a] = afinacionesDe(instrumento); // la estándar
    await agregar({ id: 0, titulo, instrumento, afinacion: a.nombre, cuerdas: a.cuerdas, compas: "4/4", bpm: 90, contenido: "[]", hoja: 0 });
  }
  async function agregar(nueva) {
    try { nueva.id = await llamar("musica.Servicio.GuardarTablatura", nueva); } catch (e) { return avisar(`No se pudo crear: ${e?.message || e}`); }
    todas.push(nueva);
    ordenar();
    if (!vivo) return;
    abrir(nueva);
    $("tb-hoja").focus();
  }

  // ---------- La tablatura abierta ----------
  function abrir(x) {
    if (reloj) guardarYa();
    if (t) parar();
    if (x !== t) { velocidad = 100; repetir = false; tramo = null; }
    guion = null;
    t = x;
    ed = t && new Editor(t);
    if (t) { ajustes.abierta = t.id; recordar(); }
    tiempoEnsayo.hoja = t?.hoja || 0; // cuenta también para «Las más ensayadas»
    dibujarLista();
    dibujarZona();
  }

  const subtitulo = () => `${nombreInstrumento(t.instrumento)} · ${resumen({ cuerdas: t.cuerdas, bemoles: afinacionActual()?.bemoles })}`;
  const plantillas = () => leerPlantillas(localStorage.getItem("afinador.plantillas"));
  const afinacionActual = () => afinacionesDe(t.instrumento, plantillas()).find((a) => a.nombre === t.afinacion);

  function dibujarZona() {
    const sacar = `<button class="boton-redondo" id="tb-sacar-lista" title="Mostrar la lista" aria-label="Mostrar la lista" hidden>${iconos.lista}</button>`;
    $("tb-zona").innerHTML = !t ? `<div class="cn-cabecera">${sacar}</div>` : `
      <div class="cn-cabecera">
        ${sacar}
        <div class="cn-titulo"><h3 id="tb-titulo">${texto(t.titulo)}</h3><span class="apagado" id="tb-subtitulo"></span></div>
        <span class="espacio"></span>
        <span class="apagado mono" id="tb-donde"></span>
        <button class="boton-herramienta tb-cancion" id="tb-cancion" title="Canción del Cancionero"></button>
        <button class="boton-redondo" id="tb-deshacer" title="Deshacer" aria-label="Deshacer">${iconos.restablecer}</button>
        <button class="boton-redondo tb-rehacer" id="tb-rehacer" title="Rehacer" aria-label="Rehacer">${iconos.restablecer}</button>
        <button class="boton-redondo" id="tb-opciones" title="Más" aria-label="Más opciones">⋯</button>
      </div>
      <div class="tb-herramientas">
        <div class="opciones" role="group" aria-label="Duración">
          ${DURACIONES.map((d) => `<button data-duracion="${d}" title="${NOMBRES[d]}" aria-label="${NOMBRES[d]}">${notaSvg(d)}</button>`).join("")}
        </div>
        <div class="opciones" role="group" aria-label="Ritmo">
          <button id="tb-puntillo" title="Puntillo" aria-label="Puntillo">${notaSvg(4)}.</button>
          <button id="tb-tresillo" title="Tresillo" aria-label="Tresillo">${notaSvg(8)}3</button>
          <button id="tb-silencio" title="Silencio" aria-label="Silencio">${silencioSvg}</button>
        </div>
        <button class="boton-herramienta" id="tb-compas" title="Compás"></button>
        <button class="boton-herramienta" id="tb-afinacion" title="Afinación"></button>
        <button class="boton-herramienta" id="tb-mas-compas" title="Agregar un compás">${iconos.mas}<span>Compás</span></button>
        <button class="boton-redondo" id="tb-menos-compas" title="Borrar el compás" aria-label="Borrar el compás">${iconos.borrar}</button>
      </div>
      <div class="panel tb-hoja" id="tb-hoja" tabindex="0" role="application" aria-label="Hoja de la tablatura">
        <div class="tb-papel" id="tb-papel"><div id="tb-tramo"></div><div class="tb-cursor" id="tb-cursor"></div></div>
      </div>
      <div class="tb-pie">
        <button class="boton-redondo acento" id="tb-escuchar"></button>
        <div class="cn-paso" role="group" aria-label="Tempo">
          <span class="apagado">♩ =</span>
          <button class="boton-redondo" id="tb-bpm-menos" aria-label="Bajar el tempo">−</button>
          <input class="tb-bpm" id="tb-bpm" type="text" inputmode="numeric" maxlength="3" value="${t.bpm}" aria-label="Tempo" autocomplete="off">
          <button class="boton-redondo" id="tb-bpm-mas" aria-label="Subir el tempo">+</button>
        </div>
        <div class="cn-paso" role="group" aria-label="Velocidad">
          <span class="apagado">Velocidad</span>
          <button class="boton-redondo" id="tb-velocidad-menos" aria-label="Más lento">−</button>
          <button class="mono cn-valor" id="tb-velocidad" title="Volver a 100 %"></button>
          <button class="boton-redondo" id="tb-velocidad-mas" aria-label="Más rápido">+</button>
        </div>
        <button class="boton-herramienta" id="tb-repetir" title="Repetir">${iconos.repetir}<span>Repetir</span></button>
        <button class="boton-herramienta" id="tb-metronomo" title="Metrónomo">${iconos.metronomo}<span>Metrónomo</span></button>
        <button class="boton-herramienta" id="tb-entrada" title="Cuenta de entrada">${iconos.entrada}<span>Entrada</span></button>
      </div>`;
    $("tb-sacar-lista").onclick = () => mostrarLista(true);
    pintarLista();
    hoja = t && new HojaTablatura($("tb-papel"));
    if (!t) return;
    pintarCancion();

    // Con el mouse, el foco vuelve a la hoja para seguir escribiendo; con el teclado se queda.
    const boton = (id, hacer) => { $(id).onclick = (e) => { hacer(e); if (e.detail) $("tb-hoja").focus({ preventScroll: true }); }; };
    boton("tb-deshacer", () => cambio(ed.deshacer()));
    boton("tb-rehacer", () => cambio(ed.rehacer()));
    boton("tb-puntillo", () => cambio(ed.ponerDuracion({ p: !ed.duracion.p })));
    boton("tb-tresillo", () => cambio(ed.ponerDuracion({ t: !ed.duracion.t })));
    boton("tb-silencio", () => cambio(ed.silencio()));
    boton("tb-mas-compas", () => cambio(ed.agregarCompas()));
    boton("tb-menos-compas", () => cambio(ed.borrarCompas()));
    boton("tb-escuchar", escuchar);
    boton("tb-repetir", () => alternar("repetir"));
    boton("tb-metronomo", () => alternar("metronomo"));
    boton("tb-entrada", () => alternar("entrada"));
    boton("tb-velocidad", () => ponerVelocidad(100));
    boton("tb-velocidad-menos", () => ponerVelocidad(velocidad - VELOCIDAD.paso));
    boton("tb-velocidad-mas", () => ponerVelocidad(velocidad + VELOCIDAD.paso));
    caja.querySelectorAll("[data-duracion]").forEach((b) => {
      b.onclick = (e) => { cambio(ed.ponerDuracion({ d: Number(b.dataset.duracion) })); if (e.detail) $("tb-hoja").focus({ preventScroll: true }); };
    });
    const desplegar = (id, opciones) => {
      $(id).onclick = (e) => {
        e.stopPropagation();
        const r = e.currentTarget.getBoundingClientRect();
        menuContextual({ clientX: r.left, clientY: r.bottom + 6 }, opciones());
      };
    };
    desplegar("tb-opciones", () => opcionesDe(t));
    desplegar("tb-compas", () => COMPASES.map((c) => ({ texto: c.id, marca: c.id === t.compas, accion: () => cambio(ed.ponerCompas(c.id)) })));
    desplegar("tb-afinacion", () => afinacionesDe(t.instrumento, plantillas()).map((a) => ({
      texto: a.nombre, detalle: resumen(a), marca: a.nombre === t.afinacion,
      accion: () => {
        const fuera = ed.ponerAfinacion(a);
        cambio(true);
        if (fuera) avisar(fuera === 1 ? "Una nota quedó sin cuerda" : `${fuera} notas quedaron sin cuerda`);
      },
    })));

    const ponerBpm = (v) => { t.bpm = limitar(v); $("tb-bpm").value = t.bpm; guardar(); retocar(); };
    $("tb-bpm-menos").onclick = () => ponerBpm(t.bpm - 1);
    $("tb-bpm-mas").onclick = () => ponerBpm(t.bpm + 1);
    const campo = $("tb-bpm");
    campo.onfocus = () => campo.select();
    campo.onchange = () => ponerBpm(parseInt(campo.value, 10) || t.bpm);
    campo.onkeydown = (e) => {
      if (e.key !== "Enter" && e.key !== "Escape") return;
      e.preventDefault();
      if (e.key === "Escape") campo.value = t.bpm;
      $("tb-hoja").focus();
    };

    $("tb-hoja").onkeydown = alTeclear;
    // Un clic pone el cursor; arrastrar, o Mayús + clic, elige los compases que se repiten.
    const zona = $("tb-hoja");
    zona.addEventListener("paste", pegarAqui);
    let eligio = false;
    zona.onpointerdown = (e) => {
      const p = e.button ? null : hoja.puntoDe(e);
      if (!p) return;
      if (e.shiftKey) { e.preventDefault(); zona.focus({ preventScroll: true }); return tramoHasta(tramo ? ancla : ed.cursor.m, p.m); }
      ed.ir(p.m, p.b, p.c);
      pintarCursor();
      arrastra = p.m;
      eligio = false;
      zona.setPointerCapture(e.pointerId);
    };
    zona.onpointermove = (e) => {
      if (arrastra === null) return;
      const p = hoja.puntoDe(e);
      if (!p || (!eligio && p.m === arrastra)) return;
      eligio = true;
      tramoHasta(arrastra, p.m);
    };
    zona.onpointerup = () => {
      if (arrastra === null) return;
      const m = arrastra;
      arrastra = null;
      if (eligio) return retocar();
      const fuera = tramo && (m < tramo.de || m > tramo.a);
      if (fuera) ponerTramo(null);
      if (toque.activo && !tramo) tocar(); // sigue desde donde se hizo clic
    };
    zona.onpointercancel = () => { arrastra = null; };
    pantalla.medir();
    dibujarHoja();
    pintarBoton();
    pintarPractica();
  }

  // Después de cada cambio del Editor: guardar y dibujar.
  function cambio(si) {
    if (si) {
      parar();
      Object.assign(t, { contenido: ed.contenido, compas: ed.compas, cuerdas: ed.cuerdas, afinacion: ed.afinacion });
      guardar();
      dibujarHoja();
    } else pintarCursor();
  }

  // ---------- Dibujar ----------
  function dibujarHoja() {
    hoja.dibujar(ed);
    if (tramo) { // se borraron compases
      const n = ed.compases.length - 1;
      tramo = { de: Math.min(tramo.de, n), a: Math.min(tramo.a, n) };
      [ancla, extremo] = [Math.min(ancla, n), Math.min(extremo, n)];
      pintarPractica();
    }
    pintarTramo();
    $("tb-subtitulo").textContent = subtitulo();
    $("tb-compas").innerHTML = `<span class="mono">${t.compas}</span>${iconos.abajo}`;
    $("tb-afinacion").innerHTML = `<span>${texto(t.afinacion)}</span>${iconos.abajo}`;
    pintarCursor();
  }
  function pintarCursor() {
    const { m, b, c } = ed.cursor;
    const el = $("tb-cursor");
    hoja.poner(el, m, b, yCuerda(c, ed.cuerdas.length));
    if (!toque.activo) el.scrollIntoView({ block: "nearest" });
    caja.querySelectorAll("[data-duracion]").forEach((x) => x.setAttribute("aria-pressed", String(Number(x.dataset.duracion) === ed.duracion.d)));
    $("tb-puntillo").setAttribute("aria-pressed", String(ed.duracion.p));
    $("tb-tresillo").setAttribute("aria-pressed", String(ed.duracion.t));
    $("tb-silencio").setAttribute("aria-pressed", String(Boolean(ed.pulso && !ed.pulso.n.length)));
    $("tb-deshacer").disabled = !ed.puedeDeshacer;
    $("tb-rehacer").disabled = !ed.puedeRehacer;
    if (!toque.activo) pintarDonde();
  }

  // ---------- La canción del Cancionero ----------
  function pintarCancion() {
    const c = canciones.find((x) => x.id === t.hoja);
    $("tb-cancion").innerHTML = `${iconos.enlace}<span>${c ? texto(c.titulo) : "Enlazar canción"}</span>`;
    $("tb-cancion").onclick = (e) => {
      if (!c) return enlazar();
      e.stopPropagation();
      const r = e.currentTarget.getBoundingClientRect();
      menuContextual({ clientX: r.left, clientY: r.bottom + 6 }, [
        { texto: "Ver en el Cancionero", icono: iconos.letra, accion: () => verEnCancionero(c.id) },
        { texto: "Enlazar con otra…", icono: iconos.enlace, accion: enlazar },
        { texto: "Quitar el enlace", icono: iconos.quitar, accion: () => ponerCancion(0) },
      ]);
    };
  }
  async function enlazar() {
    if (!canciones.length) return avisar("El Cancionero está vacío");
    const esta = t;
    const c = await elegirHoja(canciones);
    if (c && vivo && t === esta) ponerCancion(c.id);
  }
  function ponerCancion(id) {
    t.hoja = tiempoEnsayo.hoja = id;
    guardar();
    pintarCancion();
  }
  function verEnCancionero(id) {
    let a = {};
    try { a = JSON.parse(localStorage.getItem("cancionero") || "{}"); } catch { /* de fábrica */ }
    localStorage.setItem("cancionero", JSON.stringify({ ...a, tablatura: true, cual: { ...a.cual, [id]: t.id } }));
    abrirHoja(id);
  }

  // Ctrl + V en la hoja: agrega lo pegado después del compás del cursor.
  function pegarAqui(e) {
    const pegado = e.clipboardData?.getData("text/plain");
    if (!pegado?.trim()) return;
    e.preventDefault();
    const leida = leerPegada(pegado, { compas: ed.compas });
    if (!leida) return avisar("Eso no parece una tablatura");
    if (leida.cuerdas !== ed.cuerdas.length) return avisar(`Esa tablatura es de ${leida.cuerdas} cuerdas`);
    cambio(ed.insertarCompases(leida.compases));
    avisar(leida.compases.length === 1 ? "Un compás pegado" : `${leida.compases.length} compases pegados`);
  }

  // ---------- Teclado: con el foco en la hoja ----------
  const FLECHAS = { ArrowLeft: "izquierda", ArrowRight: "derecha", ArrowUp: "arriba", ArrowDown: "abajo", Home: "inicio", End: "fin" };
  const TECLAS = {
    "+": () => cambio(ed.pasarDuracion(1)),
    "-": () => cambio(ed.pasarDuracion(-1)),
    ".": () => cambio(ed.ponerDuracion({ p: !ed.duracion.p })),
    t: () => cambio(ed.ponerDuracion({ t: !ed.duracion.t })),
    r: () => cambio(ed.silencio()),
    Delete: () => cambio(ed.borrarNota()),
    Backspace: () => cambio(ed.borrarPulso()),
    Insert: () => cambio(ed.insertarPulso()),
    Enter: () => cambio(ed.agregarCompas()),
    " ": () => escuchar(),
    l: () => alternar("repetir"),
    m: () => alternar("metronomo"),
    e: () => alternar("entrada"),
    Escape: () => { if (toque.activo) parar(); else if (tramo) ponerTramo(null); else $("tb-escuchar").focus(); },
  };
  function alTeclear(e) {
    if (e.altKey || e.metaKey) return;
    const letra = e.key.length === 1 ? e.key.toLowerCase() : e.key;
    let hacer = null;
    if (e.ctrlKey) {
      if (letra === "z") hacer = () => cambio(e.shiftKey ? ed.rehacer() : ed.deshacer());
      else if (letra === "y") hacer = () => cambio(ed.rehacer());
    } else if (FLECHAS[e.key]) {
      if (e.shiftKey) { // en el resto de la app adelantan la música
        if (e.key === "ArrowLeft" || e.key === "ArrowRight") { e.preventDefault(); extenderTramo(e.key === "ArrowRight" ? 1 : -1); }
        return;
      }
      hacer = () => { if (toque.activo) parar(); cambio(ed.mover(FLECHAS[e.key])); };
    } else if (/^\d$/.test(e.key)) hacer = () => {
      if (e.repeat) return;
      cambio(ed.escribirCifra(Number(e.key)));
      const n = ed.pulso?.n.find((x) => x[0] === ed.cursor.c);
      if (n) tocarNota(ed.cuerdas[n[0]] + n[1], { la: laDeReferencia(), segundos: 1.2 }).catch(() => {});
    };
    else hacer = TECLAS[letra];
    if (!hacer) return; // las demás siguen a teclado/atajos.js
    e.preventDefault();
    if (e.repeat && [" ", "Enter", "t", "r", ".", "l", "m", "e"].includes(letra)) return;
    hacer();
  }

  // ---------- Escuchar y practicar ----------
  let guion = null; // el que suena
  let cuadro = 0;
  let va = -1;      // el evento que suena
  function pintarBoton() {
    const b = $("tb-escuchar");
    if (!b) return;
    b.innerHTML = toque.activo ? iconos.pausa : iconos.reproducir;
    b.title = toque.activo ? "Detener" : "Escuchar";
    b.setAttribute("aria-label", b.title);
  }
  function parar() {
    toque.detener();
    dejarDeSeguir();
  }
  function dejarDeSeguir() {
    cancelAnimationFrame(cuadro);
    va = -1;
    if (!t || !hoja || !$("tb-hoja")) return;
    hoja.marcar();
    pintarBoton();
    pintarDonde();
  }
  toque.alTerminar = dejarDeSeguir;
  const escuchar = () => (toque.activo ? parar() : tocar({ conEntrada: ajustes.entrada }));

  // El tempo de la tablatura por la velocidad. Los acentos, el sonido y el volumen de los golpes
  // son los del Metrónomo.
  const alaVelocidad = () => (t.bpm * velocidad) / 100;
  function armarGuion() {
    const niveles = nivelesDe({ ...ajustesMetronomo(), compas: ed.compas });
    return guionDe({ ...t, compases: ed.compases, bpm: alaVelocidad() }, { tramo, repetir, niveles });
  }
  // Parte al principio del tramo o, sin tramo, donde está el cursor; si después no hay nada
  // escrito, desde el principio.
  function tocar({ conEntrada = false } = {}) {
    const nuevo = armarGuion();
    if (!nuevo.eventos.length) { parar(); return avisar(tramo ? "Ese tramo está vacío" : "Todavía no hay nada escrito"); }
    const { m, b } = ed.cursor;
    const desde = tramo ? 0 : nuevo.eventos.find((e) => e.m > m || (e.m === m && e.b >= b))?.s || 0;
    sonar(nuevo, () => desde, conEntrada);
  }
  // Cambió la velocidad, el tramo, la repetición o el metrónomo: sigue por donde va.
  function retocar() {
    if (!toque.activo) return;
    const antes = guion;
    const segundo = toque.lugar?.segundo;
    if (segundo == null) return tocar({ conEntrada: ajustes.entrada }); // estaba contando
    const nuevo = armarGuion();
    if (!nuevo.eventos.length) return parar();
    sonar(nuevo, () => mismoLugar(antes, nuevo, toque.lugar?.segundo ?? segundo), false);
  }
  function sonar(nuevo, desde, conEntrada) {
    const { sonido, volumen } = ajustesMetronomo();
    toque.tocar(nuevo, {
      desde, repetir, la: laDeReferencia(),
      metronomo: ajustes.metronomo ? { sonido, volumen } : null,
      entrada: conEntrada ? entradaDe({ compas: ed.compas, bpm: alaVelocidad() }) : null,
      conEntrada: { sonido, volumen },
      alSonar: () => { guion = nuevo; va = -1; },
    }).catch((e) => { dejarDeSeguir(); avisar(`No se pudo tocar: ${e.message}`); });
    guion ||= nuevo;
    pintarBoton();
    cancelAnimationFrame(cuadro);
    seguir();
  }
  // La línea sale del reloj del propio audio: no se puede separar de lo que suena.
  function seguir() {
    if (!toque.activo) return;
    toque.seguirVolumen();
    const lugar = toque.lugar;
    if (lugar && lugar.segundo === null) {
      const n = Math.floor(lugar.entrada / entradaDe({ compas: ed.compas, bpm: alaVelocidad() }).pulso) + 1;
      pintarDonde(`Entrada: ${n}`);
    }
    const i = lugar && lugar.segundo !== null ? eventoEn(guion.eventos, lugar.segundo + 0.01) : -1;
    if (i !== va && i >= 0) {
      va = i;
      const { m, b } = guion.eventos[i];
      hoja.marcar(m, b);
      pintarDonde(`Compás ${m + 1} de ${ed.compases.length}`);
    }
    cuadro = requestAnimationFrame(seguir);
  }
  function pintarDonde(que = `Compás ${ed.cursor.m + 1} de ${ed.compases.length}`) {
    const el = $("tb-donde");
    if (el.textContent !== que) el.textContent = que;
  }

  function ponerVelocidad(v) {
    velocidad = Math.min(VELOCIDAD.max, Math.max(VELOCIDAD.min, v));
    pintarPractica();
    // Al apretar − varias veces seguidas se arma un solo audio.
    clearTimeout(relojVelocidad);
    relojVelocidad = setTimeout(() => { if (vivo && t) retocar(); }, 150);
  }
  function alternar(que) {
    if (que === "repetir") repetir = !repetir;
    else { ajustes[que] = !ajustes[que]; recordar(); }
    pintarPractica();
    if (que !== "entrada") retocar(); // la entrada vale para la próxima vez
  }
  // Elegir un tramo lo deja repitiendo; quitarlo, no.
  function ponerTramo(nuevo) {
    if (nuevo?.de === tramo?.de && nuevo?.a === tramo?.a) return;
    if (!nuevo !== !tramo) repetir = Boolean(nuevo);
    tramo = nuevo;
    pintarPractica();
    pintarTramo();
    if (!arrastra) retocar();
  }
  // Mayús + flecha: el primero es el compás del cursor, y desde ahí crece o se achica.
  function extenderTramo(paso) {
    if (!tramo) { ancla = extremo = ed.cursor.m; } else extremo = Math.max(0, Math.min(ed.compases.length - 1, extremo + paso));
    ponerTramo({ de: Math.min(ancla, extremo), a: Math.max(ancla, extremo) });
    if (!toque.activo) $("tb-tramo").children[extremo < ancla ? 0 : $("tb-tramo").children.length - 1]?.scrollIntoView({ block: "nearest" });
  }
  function tramoHasta(desde, hasta) {
    ancla = desde;
    extremo = hasta;
    ponerTramo({ de: Math.min(desde, hasta), a: Math.max(desde, hasta) });
  }
  // Una banda por cada fila que toca.
  function pintarTramo() {
    const { alto, filas } = hoja;
    $("tb-tramo").innerHTML = !tramo ? "" : filas.map((fila, f) => {
      const dentro = fila.filter((c) => c.m >= tramo.de && c.m <= tramo.a);
      if (!dentro.length) return "";
      const x = dentro[0].x, fin = dentro.at(-1).x + dentro.at(-1).ancho;
      return `<div style="left:${x}px;top:${f * alto}px;width:${fin - x}px;height:${alto - 6}px"></div>`;
    }).join("");
  }
  function pintarPractica() {
    $("tb-velocidad").textContent = `${velocidad} %`;
    const encender = (id, si) => { $(id).setAttribute("aria-pressed", String(si)); $(id).classList.toggle("encendido", si); };
    encender("tb-repetir", repetir);
    encender("tb-metronomo", ajustes.metronomo);
    encender("tb-entrada", ajustes.entrada);
    $("tb-repetir").querySelector("span").textContent = !tramo ? "Repetir" : tramo.de === tramo.a ? `Compás ${tramo.de + 1}` : `Compases ${tramo.de + 1} a ${tramo.a + 1}`;
  }

  // ---------- Partir ----------
  const pantalla = llenarPantalla($("tb"));
  // La hoja también cambia de ancho al guardar o mostrar la lista. Se dibuja en el cuadro
  // siguiente: hacerlo dentro del aviso cambia tamaños y el navegador lo cuenta como error.
  let porDibujar = 0;
  const vigia = new ResizeObserver(() => {
    cancelAnimationFrame(porDibujar);
    porDibujar = requestAnimationFrame(() => { if (vivo && t && hoja.cambioElAncho) dibujarHoja(); });
  });
  vigia.observe($("tb-zona"));
  (async () => {
    dibujarZona();
    pantalla.medir();
    todas = (await llamar("musica.Servicio.Tablaturas").catch((e) => { avisar(`No se pudieron leer las tablaturas: ${e?.message || e}`); return []; })) || [];
    canciones = (await llamar("musica.Servicio.Cancionero").catch(() => null))?.hojas || [];
    if (!vivo) return;
    abrir(todas.find((x) => x.id === ajustes.abierta) || todas[0] || null);
  })();

  return () => {
    if (reloj) guardarYa();
    vivo = false;
    clearTimeout(relojVelocidad);
    parar();
    vigia.disconnect();
    pantalla.soltar();
    caja.innerHTML = "";
  };
}
