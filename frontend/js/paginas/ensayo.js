// Ensayo (v0.9): herramientas para tocar. Pestañas Afinador | Metrónomo | Acordes |
// Cancionero | Tablaturas. La dirección #/musica/ensayo/<pestaña> abre una en particular;
// sin pestaña se abre la última usada.
//
// Metrónomo (etapa 2, 0.8.8): su pantalla está en paginas/metronomo.js.
//
// Afinador (etapa 1, 0.8.1):
//   - ensayo/afinaciones.js: notas, catálogo de afinaciones y plantillas propias
//   - ensayo/deteccion.js: encontrar la nota en lo que entra por el micrófono
//   - ensayo/microfono.js: abrir el micrófono y leer ~25 veces por segundo
//   - ensayo/cuerda.js: nota de referencia con sonido de cuerda pulsada
// Lo que se recuerda (localStorage): afinador.instrumento, afinador.afinacion.<instrumento>,
// afinador.la, afinador.micro, afinador.plantillas, ensayo.pestana.
import { iconos } from "../iconos.js";
import { texto } from "../formato.js";
import { avisar, confirmar, menuContextual, preguntar } from "../aviso.js";
import {
  INSTRUMENTOS, afinacionesDe, leerPlantillas, resumen, nombreNota, nombreCompleto, octava,
  rango, cuerdaMasCercana, centsHasta, indicacion, TOLERANCIA, frecuencia,
} from "../ensayo/afinaciones.js";
import { Escucha, listarMicrofonos } from "../ensayo/microfono.js";
import { Suavizador } from "../ensayo/deteccion.js";
import { tocarNota, ponerSalida } from "../ensayo/cuerda.js";
import { activarMetronomo } from "./metronomo.js";
import { reproductor } from "../motor-audio/reproductor.js";

// La nota de referencia suena en la salida y con el volumen de la música; si la música
// está en un parlante de red, va por el motor (ver ensayo/cuerda.js).
ponerSalida({
  dispositivo: () => reproductor.motor.salida || "",
  volumen: () => reproductor.motor.nivel ** 2,
  porMotor: () => (reproductor.motor.remoto ? (crear, retraso) => reproductor.motor.tocarSonido(crear, retraso) : null),
});

const PESTANAS = [
  { id: "afinador", nombre: "Afinador" },
  { id: "metronomo", nombre: "Metrónomo" },
  { id: "acordes", nombre: "Acordes", llega: "la v0.9" },
  { id: "cancionero", nombre: "Cancionero", llega: "la v0.10" },
  { id: "tablaturas", nombre: "Tablaturas", llega: "la v0.11" },
];

// Cada una arma su pantalla y devuelve cómo apagarla.
const HERRAMIENTAS = { afinador: activarAfinador, metronomo: activarMetronomo };

export function paginaEnsayo() {
  return `
    <h2 class="titulo-pagina">Ensayo</h2>
    <nav class="pestanas" role="tablist">
      ${PESTANAS.map((p) => `<button role="tab" data-pestana="${p.id}" aria-selected="false">${p.nombre}</button>`).join("")}
    </nav>
    ${PESTANAS.map((p) => `<div id="ensayo-${p.id}" hidden>${p.llega ? `<p class="apagado">Llega en ${p.llega}.</p>` : ""}</div>`).join("")}`;
}

export function activarEnsayo(raiz, ruta) {
  let pestana = PESTANAS.some((p) => p.id === ruta.detalle) ? ruta.detalle : localStorage.getItem("ensayo.pestana") || "afinador";
  if (!PESTANAS.some((p) => p.id === pestana)) pestana = "afinador";
  let salir = null; // apaga la herramienta que se está viendo

  function mostrar(id) {
    if (salir && id === pestana) return; // ya se está viendo
    pestana = id;
    localStorage.setItem("ensayo.pestana", id);
    raiz.querySelectorAll("[data-pestana]").forEach((b) => b.setAttribute("aria-selected", String(b.dataset.pestana === id)));
    PESTANAS.forEach((p) => { raiz.querySelector(`#ensayo-${p.id}`).hidden = p.id !== id; });
    // Solo trabaja la pestaña que se ve: al salir se cierra el micrófono o se calla el metrónomo.
    if (salir) salir();
    salir = HERRAMIENTAS[id]?.(raiz.querySelector(`#ensayo-${id}`)) || null;
  }
  raiz.querySelectorAll("[data-pestana]").forEach((b) => {
    b.onclick = () => {
      mostrar(b.dataset.pestana);
      history.replaceState(null, "", `#/musica/ensayo/${b.dataset.pestana}`);
    };
  });
  mostrar(pestana);
  return () => { if (salir) salir(); };
}

