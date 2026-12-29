// Ensayo › Tablaturas (v0.11): escribir y escuchar tablaturas.
//   - ensayo/tablatura.js: la tablatura, el cursor, escribir, deshacer y los tiempos
//   - ensayo/tablatura-hoja.js: el dibujo puesto en la página (sale de tablatura-dibujo.js)
//   - ensayo/tablatura-pegar.js y paginas/tablaturas-ventanas.js: pegar una escrita como texto
//   - practica-tablatura.js: escucharla y practicar
//
// La lista y la cabecera son las del Cancionero (css/cancionero.css). Con el foco en la hoja se
// escribe con el teclado (alTeclear, más abajo); las teclas están también en teclado/ayuda.js.
//
// Todo se guarda solo, un momento después de cada cambio. Lo que se recuerda está en
// ensayo/tablatura-ajustes.js.
import { iconos } from "../iconos.js";
import { texto } from "../formato.js";
import { llamar } from "../go.js";
import { avisar, menuContextual, menuEn, pedirTexto, preguntar } from "../aviso.js";
import { INSTRUMENTOS, afinacionesDe, leerPlantillas, resumen } from "../ensayo/afinaciones.js";
import { COMPASES, limitar } from "../ensayo/metronomo.js";
import { MAX_VECES } from "../ensayo/tablatura-estructura.js";
import { transponer, transponerTono, usaBemoles } from "../ensayo/cancion.js";
import { tocarAcorde, tocarNota } from "../ensayo/cuerda.js";
import { DURACIONES, NOMBRES, Editor, leerTecnica } from "../ensayo/tablatura.js";
import { bendSvg, entradaSvg, ligadoSvg, notaSvg, rasgueoSvg, silencioSvg, slideSvg, unirSvg, vibratoSvg, yCuerda } from "../ensayo/tablatura-dibujo.js";
import { HojaTablatura, aLaVista } from "../ensayo/tablatura-hoja.js";
import { leerPegada } from "../ensayo/tablatura-pegar.js";
import { leerAjustes, subeLaCejilla } from "../ensayo/tablatura-ajustes.js";
import { Practica, htmlPractica } from "./practica-tablatura.js";
import { llenarPantalla } from "../ensayo/llenar-pantalla.js";
import { tiempoEnsayo } from "../ensayo/tiempo-ensayo.js";
import { abrirHoja } from "../ensayo/abrir-cancionero.js";
import { abrirGuitarPro, elegirPostura, pegarTablatura } from "./tablaturas-ventanas.js";
import { elegirHoja } from "./cancionero-ventanas.js";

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
  let practica = null; // escuchar, velocidad, tramo y metrónomo (practica-tablatura.js)
  tiempoEnsayo.mientras = () => Boolean(practica?.activo); // sonando, no se pausa el tiempo de ensayo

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
    menuContextual({ clientX: r.left, clientY: r.top - 240 }, [
      ...INSTRUMENTOS.map((i) => ({ texto: i.nombre, icono: iconos.nota, accion: () => crear(i.id) })),
      "-",
      { texto: "Pegar tablatura…", icono: iconos.letra, accion: async () => { const nueva = await pegarTablatura(); if (nueva) agregar(nueva); } },
      { texto: "Abrir Guitar Pro…", icono: iconos.coleccion, accion: async () => { const nueva = await abrirGuitarPro(); if (nueva) agregar(nueva); } },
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
    practica?.soltar();
    practica = null;
    t = x;
    ed = t && new Editor(t);
    if (t) { ajustes.abierta = t.id; recordar(); }
    tiempoEnsayo.hoja = t?.hoja || 0; // cuenta también para «Las más ensayadas»
    dibujarLista();
    dibujarZona();
  }

  const cancion = () => canciones.find((x) => x.id === t.hoja);
  const sube = () => subeLaCejilla(t, cancion());
  const subtitulo = () => [nombreInstrumento(t.instrumento), resumen({ cuerdas: t.cuerdas, bemoles: afinacionActual()?.bemoles }), sube() ? `Cejilla ${sube()}` : ""].filter(Boolean).join(" · ");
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
        <div class="opciones" role="group" aria-label="Técnica">
          <button data-tecnica="h" title="Ligado (H)" aria-label="Ligado">${ligadoSvg}</button>
          <button data-tecnica="s" title="Slide (S)" aria-label="Slide">${slideSvg}</button>
          <button data-tecnica="e" title="Entrar deslizando (Mayús + S)" aria-label="Entrar deslizando">${entradaSvg}</button>
          <button id="tb-bend" title="Bend (B)" aria-label="Bend">${bendSvg}</button>
          <button data-tecnica="v" title="Vibrato (V)" aria-label="Vibrato">${vibratoSvg}</button>
        </div>
        <div class="opciones" role="group" aria-label="Mano derecha">
          <button data-tecnica="m" class="tb-letras" title="Palm mute (P)" aria-label="Palm mute">PM</button>
          <button data-tecnica="x" title="Apagada (X)" aria-label="Apagada">×</button>
          <button data-tecnica="d" class="tb-letras" title="Dejar sonar (D)" aria-label="Dejar sonar">sonar</button>
          <button id="tb-unir" title="Unir con el pulso anterior (U)" aria-label="Unir con el pulso anterior">${unirSvg}</button>
          <button data-rasgueo="b" title="Rasgueo hacia abajo (Mayús + ↓)" aria-label="Rasgueo hacia abajo">${rasgueoSvg("b")}</button>
          <button data-rasgueo="s" title="Rasgueo hacia arriba (Mayús + ↑)" aria-label="Rasgueo hacia arriba">${rasgueoSvg("s")}</button>
        </div>
        <div class="tb-grupo">
        <button class="boton-herramienta" id="tb-compas" title="Compás"></button>
        <button class="boton-herramienta" id="tb-afinacion" title="Afinación"></button>
        <button class="boton-redondo" id="tb-acorde" title="Acorde (A)" aria-label="Acorde">${iconos.acordes}</button>
        <button class="boton-redondo" id="tb-estructura" title="Partes, repeticiones y tempo (C)" aria-label="Partes, repeticiones y tempo">${iconos.estructura}</button>
        <button class="boton-herramienta" id="tb-mas-compas" title="Agregar un compás">${iconos.mas}<span>Compás</span></button>
        <button class="boton-redondo" id="tb-menos-compas" title="Borrar el compás" aria-label="Borrar el compás">${iconos.borrar}</button>
        </div>
      </div>
      <div class="panel tb-hoja" id="tb-hoja" tabindex="0" role="application" aria-label="Hoja de la tablatura">
        <div class="tb-papel" id="tb-papel"><div class="tb-cursor" id="tb-cursor"></div></div>
      </div>
      <div class="tb-pie">
        <button class="boton-redondo acento" id="tb-escuchar"></button>
        <div class="cn-paso" role="group" aria-label="Tempo">
          <span class="apagado">♩ =</span>
          <button class="boton-redondo" id="tb-bpm-menos" aria-label="Bajar el tempo">−</button>
          <input class="tb-bpm" id="tb-bpm" type="text" inputmode="numeric" maxlength="3" value="${t.bpm}" aria-label="Tempo" autocomplete="off">
          <button class="boton-redondo" id="tb-bpm-mas" aria-label="Subir el tempo">+</button>
        </div>
        ${htmlPractica("tb-")}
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
    boton("tb-unir", unir);
    $("tb-acorde").onclick = acorde;
    caja.querySelectorAll("[data-rasgueo]").forEach((b) => {
      b.onclick = (e) => { rasguear(b.dataset.rasgueo); if (e.detail) $("tb-hoja").focus({ preventScroll: true }); };
    });
    boton("tb-mas-compas", () => cambio(ed.agregarCompas()));
    boton("tb-menos-compas", () => cambio(ed.borrarCompas()));
    caja.querySelectorAll("[data-duracion]").forEach((b) => {
      b.onclick = (e) => { cambio(ed.ponerDuracion({ d: Number(b.dataset.duracion) })); if (e.detail) $("tb-hoja").focus({ preventScroll: true }); };
    });
    caja.querySelectorAll("[data-tecnica]").forEach((b) => {
      b.onclick = (e) => { tecnica(b.dataset.tecnica); if (e.detail) $("tb-hoja").focus({ preventScroll: true }); };
    });
    const desplegar = (id, opciones) => {
      $(id).onclick = (e) => {
        e.stopPropagation();
        const r = e.currentTarget.getBoundingClientRect();
        menuContextual({ clientX: r.left, clientY: r.bottom + 6 }, opciones());
      };
    };
    desplegar("tb-opciones", () => opcionesDe(t));
    desplegar("tb-bend", () => {
      const { bend = 0, vuelta = false } = leerTecnica(ed.nota?.[2]) || {};
      return [
        ...[[1, "½ tono"], [2, "1 tono"], [3, "1½ tonos"]].map(([n, nombre]) => ({ texto: nombre, marca: bend === n, accion: () => tecnica(() => ed.ponerBend(bend === n ? 0 : n)) })),
        "-",
        { texto: "Con vuelta", marca: vuelta, accion: () => tecnica(() => ed.alternarVuelta()) },
      ];
    });
    desplegar("tb-compas", () => COMPASES.map((c) => ({ texto: c.id, marca: c.id === ed.compasEn(ed.cursor.m), accion: () => ponerCompas(c.id) })));
    desplegar("tb-estructura", menuEstructura);
    desplegar("tb-afinacion", () => afinacionesDe(t.instrumento, plantillas()).map((a) => ({
      texto: a.nombre, detalle: resumen(a), marca: a.nombre === t.afinacion,
      accion: () => {
        const fuera = ed.ponerAfinacion(a);
        cambio(true);
        if (fuera) avisar(fuera === 1 ? "Una nota quedó sin cuerda" : `${fuera} notas quedaron sin cuerda`);
      },
    })));

    const ponerBpm = (v) => { t.bpm = limitar(v); $("tb-bpm").value = t.bpm; guardar(); practica.retocar(); };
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
    $("tb-hoja").addEventListener("paste", pegarAqui);
    practica = new Practica({
      pre: "tb-", raiz: caja, t, ed, hoja, zona: $("tb-hoja"), papel: $("tb-papel"), ajustes, recordar,
      cejilla: sube, donde: pintarDonde, alPoner: pintarCursor,
    });
    pantalla.medir();
    dibujarHoja();
  }

  // que: la letra de una técnica, o una función que cambia la nota.
  function tecnica(que) {
    // La mano derecha va en todo el pulso o, si hay un tramo elegido, en todo el tramo.
    if (que === "m" || que === "d") {
      if (!ed.alternarMarca(que, practica.tramo)) avisar(practica.tramo ? "Ese tramo no tiene notas" : "Pon el cursor sobre una nota");
      else cambio(true);
      return;
    }
    if (que === "x") return cambio(ed.alternarApagada()); // también sin nota
    if (!ed.nota) return avisar("Pon el cursor sobre una nota");
    cambio(typeof que === "function" ? que() : ed.alternarTecnica(que));
  }

  function unir() {
    if (ed.unirConAnterior()) cambio(true); else avisar("No hay una nota antes que pueda seguir sonando");
  }

  // ---------- Acordes y rasgueo ----------
  async function acorde() {
    const esta = t;
    const usados = new Map(); // por nombre y forma: el mismo Am puede estar en dos partes del mástil
    for (const p of ed.compases.flatMap((c) => c.pulsos)) {
      if (!p.a || !p.n.length) continue;
      const trastes = ed.cuerdas.map((_, c) => p.n.find((n) => n[0] === c)?.[1] ?? -1);
      usados.set(`${p.a} ${trastes}`, { nombre: p.a, trastes });
    }
    // Los de la canción enlazada, como se pisan ahí: con su tono y su cejilla.
    const h = cancion();
    const corre = h ? h.transporte - h.cejilla : 0;
    const bemoles = h && usaBemoles(transponerTono(h.tono, corre));
    const deLaCancion = [...new Set((h?.acordes || []).map((a) => transponer(a, corre, bemoles)))].slice(0, 16);
    const r = await elegirPostura({ cuerdas: ed.cuerdas, nombre: ed.pulso?.a, trastes: ed.trastes, usados: [...usados.values()].slice(0, 16), deLaCancion });
    if (!vivo || t !== esta) return;
    $("tb-hoja").focus({ preventScroll: true });
    if (!r) return;
    cambio(ed.ponerAcorde(r.nombre, r.trastes));
    if (r.trastes) tocarAcorde(ed.trastes.flatMap((f, c) => (f < 0 ? [] : [ed.cuerdas[c] + f + sube()])), { la: laDeReferencia(), segundos: 2 }).catch(() => {});
  }
  function rasguear(hacia) {
    if (ed.rasguear(hacia, practica.tramo)) cambio(true);
    else avisar("El rasgueo necesita más de una nota");
  }

  // Después de cada cambio del Editor: guardar y dibujar.
  function cambio(si) {
    if (si) {
      practica.parar();
      Object.assign(t, { contenido: ed.contenido, compas: ed.compas, cuerdas: ed.cuerdas, afinacion: ed.afinacion });
      guardar();
      dibujarHoja();
    } else pintarCursor();
    // Al elegir en un menú con el mouse, el foco se pierde con él: vuelve a la hoja, para seguir escribiendo.
    if (document.activeElement === document.body) $("tb-hoja").focus({ preventScroll: true });
  }

  // ---------- Dibujar ----------
  function dibujarHoja() {
    hoja.dibujar(ed);
    practica.alDibujar();
    $("tb-subtitulo").textContent = subtitulo();
    $("tb-afinacion").innerHTML = `<span>${texto(t.afinacion)}</span>${iconos.abajo}`;
    pintarCursor();
  }
  function pintarCursor() {
    const { m, b, c } = ed.cursor;
    const el = $("tb-cursor");
    hoja.poner(el, m, b, yCuerda(c, ed.cuerdas.length));
    if (!practica.activo) aLaVista(el, 90);
    const compas = ed.compasEn(m);
    if ($("tb-compas").textContent !== compas) $("tb-compas").innerHTML = `<span class="mono">${compas}</span>${iconos.abajo}`;
    caja.querySelectorAll("[data-duracion]").forEach((x) => x.setAttribute("aria-pressed", String(Number(x.dataset.duracion) === ed.duracion.d)));
    $("tb-puntillo").setAttribute("aria-pressed", String(ed.duracion.p));
    $("tb-tresillo").setAttribute("aria-pressed", String(ed.duracion.t));
    $("tb-silencio").setAttribute("aria-pressed", String(Boolean(ed.pulso && !ed.pulso.n.length)));
    caja.querySelectorAll("[data-tecnica]").forEach((x) => x.setAttribute("aria-pressed", String(Boolean(ed.nota?.[2]?.includes(x.dataset.tecnica)))));
    caja.querySelectorAll("[data-rasgueo]").forEach((x) => x.setAttribute("aria-pressed", String(ed.pulso?.r === x.dataset.rasgueo)));
    $("tb-unir").setAttribute("aria-pressed", String(Boolean(ed.nota) && ed.vieneUnida()));
    $("tb-bend").setAttribute("aria-pressed", String(Boolean(leerTecnica(ed.nota?.[2])?.bend)));
    $("tb-deshacer").disabled = !ed.puedeDeshacer;
    $("tb-rehacer").disabled = !ed.puedeRehacer;
    if (!practica.activo) pintarDonde();
  }

  // ---------- Partes, repeticiones, compás y tempo ----------
  const PARTES = ["Intro", "Verso", "Precoro", "Coro", "Puente", "Solo", "Final"];
  const estructura = (cambios) => cambio(ed.ponerEstructura(cambios));
  function ponerCompas(compas) {
    const { m } = ed.cursor;
    if (!ed.ponerCompas(compas)) return;
    cambio(true);
    if (m) avisar(`${compas} desde el compás ${m + 1}`);
  }
  // Lo que se elige vale para el compás del cursor. Cada opción con más de un valor abre otro menú.
  function menuEstructura() {
    const { parte = "", abre, cierra, casilla = [], bpm } = ed.estructura;
    const { tramo } = practica;
    const veces = (hacer, actual) => [2, 3, 4, 8].map((n) => ({ texto: `${n} veces`, marca: actual === n, accion: () => hacer(n) }));
    return [
      { texto: "Parte", icono: iconos.letra, detalle: parte, accion: (donde) => menuEn(donde, [
        ...PARTES.map((p) => ({ texto: p, marca: p === parte, accion: () => estructura({ parte: p }) })),
        { texto: "Otra…", accion: async () => { const p = await pedirTexto({ titulo: "Nombre de la parte", valor: parte }); if (p && vivo) estructura({ parte: p }); } },
        ...(parte ? ["-", { texto: "Quitar", icono: iconos.quitar, accion: () => estructura({ parte: "" }) }] : []),
      ]) },
      "-",
      ...(tramo ? [{ texto: "Repetir los elegidos", icono: iconos.repetir, detalle: `${tramo.de + 1} a ${tramo.a + 1}`, accion: (donde) => menuEn(donde, veces((n) => cambio(ed.repetirTramo(tramo, n)))) }] : []),
      { texto: "Empieza repetición", icono: iconos.repetir, marca: abre, accion: () => estructura({ abre: !abre }) },
      { texto: "Termina repetición", icono: iconos.repetir, detalle: cierra ? `×${cierra}` : "", accion: (donde) => menuEn(donde, [
        ...veces((n) => estructura({ cierra: n }), cierra),
        { texto: "Otras veces…", accion: async () => {
          const n = parseInt(await pedirTexto({ titulo: "¿Cuántas veces se toca?", valor: String(cierra || "") }), 10);
          if (!n || !vivo) return;
          if (n >= 2 && n <= MAX_VECES) estructura({ cierra: n }); else avisar(`De 2 a ${MAX_VECES} veces`);
        } },
        ...(cierra ? ["-", { texto: "Quitar", icono: iconos.quitar, accion: () => estructura({ cierra: 0 }) }] : []),
      ]) },
      { texto: "Solo en la vuelta", icono: iconos.siguiente, detalle: casilla.join(", "), accion: (donde) => menuEn(donde, [
        ...[1, 2, 3, 4].map((n) => ({ texto: `${n}ª`, marca: casilla.includes(n), accion: () => estructura({ casilla: casilla.includes(n) ? casilla.filter((x) => x !== n) : [...casilla, n] }) })),
        ...(casilla.length ? ["-", { texto: "En todas", icono: iconos.quitar, accion: () => estructura({ casilla: [] }) }] : []),
      ]) },
      "-",
      { texto: "Tempo desde aquí…", icono: iconos.metronomo, detalle: bpm ? `♩ = ${bpm}` : "", accion: async () => {
        const n = parseInt(await pedirTexto({ titulo: `Tempo desde el compás ${ed.cursor.m + 1}`, valor: String(bpm || t.bpm) }), 10);
        if (n && vivo) estructura({ bpm: limitar(n) });
      } },
      ...(bpm ? [{ texto: "Quitar el cambio de tempo", icono: iconos.quitar, accion: () => estructura({ bpm: 0 }) }] : []),
    ];
  }

  // ---------- La canción del Cancionero ----------
  function pintarCancion() {
    const c = cancion();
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
    $("tb-subtitulo").textContent = subtitulo();
    practica.retocar(); // puede traer otra cejilla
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
    const leida = leerPegada(pegado, { compas: ed.compasEn(ed.cursor.m) });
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
    h: () => tecnica("h"),
    s: () => tecnica("s"),
    b: () => tecnica(() => ed.pasarBend()),
    v: () => tecnica("v"),
    p: () => tecnica("m"),
    x: () => tecnica("x"),
    d: () => tecnica("d"),
    u: () => unir(),
    c: () => $("tb-estructura").click(),
    a: () => acorde(),
    ",": () => cambio(ed.repetirPulso()),
    "Mayús+s": () => tecnica("e"),
    "Mayús+b": () => tecnica(() => ed.alternarVuelta()),
    Delete: () => cambio(ed.borrarNota()),
    Backspace: () => cambio(ed.borrarPulso()),
    Insert: () => cambio(ed.insertarPulso()),
    Enter: () => cambio(ed.agregarCompas()),
    " ": () => practica.escuchar(),
    l: () => practica.alternar("repetir"),
    m: () => practica.alternar("metronomo"),
    e: () => practica.alternar("entrada"),
    Escape: () => { if (practica.activo) practica.parar(); else if (practica.hayTramo) practica.quitarTramo(); else $("tb-escuchar").focus(); },
  };
  function alTeclear(e) {
    if (e.altKey || e.metaKey) return;
    const minuscula = e.key.length === 1 ? e.key.toLowerCase() : e.key;
    const letra = e.shiftKey && !e.ctrlKey && TECLAS[`Mayús+${minuscula}`] ? `Mayús+${minuscula}` : minuscula;
    let hacer = null;
    if (e.ctrlKey) {
      if (letra === "z") hacer = () => cambio(e.shiftKey ? ed.rehacer() : ed.deshacer());
      else if (letra === "y") hacer = () => cambio(ed.rehacer());
      else if (letra === "a") hacer = () => practica.elegirTodo();
    } else if (FLECHAS[e.key]) {
      if (e.shiftKey) { // en el resto de la app adelantan la música
        if (e.key === "ArrowLeft" || e.key === "ArrowRight") { e.preventDefault(); practica.extenderTramo(e.key === "ArrowRight" ? 1 : -1); }
        if (e.key === "ArrowUp" || e.key === "ArrowDown") { e.preventDefault(); if (!e.repeat) rasguear(e.key === "ArrowDown" ? "b" : "s"); }
        return;
      }
      hacer = () => { if (practica.activo) practica.parar(); cambio(ed.mover(FLECHAS[e.key])); };
    } else if (/^\d$/.test(e.key)) hacer = () => {
      if (e.repeat) return;
      cambio(ed.escribirCifra(Number(e.key)));
      const n = ed.nota;
      if (n) tocarNota(ed.cuerdas[n[0]] + n[1] + sube(), { la: laDeReferencia(), segundos: 1.2 }).catch(() => {});
    };
    else hacer = TECLAS[letra];
    if (!hacer) return; // las demás siguen a teclado/atajos.js
    e.preventDefault();
    if (e.repeat && [" ", "Enter", "t", "r", ".", "l", "m", "e", "h", "s", "b", "v", "p", "x", "d", "u", "c", "a", "Mayús+s", "Mayús+b"].includes(letra)) return;
    hacer();
  }

  // Dónde va: lo que suena o, detenida, el cursor.
  function pintarDonde(que) { $("tb-donde").textContent = que || `Compás ${ed.cursor.m + 1} de ${ed.compases.length}`; }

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
    practica?.soltar();
    vigia.disconnect();
    pantalla.soltar();
    caja.innerHTML = "";
  };
}
