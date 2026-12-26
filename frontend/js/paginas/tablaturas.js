// Ensayo › Tablaturas (v0.11): escribir y escuchar tablaturas.
//   - ensayo/tablatura.js: la tablatura, el cursor, escribir, deshacer y los tiempos
//   - ensayo/tablatura-dibujo.js: dónde va cada cosa y su dibujo
//   - ensayo/tablatura-sonido.js: tocarla
//
// La lista y la cabecera son las del Cancionero (css/cancionero.css). Con el foco en la hoja se
// escribe con el teclado (alTeclear, más abajo); las teclas están también en teclado/ayuda.js.
//
// Todo se guarda solo, un momento después de cada cambio. Se recuerda en localStorage:
//   tablaturas { lista: ¿se ve?, abierta: id }
import { iconos } from "../iconos.js";
import { texto } from "../formato.js";
import { llamar } from "../go.js";
import { avisar, menuContextual, pedirTexto, preguntar } from "../aviso.js";
import { INSTRUMENTOS, afinacionesDe, leerPlantillas, resumen } from "../ensayo/afinaciones.js";
import { COMPASES, limitar } from "../ensayo/metronomo.js";
import { tocarNota } from "../ensayo/cuerda.js";
import { DURACIONES, NOMBRES, Editor, eventoEn, guionDe } from "../ensayo/tablatura.js";
import { ENTRE, altoFila, disponer, lugarDe, notaSvg, pulsoEn, silencioSvg, svgFila, yCuerda } from "../ensayo/tablatura-dibujo.js";
import { Toque } from "../ensayo/tablatura-sonido.js";
import { llenarPantalla } from "../ensayo/llenar-pantalla.js";
import { tiempoEnsayo } from "../ensayo/tiempo-ensayo.js";
import { reproductor } from "../motor-audio/reproductor.js";

const ESPERA_GUARDAR = 500;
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
  try { return { lista: true, abierta: 0, ...JSON.parse(localStorage.getItem("tablaturas") || "{}") }; } catch { return { lista: true, abierta: 0 }; }
}