// ======================================================================
// Afinador
// ======================================================================

// Medidor: arco de −50 a +50 cents. Ángulo máximo de la aguja = 70°.
const CX = 210, CY = 214, R = 178, ANGULO = 70;
const punto = (cents, r) => {
  const a = ((cents / 50) * ANGULO * Math.PI) / 180;
  return [CX + r * Math.sin(a), CY - r * Math.cos(a)].map((v) => v.toFixed(1));
};
const arco = (desde, hasta, r) => {
  const [x1, y1] = punto(desde, r);
  const [x2, y2] = punto(hasta, r);
  return `M${x1} ${y1} A${r} ${r} 0 0 1 ${x2} ${y2}`;
};

function svgMedidor() {
  let marcas = "";
  for (let c = -50; c <= 50; c += 5) {
    const mayor = c % 25 === 0;
    const [x1, y1] = punto(c, R - 14);
    const [x2, y2] = punto(c, R - (mayor ? 40 : 26));
    marcas += `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" class="${mayor ? "mayor" : ""}"/>`;
  }
  const [lx1, ly1] = punto(-50, R + 4);
  const [lx2, ly2] = punto(50, R + 4);
  return `
    <svg class="af-svg" viewBox="0 0 420 250" role="img" aria-label="Aguja del afinador">
      <path class="af-arco" d="${arco(-50, 50, R)}"/>
      <path class="af-arco-ok" d="${arco(-TOLERANCIA * 1.6, TOLERANCIA * 1.6, R)}"/>
      <g class="af-marcas">${marcas}</g>
      <text class="af-limite" x="${lx1}" y="${Number(ly1) + 34}" text-anchor="middle">−50</text>
      <text class="af-limite" x="${lx2}" y="${Number(ly2) + 34}" text-anchor="middle">+50</text>
      <text class="af-nota" id="af-nota" x="${CX}" y="${CY - 34}" text-anchor="middle"></text>
      <text class="af-octava" id="af-octava" x="${CX + 52}" y="${CY - 34}"></text>
      <g class="af-aguja" id="af-aguja"><line x1="${CX}" y1="${CY}" x2="${CX}" y2="${CY - R + 30}"/><circle cx="${CX}" cy="${CY}" r="13"/></g>
    </svg>`;
}

function htmlAfinador() {
  return `
    <div class="afinador">
      <div class="af-cabecera">
        <div class="af-afinaciones" id="af-afinaciones"></div>
        <div class="opciones" id="af-instrumento" role="tablist" aria-label="Instrumento">
          ${INSTRUMENTOS.map((i) => `<button data-instrumento="${i.id}" aria-pressed="false">${i.nombre}</button>`).join("")}
        </div>
      </div>
      <section class="panel af-medidor">
        ${svgMedidor()}
        <p class="af-lectura"><span class="mono" id="af-hz">— Hz</span><strong class="mono" id="af-cents"></strong><span id="af-indicacion"></span></p>
      </section>
      <div class="af-cuerdas" id="af-cuerdas"></div>
      <section class="panel af-editor" id="af-editor" hidden></section>
      <div class="af-pie">
        <div class="opciones" id="af-modo" role="group" aria-label="Modo">
          <button data-modo="auto" aria-pressed="false">Automático</button>
          <button data-modo="manual" aria-pressed="false">Manual</button>
        </div>
        <button class="boton-herramienta" id="af-escuchar" aria-pressed="true">${iconos.microfono}<span>Escuchando</span></button>
        <select class="af-micro" id="af-micro" aria-label="Micrófono"></select>
        <div class="af-la" aria-label="Nota de referencia">
          <button class="boton-redondo" id="af-la-menos" aria-label="Bajar La">−</button>
          <span class="mono" id="af-la"></span>
          <button class="boton-redondo" id="af-la-mas" aria-label="Subir La">+</button>
        </div>
      </div>
    </div>`;
}