export function activarTablaturas(caja) {
  caja.innerHTML = html();
  const $ = (id) => caja.querySelector(`#${id}`);
  const ajustes = leerAjustes();
  const recordar = () => localStorage.setItem("tablaturas", JSON.stringify(ajustes));
  let todas = [];
  let t = null;        // la abierta, como se guarda
  let ed = null;       // su Editor
  let filas = [];      // de disponer()
  let dibujadas = [];  // el SVG de cada fila, para no repetir las que no cambian
  let ancho = 0;
  let vivo = true;

  const motor = reproductor.motor;
  const toque = new Toque({ // la misma salida que el Metrónomo
    dispositivo: () => motor.salida || "",
    volumen: () => motor.nivel ** 2,
    porMotor: () => (motor.remoto ? (crear) => motor.tocarSonido(crear) : null),
    alParar: () => { if (!motor.sonando) motor.remoto?.vaciar(); },
  });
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
    menuContextual({ clientX: r.left, clientY: r.top - 146 }, INSTRUMENTOS.map((i) => ({ texto: i.nombre, icono: iconos.nota, accion: () => crear(i.id) })));
  };
  async function crear(instrumento) {
    const titulo = await pedirTexto({ titulo: "Nueva tablatura", boton: "Crear" });
    if (!titulo || !vivo) return;
    const [a] = afinacionesDe(instrumento); // la estándar
    const nueva = { id: 0, titulo, instrumento, afinacion: a.nombre, cuerdas: a.cuerdas, compas: "4/4", bpm: 90, contenido: "[]" };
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
    toque.detener();
    t = x;
    ed = t && new Editor(t);
    if (t) { ajustes.abierta = t.id; recordar(); }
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
        <div class="tb-papel" id="tb-papel"><div id="tb-filas"></div><div class="tb-suena" id="tb-suena" hidden></div><div class="tb-cursor" id="tb-cursor"></div></div>
      </div>
      <div class="tb-pie">
        <button class="boton-redondo acento" id="tb-escuchar"></button>
        <div class="cn-paso" role="group" aria-label="Tempo">
          <span class="apagado">♩ =</span>
          <button class="boton-redondo" id="tb-bpm-menos" aria-label="Bajar el tempo">−</button>
          <input class="tb-bpm" id="tb-bpm" type="text" inputmode="numeric" maxlength="3" value="${t.bpm}" aria-label="Tempo" autocomplete="off">
          <button class="boton-redondo" id="tb-bpm-mas" aria-label="Subir el tempo">+</button>
        </div>
        <span class="espacio"></span>
        <span class="apagado mono" id="tb-donde"></span>
      </div>`;
    $("tb-sacar-lista").onclick = () => mostrarLista(true);
    pintarLista();
    if (!t) return;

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

    const ponerBpm = (v) => { t.bpm = limitar(v); $("tb-bpm").value = t.bpm; parar(); guardar(); };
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
    $("tb-hoja").onpointerdown = (e) => {
      const papel = $("tb-papel").getBoundingClientRect();
      const alto = altoFila(ed.cuerdas.length);
      const y = e.clientY - papel.top;
      const f = Math.floor(y / alto);
      if (e.button || y < 0 || !filas[f]) return;
      const p = pulsoEn(filas[f], e.clientX - papel.left, y - f * alto, ed.cuerdas.length);
      ed.ir(p.m, p.b, p.c);
      if (toque.activo) tocarDesdeCursor(); else pintarCursor();
    };
    ancho = 0;
    pantalla.medir();
    dibujarHoja();
    pintarBoton();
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
    const papel = $("tb-papel");
    ancho = papel.clientWidth;
    filas = disponer(ed, ancho);
    const zona = $("tb-filas");
    if (!zona.children.length) dibujadas = [];
    filas.forEach((fila, i) => {
      const svg = svgFila(ed, fila, ancho);
      if (svg === dibujadas[i]) return;
      dibujadas[i] = svg;
      if (!zona.children[i]) zona.append(document.createElement("div"));
      zona.children[i].style.height = `${altoFila(ed.cuerdas.length)}px`;
      zona.children[i].innerHTML = svg;
    });
    while (zona.children.length > filas.length) zona.lastChild.remove();
    dibujadas.length = filas.length;
    $("tb-subtitulo").textContent = subtitulo();
    $("tb-compas").innerHTML = `<span class="mono">${t.compas}</span>${iconos.abajo}`;
    $("tb-afinacion").innerHTML = `<span>${texto(t.afinacion)}</span>${iconos.abajo}`;
    pintarCursor();
  }
  const poner = (el, m, b, y) => {
    const l = lugarDe(filas, m, b);
    if (l) el.style.transform = `translate(${l.x}px, ${l.fila * altoFila(ed.cuerdas.length) + y}px)`;
  };
  function pintarCursor() {
    const { m, b, c } = ed.cursor;
    const el = $("tb-cursor");
    poner(el, m, b, yCuerda(c, ed.cuerdas.length));
    if (!toque.activo) el.scrollIntoView({ block: "nearest" });
    caja.querySelectorAll("[data-duracion]").forEach((x) => x.setAttribute("aria-pressed", String(Number(x.dataset.duracion) === ed.duracion.d)));
    $("tb-puntillo").setAttribute("aria-pressed", String(ed.duracion.p));
    $("tb-tresillo").setAttribute("aria-pressed", String(ed.duracion.t));
    $("tb-silencio").setAttribute("aria-pressed", String(Boolean(ed.pulso && !ed.pulso.n.length)));
    $("tb-deshacer").disabled = !ed.puedeDeshacer;
    $("tb-rehacer").disabled = !ed.puedeRehacer;
    $("tb-donde").textContent = `Compás ${m + 1} de ${ed.compases.length}`;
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
    Escape: () => { if (toque.activo) parar(); else $("tb-escuchar").focus(); },
  };
  function alTeclear(e) {
    if (e.altKey || e.metaKey) return;
    const letra = e.key.length === 1 ? e.key.toLowerCase() : e.key;
    let hacer = null;
    if (e.ctrlKey) {
      if (letra === "z") hacer = () => cambio(e.shiftKey ? ed.rehacer() : ed.deshacer());
      else if (letra === "y") hacer = () => cambio(ed.rehacer());
    } else if (FLECHAS[e.key]) {
      if (e.shiftKey) return; // Mayús + ← → adelantan la música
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
    if (e.repeat && [" ", "Enter", "t", "r", "."].includes(letra)) return;
    hacer();
  }

  // ---------- Escuchar ----------
  let guion = { eventos: [], total: 0 };
  let cuadro = 0;
  let va = -1; // el evento que suena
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
    if ($("tb-suena")) $("tb-suena").hidden = true;
    pintarBoton();
  }
  toque.alTerminar = dejarDeSeguir;
  const escuchar = () => (toque.activo ? parar() : tocarDesdeCursor());
  // Parte donde está el cursor; si después no hay nada escrito, desde el principio.
  function tocarDesdeCursor() {
    parar();
    guion = guionDe({ ...t, compases: ed.compases });
    if (!guion.eventos.length) return;
    const { m, b } = ed.cursor;
    const desde = guion.eventos.find((e) => e.m > m || (e.m === m && e.b >= b))?.s || 0;
    toque.tocar(guion, desde, laDeReferencia()).catch((e) => { dejarDeSeguir(); avisar(`No se pudo tocar: ${e.message}`); });
    pintarBoton();
    seguir();
  }
  // La línea sale del reloj del propio audio: no se puede separar de lo que suena.
  function seguir() {
    if (!toque.activo) return;
    toque.seguirVolumen();
    const s = toque.segundo;
    const i = s === null ? -1 : eventoEn(guion.eventos, s + 0.01);
    if (i !== va && i >= 0) {
      va = i;
      const { m, b } = guion.eventos[i];
      const el = $("tb-suena");
      el.style.height = `${(ed.cuerdas.length - 1) * ENTRE + 16}px`;
      poner(el, m, b, yCuerda(ed.cuerdas.length - 1, ed.cuerdas.length) - 8);
      el.hidden = false;
      el.scrollIntoView({ block: "nearest" });
    }
    cuadro = requestAnimationFrame(seguir);
  }

  // ---------- Partir ----------
  const pantalla = llenarPantalla($("tb"));
  // La hoja también cambia de ancho al guardar o mostrar la lista. Se dibuja en el cuadro
  // siguiente: hacerlo dentro del aviso cambia tamaños y el navegador lo cuenta como error.
  let porDibujar = 0;
  const vigia = new ResizeObserver(() => {
    cancelAnimationFrame(porDibujar);
    porDibujar = requestAnimationFrame(() => { if (vivo && t && $("tb-papel").clientWidth !== ancho) dibujarHoja(); });
  });
  vigia.observe($("tb-zona"));
  (async () => {
    dibujarZona();
    pantalla.medir();
    todas = (await llamar("musica.Servicio.Tablaturas").catch((e) => { avisar(`No se pudieron leer las tablaturas: ${e?.message || e}`); return []; })) || [];
    if (!vivo) return;
    abrir(todas.find((x) => x.id === ajustes.abierta) || todas[0] || null);
  })();

  return () => {
    if (reloj) guardarYa();
    vivo = false;
    parar();
    vigia.disconnect();
    pantalla.soltar();
    caja.innerHTML = "";
  };
}