function activarAfinador(caja) {
  caja.innerHTML = htmlAfinador();
  const $ = (id) => caja.querySelector(`#${id}`);
  const guardar = (k, v) => localStorage.setItem(k, typeof v === "string" ? v : JSON.stringify(v));

  let plantillas = leerPlantillas(localStorage.getItem("afinador.plantillas"));
  let instrumento = INSTRUMENTOS.some((i) => i.id === localStorage.getItem("afinador.instrumento")) ? localStorage.getItem("afinador.instrumento") : "guitarra";
  let la = Math.min(466, Math.max(415, Number(localStorage.getItem("afinador.la")) || 440));
  let afinacion = null;
  let fija = null; // índice de la cuerda elegida a mano (null = la detecta sola)
  let afinadas = new Set();
  let enTono = { cuerda: null, desde: 0 };
  let ultimaLectura = 0;
  const suavizador = new Suavizador(5);

  // ---------- Afinación elegida ----------
  function elegirAfinacion(id) {
    const lista = afinacionesDe(instrumento, plantillas);
    afinacion = lista.find((a) => a.id === id) || lista[0];
    guardar(`afinador.afinacion.${instrumento}`, afinacion.id);
    fija = null;
    afinadas = new Set();
    escucha.ponerRango(rango(afinacion.cuerdas, la));
    dibujarAfinaciones();
    dibujarCuerdas();
    reposo();
  }

  // Se ven las 6 más usadas de fábrica, la elegida y las propias; el resto va en «Más…».
  const A_LA_VISTA = 6;
  function dibujarAfinaciones() {
    const lista = afinacionesDe(instrumento, plantillas);
    const vista = lista.filter((a, i) => i < A_LA_VISTA || a.propia || a.id === afinacion.id);
    const resto = lista.filter((a) => !vista.includes(a));
    $("af-afinaciones").innerHTML = `<span class="apagado">Afinación</span>` + vista.map((a) => `
      <span class="chip-preset${a.id === afinacion.id ? " elegido" : ""}" data-id="${texto(a.id)}">
        <button data-elegir="${texto(a.id)}" title="${texto(resumen(a))}">${texto(a.nombre)}${a.id === afinacion.id ? ` · ${texto(resumen(a))}` : ""}</button>
        ${a.propia ? `<button class="quitar" data-borrar="${texto(a.id)}" aria-label="Borrar ${texto(a.nombre)}">${iconos.quitar}</button>` : ""}
      </span>`).join("")
      + (resto.length ? `<span class="chip-preset"><button id="af-mas">Más…</button></span>` : "")
      + `<span class="chip-preset"><button id="af-nueva">+ Nueva plantilla</button></span>`;
    caja.querySelectorAll("[data-elegir]").forEach((b) => { b.onclick = () => elegirAfinacion(b.dataset.elegir); });
    caja.querySelectorAll("[data-borrar]").forEach((b) => { b.onclick = () => borrarPlantilla(b.dataset.borrar); });
    caja.querySelectorAll(".chip-preset[data-id]").forEach((c) => {
      const a = lista.find((x) => x.id === c.dataset.id);
      if (!a?.propia) return;
      c.oncontextmenu = (e) => menuContextual(e, [
        { texto: "Editar", accion: () => abrirEditor(a) },
        { texto: "Borrar", accion: () => borrarPlantilla(a.id) },
      ]);
    });
    if (resto.length) {
      $("af-mas").onclick = (e) => {
        e.stopPropagation();
        const r = e.currentTarget.getBoundingClientRect();
        menuContextual({ clientX: r.left, clientY: r.bottom + 6 }, resto.map((a) => ({ texto: a.nombre, detalle: resumen(a), accion: () => elegirAfinacion(a.id) })));
      };
    }
    $("af-nueva").onclick = () => abrirEditor(null);
  }

  function dibujarCuerdas() {
    const n = afinacion.cuerdas.length;
    $("af-cuerdas").style.setProperty("--n", n);
    $("af-cuerdas").innerHTML = afinacion.cuerdas.map((midi, i) => `
      <button class="af-cuerda" data-cuerda="${i}">
        <strong class="mono">${nombreCompleto(midi, afinacion.bemoles)}</strong>
        <span class="af-estado"></span>
      </button>`).join("");
    caja.querySelectorAll("[data-cuerda]").forEach((b) => {
      b.onclick = () => {
        const i = Number(b.dataset.cuerda);
        if (manual) { tocarManual(i); return; }
        // Cada clic hace sonar la nota (para practicar el oído); además fija o suelta la cuerda.
        fija = fija === i ? null : i;
        sonar(afinacion.cuerdas[i]);
        marcarCuerdas(null);
      };
    });
    marcarCuerdas(null);
  }

  // actual = cuerda que se está afinando ahora (o null)
  function marcarCuerdas(actual) {
    const n = afinacion.cuerdas.length;
    caja.querySelectorAll("[data-cuerda]").forEach((b) => {
      const i = Number(b.dataset.cuerda);
      const numero = `${n - i}ª`;
      if (manual) {
        b.classList.remove("actual", "afinada", "fija");
        b.removeAttribute("aria-pressed");
        b.querySelector(".af-estado").textContent = `${numero} cuerda`;
        return;
      }
      const estado = afinadas.has(i) ? "afinada" : i === actual ? "afinando" : "pendiente";
      b.classList.toggle("actual", i === actual);
      b.classList.toggle("afinada", afinadas.has(i));
      b.classList.toggle("fija", i === fija);
      b.setAttribute("aria-pressed", String(i === fija));
      b.querySelector(".af-estado").innerHTML = `${afinadas.has(i) ? "✓ " : ""}${numero} · ${i === fija ? "fija" : estado}`;
    });
  }

  // Micrófono y sonido no van juntos: en Windows, con el micrófono abierto lo que suena en
  // la app se ensucia o no se oye (Martin, 0.8.2). Por eso:
  //   - la nota de referencia cierra el micrófono, suena y lo vuelve a abrir al terminar;
  //   - si empieza una canción, el micrófono se pausa; «Escuchar» pausa la canción.
  let relojVolver = null;
  let relojNota = null;
  let pausadoPorNota = false;
  function sonar(midi, segundos = 2.5) {
    clearTimeout(relojVolver);
    clearTimeout(relojNota);
    const tocar = () => tocarNota(midi, { la, segundos }).catch((e) => avisar(`No se pudo tocar la nota: ${e.message}`));
    if (escucha.activo || pausadoPorNota) {
      const estabaAbierto = escucha.activo;
      escucha.cerrar();
      reposo();
      pausadoPorNota = true;
      // Se le da un momento a Windows para soltar el micrófono antes de sonar.
      if (estabaAbierto) relojNota = setTimeout(tocar, 250); else tocar();
      relojVolver = setTimeout(() => { pausadoPorNota = false; if (!saliendo) abrirMicrofono(); }, segundos * 1000 + 450);
    } else tocar();
  }

  // ---------- Modo manual (pedido de Martin, 0.8.6) ----------
  // Sin micrófono: cada clic en una cuerda solo hace sonar su nota, para entrenar el oído.
  // No fija ni marca nada; el medidor muestra la nota que suena.
  let manual = localStorage.getItem("afinador.modo") === "manual";
  let relojSonando = null;
  function tocarManual(i) {
    const midi = afinacion.cuerdas[i];
    tocarNota(midi, { la }).catch((e) => avisar(`No se pudo tocar la nota: ${e.message}`));
    $("af-nota").textContent = nombreNota(midi, afinacion.bemoles);
    $("af-octava").textContent = octava(midi);
    $("af-hz").textContent = `${frecuencia(midi, la).toFixed(1).replace(".", ",")} Hz`;
    caja.querySelectorAll("[data-cuerda]").forEach((b) => b.classList.toggle("sonando", Number(b.dataset.cuerda) === i));
    clearTimeout(relojSonando);
    relojSonando = setTimeout(() => caja.querySelectorAll(".af-cuerda.sonando").forEach((b) => b.classList.remove("sonando")), 2500);
  }

  function ponerModo(esManual) {
    manual = esManual;
    guardar("afinador.modo", manual ? "manual" : "auto");
    caja.querySelectorAll("[data-modo]").forEach((b) => b.setAttribute("aria-pressed", String((b.dataset.modo === "manual") === manual)));
    caja.querySelector(".afinador").classList.toggle("manual", manual);
    clearTimeout(relojVolver);
    pausadoPorNota = false;
    fija = null;
    if (manual) { escucha.cerrar(); reposo(); } else { reposo(); abrirMicrofono(); }
  }

  function marcarPausado() {
    $("af-escuchar").setAttribute("aria-pressed", "false");
    $("af-escuchar").querySelector("span").textContent = "Escuchar";
  }

  // ---------- Lecturas del micrófono ----------
  function reposo() {
    suavizador.vaciar();
    $("af-aguja").style.transform = "rotate(0deg)";
    caja.querySelector(".af-medidor").className = "panel af-medidor reposo";
    const objetivo = fija ?? null;
    $("af-nota").textContent = objetivo !== null ? nombreNota(afinacion.cuerdas[objetivo], afinacion.bemoles) : "";
    $("af-octava").textContent = objetivo !== null ? octava(afinacion.cuerdas[objetivo]) : "";
    $("af-hz").textContent = "— Hz";
    $("af-cents").textContent = "";
    $("af-indicacion").textContent = "";
    marcarCuerdas(null);
  }

  function alLeer(lectura) {
    const ahora = performance.now();
    if (!lectura) {
      if (ultimaLectura && ahora - ultimaLectura > 1200) { ultimaLectura = 0; reposo(); }
      return;
    }
    ultimaLectura = ahora;
    const hz = suavizador.agregar(lectura.hz);
    const cuerda = fija ?? cuerdaMasCercana(hz, afinacion.cuerdas, la).indice;
    const midi = afinacion.cuerdas[cuerda];
    const cents = centsHasta(hz, midi, la);
    const ok = Math.abs(cents) <= TOLERANCIA;

    // Afinada = se mantiene en tono 0,6 s. Si después se desafina bastante, se desmarca.
    if (ok) {
      if (enTono.cuerda !== cuerda) enTono = { cuerda, desde: ahora };
      else if (ahora - enTono.desde > 600) afinadas.add(cuerda);
    } else {
      enTono = { cuerda: null, desde: 0 };
      if (Math.abs(cents) > 12) afinadas.delete(cuerda);
    }

    const visible = Math.max(-50, Math.min(50, cents));
    $("af-aguja").style.transform = `rotate(${((visible / 50) * ANGULO).toFixed(2)}deg)`;
    caja.querySelector(".af-medidor").className = `panel af-medidor${ok ? " ok" : ""}`;
    $("af-nota").textContent = nombreNota(midi, afinacion.bemoles);
    $("af-octava").textContent = octava(midi);
    $("af-hz").textContent = `${hz.toFixed(1).replace(".", ",")} Hz`;
    $("af-cents").textContent = `${cents > 0 ? "+" : cents < 0 ? "−" : ""}${Math.abs(Math.round(cents))} cents`;
    // Muy lejos de la cuerda: se dice también qué nota está sonando.
    const suena = Math.abs(cents) > 50 ? ` · suena ${nombreCompleto(Math.round(69 + 12 * Math.log2(hz / la)), afinacion.bemoles)}` : "";
    $("af-indicacion").textContent = indicacion(cents) + suena;
    marcarCuerdas(cuerda);
  }

  const escucha = new Escucha(alLeer);
  let saliendo = false;

  // ---------- Micrófono ----------
  async function abrirMicrofono() {
    const boton = $("af-escuchar");
    if (manual) return;
    if (reproductor.sonando) { marcarPausado(); return; } // con música no se abre solo
    try {
      const usado = await escucha.abrir(localStorage.getItem("afinador.micro") || "");
      escucha.ponerRango(rango(afinacion.cuerdas, la));
      boton.setAttribute("aria-pressed", "true");
      boton.querySelector("span").textContent = "Escuchando";
      await llenarMicrofonos(usado);
    } catch {
      boton.setAttribute("aria-pressed", "false");
      boton.querySelector("span").textContent = "Abrir micrófono";
      $("af-indicacion").textContent = "No se pudo abrir el micrófono";
    }
  }

  async function llenarMicrofonos(usado) {
    const micros = await listarMicrofonos();
    const elegido = localStorage.getItem("afinador.micro") || "";
    $("af-micro").innerHTML = micros.map((m) =>
      `<option value="${texto(m.id === "default" ? "" : m.id)}"${(m.id === elegido || (!elegido && m.id === "default") || (!elegido && m.id === usado)) ? " selected" : ""}>${texto(m.nombre)}</option>`).join("");
    $("af-micro").hidden = micros.length < 2;
  }

  $("af-micro").onchange = () => {
    guardar("afinador.micro", $("af-micro").value);
    abrirMicrofono();
  };
  $("af-escuchar").onclick = () => {
    if (pausadoPorNota) { clearTimeout(relojVolver); pausadoPorNota = false; }
    if (escucha.activo) {
      escucha.cerrar();
      marcarPausado();
      reposo();
    } else {
      if (reproductor.sonando) reproductor.motor.pausar();
      setTimeout(abrirMicrofono, 150);
    }
  };

  // ---------- La de referencia ----------
  function ponerLa(valor) {
    la = Math.min(466, Math.max(415, valor));
    guardar("afinador.la", String(la));
    $("af-la").textContent = `La ${la} Hz`;
    if (afinacion) escucha.ponerRango(rango(afinacion.cuerdas, la));
  }
  $("af-la-menos").onclick = () => ponerLa(la - 1);
  $("af-la-mas").onclick = () => ponerLa(la + 1);

  // ---------- Instrumento ----------
  function elegirInstrumento(id) {
    instrumento = id;
    guardar("afinador.instrumento", id);
    caja.querySelectorAll("[data-instrumento]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.instrumento === id)));
    cerrarEditor();
    elegirAfinacion(localStorage.getItem(`afinador.afinacion.${id}`));
  }
  caja.querySelectorAll("[data-instrumento]").forEach((b) => { b.onclick = () => elegirInstrumento(b.dataset.instrumento); });

  // ---------- Plantillas propias ----------
  function guardarPlantillas() { guardar("afinador.plantillas", plantillas); }

  async function borrarPlantilla(id) {
    const p = plantillas.find((x) => x.id === id);
    if (!p || !(await preguntar({ titulo: `¿Borrar «${p.nombre}»?`, boton: "Borrar", peligro: true }))) return;
    plantillas = plantillas.filter((x) => x.id !== id);
    guardarPlantillas();
    elegirAfinacion(afinacion.id === id ? null : afinacion.id);
  }

  // Editor: parte de la afinación actual (o de la plantilla a editar); cada cuerda sube
  // o baja de a semitono, y se pueden agregar o quitar cuerdas.
  function abrirEditor(plantilla) {
    const base = plantilla || afinacion;
    const borrador = { nombre: plantilla ? plantilla.nombre : "", cuerdas: [...base.cuerdas] };
    const editor = $("af-editor");
    editor.hidden = false;

    function dibujar() {
      editor.innerHTML = `
        <div class="af-editor-cabeza">
          <h3>${plantilla ? "Editar plantilla" : "Nueva plantilla"}</h3>
          <input type="text" id="af-ed-nombre" maxlength="40" placeholder="Nombre" value="${texto(borrador.nombre)}" spellcheck="false">
        </div>
        <div class="af-ed-cuerdas">
          ${borrador.cuerdas.map((m, i) => `
            <div class="af-ed-cuerda">
              <button class="boton-redondo" data-subir="${i}" aria-label="Subir">+</button>
              <strong class="mono">${nombreCompleto(m)}</strong>
              <span class="apagado mono">${frecuencia(m, la).toFixed(1).replace(".", ",")}</span>
              <button class="boton-redondo" data-bajar="${i}" aria-label="Bajar">−</button>
              <button class="af-ed-probar" data-probar="${i}" aria-label="Escuchar">${iconos.reproducir}</button>
            </div>`).join("")}
          <div class="af-ed-mas">
            <button class="boton" id="af-ed-agregar"${borrador.cuerdas.length >= 12 ? " disabled" : ""}>+ Cuerda</button>
            <button class="boton" id="af-ed-quitar"${borrador.cuerdas.length <= 1 ? " disabled" : ""}>− Cuerda</button>
          </div>
        </div>
        <div class="botones">
          <button class="boton" id="af-ed-cancelar">Cancelar</button>
          <button class="boton principal" id="af-ed-guardar">Guardar</button>
        </div>`;
      const nombre = editor.querySelector("#af-ed-nombre");
      const ok = editor.querySelector("#af-ed-guardar");
      const revisar = () => { borrador.nombre = nombre.value; ok.disabled = !nombre.value.trim(); };
      nombre.oninput = revisar;
      revisar();
      const mover = (i, d) => {
        borrador.cuerdas[i] = Math.min(96, Math.max(16, borrador.cuerdas[i] + d));
        sonar(borrador.cuerdas[i], 1.5);
        dibujar();
      };
      editor.querySelectorAll("[data-subir]").forEach((b) => { b.onclick = () => mover(Number(b.dataset.subir), 1); });
      editor.querySelectorAll("[data-bajar]").forEach((b) => { b.onclick = () => mover(Number(b.dataset.bajar), -1); });
      editor.querySelectorAll("[data-probar]").forEach((b) => { b.onclick = () => sonar(borrador.cuerdas[Number(b.dataset.probar)], 1.5); });
      editor.querySelector("#af-ed-agregar").onclick = () => { borrador.cuerdas.push(borrador.cuerdas.at(-1) + 5); dibujar(); };
      editor.querySelector("#af-ed-quitar").onclick = () => { borrador.cuerdas.pop(); dibujar(); };
      editor.querySelector("#af-ed-cancelar").onclick = cerrarEditor;
      ok.onclick = () => {
        const datos = { nombre: borrador.nombre.trim(), instrumento, cuerdas: borrador.cuerdas };
        let id;
        if (plantilla) {
          id = plantilla.id;
          plantillas = plantillas.map((p) => (p.id === id ? { ...p, ...datos } : p));
        } else {
          id = `propia-${Date.now().toString(36)}`;
          plantillas.push({ id, ...datos });
        }
        guardarPlantillas();
        confirmar(ok, `Plantilla «${datos.nombre}» guardada`);
        cerrarEditor();
        elegirAfinacion(id);
      };
      if (!plantilla && !borrador.nombre) setTimeout(() => nombre.focus(), 0);
    }
    dibujar();
    editor.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }
  function cerrarEditor() {
    $("af-editor").hidden = true;
    $("af-editor").innerHTML = "";
  }

  // Si empieza a sonar una canción con el micrófono abierto, se pausa el micrófono.
  const alCambiarEstado = (e) => {
    if (!e.detail?.sonando) return;
    clearTimeout(relojVolver);
    pausadoPorNota = false;
    if (escucha.activo) { escucha.cerrar(); marcarPausado(); reposo(); }
  };
  reproductor.motor.addEventListener("estado", alCambiarEstado);

  caja.querySelectorAll("[data-modo]").forEach((b) => { b.onclick = () => ponerModo(b.dataset.modo === "manual"); });

  // ---------- Arranque ----------
  ponerLa(la);
  elegirInstrumento(instrumento);
  ponerModo(manual);

  return () => {
    saliendo = true;
    clearTimeout(relojVolver);
    clearTimeout(relojNota);
    clearTimeout(relojSonando);
    reproductor.motor.removeEventListener("estado", alCambiarEstado);
    escucha.cerrar();
  };
}
