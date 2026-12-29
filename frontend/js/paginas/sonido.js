// Página Sonido (#/musica/sonido): ecualizador, salida de audio, transiciones, modo FLAC y nivelación de volumen.
// Se abre con el botón de ecualizador de la barra de reproducción (no está en la barra lateral).
// Lo que suena lo aplica motor-audio/sonido.js; esta página solo muestra y cambia ajustes.
import { sonido, RETRASOS } from "../motor-audio/sonido.js";
import { reproductor } from "../motor-audio/reproductor.js";
import { MAX_CRUCE } from "../motor-audio/transiciones.js";
import { MODOS } from "../motor-audio/nivelacion.js";
import { llamar, escuchar } from "../go.js";
import { PRESETS, ETIQUETAS, MAX_DB, moverBanda, limitar, preampSugerido, guardarPara, GUARDADOS } from "../motor-audio/ecualizador.js";
import { iconos } from "../iconos.js";
import { texto } from "../formato.js";
import { confirmar, pedirTexto, preguntar, avisar, menuEn } from "../aviso.js";

const db = (v) => `${v > 0 ? "+" : v < 0 ? "−" : ""}${Math.abs(v).toLocaleString("es-CL")}`;

export function paginaSonido() {
  return `
    <button class="volver" id="cerrar-sonido">${iconos.volver}Cerrar sonido</button>
    <header class="cabecera-coleccion"><div><h2 class="titulo-pagina">Sonido</h2></div></header>
    <div class="sonido">
      <section class="panel eq">
        <div class="panel-cabecera">
          <h3>Ecualizador</h3>
          <label class="interruptor">Activo <button role="switch" id="eq-activo" aria-label="Ecualizador activo"><span></span></button></label>
        </div>
        <div class="chips eq-presets" id="eq-presets"></div>
        <div class="eq-estado" id="eq-estado"></div>
        <svg class="eq-curva" id="eq-curva" viewBox="0 0 600 160" role="img" aria-label="Curva del ecualizador"></svg>
        <div class="eq-bandas" id="eq-bandas">
          ${ETIQUETAS.map((et, i) => `
            <label class="eq-banda">
              <span class="mono eq-valor" data-valor="${i}"></span>
              <input type="range" class="eq-control" data-banda="${i}" min="${-MAX_DB}" max="${MAX_DB}" step="0.5" aria-label="${et} Hz">
              <span class="mono apagado">${et}</span>
            </label>`).join("")}
        </div>
        <div class="fila-preamp">
          <span>Preamplificador</span>
          <input type="range" class="deslizador" id="eq-preamp" min="${-MAX_DB}" max="6" step="0.5" aria-label="Preamplificador">
          <span class="mono" id="eq-preamp-valor"></span>
        </div>
        <div class="botones">
          <button class="boton con-icono" id="eq-guardar-para">${iconos.guardar}Guardar para…</button>
          <button class="boton con-icono" id="eq-guardar">${iconos.guardar}Guardar como preset</button>
          <button class="boton con-icono" id="eq-restablecer">${iconos.restablecer}Restablecer</button>
        </div>
      </section>
      <div class="sonido-lado">
        <section class="panel salida">
          <div class="panel-cabecera"><h3>Salida de audio</h3></div>
          <div class="lista-salidas" id="salidas" role="radiogroup" aria-label="Salida de audio"></div>
          <div class="red-cabecera">
            <span class="apagado">En la red</span>
            <button class="boton chico" id="buscar-parlantes">${iconos.buscar}Buscar parlantes</button>
          </div>
          <div class="lista-salidas" id="parlantes"></div>
          <div class="fila-ajuste retraso-parlante" id="retraso-parlante" hidden>
            <span>Retraso</span>
            <div class="chips" id="retrasos"></div>
          </div>
        </section>
        <section class="panel transiciones">
          <div class="panel-cabecera"><h3>Transiciones</h3></div>
          <div class="fila-ajuste">
            <span>Crossfade</span>
            <input type="range" class="deslizador" id="cruce" min="0" max="${MAX_CRUCE}" step="1" aria-label="Crossfade en segundos">
            <span class="mono" id="cruce-valor"></span>
          </div>
          <label class="interruptor fila-ajuste">Sin pausas en el mismo disco <button role="switch" id="sin-pausas" aria-label="Sin pausas en el mismo disco"><span></span></button></label>
          <label class="interruptor fila-ajuste">Seguir con otro disco al terminar <button role="switch" id="continuar" aria-label="Seguir con otro disco al terminar"><span></span></button></label>
        </section>
        <section class="panel modo-flac">
          <label class="interruptor fila-ajuste"><h3>Modo FLAC</h3> <button role="switch" id="modo-flac" aria-label="Modo FLAC"><span></span></button></label>
        </section>
        <section class="panel nivelacion">
          <div class="panel-cabecera"><h3>Nivelación de volumen</h3></div>
          <div class="chips" id="niv-modos"></div>
          <div class="niv-estado">
            <span id="niv-cancion"></span>
            <span class="mono apagado" id="niv-avance"></span>
          </div>
        </section>
      </div>
    </div>`;
}

export function activarSonido(raiz) {
  const $ = (id) => raiz.querySelector("#" + id);
  const genero = () => reproductor.actual?.genero || "";

  $("cerrar-sonido").onclick = () => (history.length > 1 ? history.back() : (location.hash = "#/musica"));

  // ---------- Ecualizador ----------
  $("eq-activo").onclick = () => sonido.cambiar((e) => ({ ...e, activo: !e.activo }));

  function pintarPresets() {
    const e = sonido.estado;
    const chip = (modo, nombre, borrable = false) => `
      <span class="chip-preset ${e.modo === modo ? "elegido" : ""}">
        <button data-modo="${texto(modo)}" aria-pressed="${e.modo === modo}">${texto(nombre)}</button>
        ${borrable ? `<button class="quitar" data-borrar="${texto(modo.slice(4))}" title="Borrar preset">${iconos.quitar}</button>` : ""}
      </span>`;
    $("eq-presets").innerHTML = [
      chip("auto", "Automática por género"),
      ...Object.entries(PRESETS).map(([k, p]) => chip(k, p.nombre)),
      ...Object.keys(e.mios).map((n) => chip("mio:" + n, n, true)),
      ...(e.modo === "manual" ? [chip("manual", "Ajuste propio")] : []),
    ].join("");
    $("eq-presets").querySelectorAll("[data-modo]").forEach((b) => {
      b.onclick = () => sonido.cambiar((e) => ({ ...e, modo: b.dataset.modo }));
    });
    $("eq-presets").querySelectorAll("[data-borrar]").forEach((b) => {
      b.onclick = async () => {
        const n = b.dataset.borrar;
        if (!(await preguntar({ titulo: `¿Borrar el preset «${n}»?`, boton: "Borrar", peligro: true }))) return;
        sonido.cambiar((e) => {
          const mios = { ...e.mios };
          delete mios[n];
          return { ...e, mios, modo: e.modo === "mio:" + n ? "auto" : e.modo };
        });
      };
    });
  }

  function textoEstado() {
    const c = sonido.curva;
    const e = sonido.estado;
    if (!e.activo) return "Apagado";
    const a = reproductor.actual;
    if (c.origen === "cancion") return `Ajuste guardado para «${texto(a.titulo)}»`;
    if (c.origen === "disco") return `Ajuste guardado para el disco «${texto(a.disco || "")}»`;
    if (c.origen === "artista") return `Ajuste guardado para ${texto(a.artista)}`;
    if (e.modo !== "auto") return "";
    const g = genero();
    if (!a) return "Nada sonando";
    const quien = `«${texto(a.titulo)}»`;
    if (!g) return `${quien} no tiene género · Plano`;
    if (c.origen === "tuya") return `${quien} es ${texto(g)} · tu ajuste para ${texto(g)}`;
    return `${quien} es ${texto(g)} · preset ${PRESETS[c.preset].nombre}`;
  }

  function pintarCurva(bandas) {
    const x = (i) => 30 + i * 60;
    const y = (v) => 80 - v * 5.5;
    const puntos = bandas.map((v, i) => `${x(i)},${y(v)}`).join(" ");
    $("eq-curva").innerHTML = `
      <line x1="0" y1="80" x2="600" y2="80" class="eq-cero"/>
      <polyline points="${puntos}" class="eq-linea"/>
      ${bandas.map((v, i) => `<circle cx="${x(i)}" cy="${y(v)}" r="6" class="eq-punto"/>`).join("")}`;
  }

  let moviendo = false; // mientras se arrastra no se redibujan los controles
  function actualizar() {
    const e = sonido.estado;
    const bandas = sonido.curva.bandas;
    $("eq-activo").setAttribute("aria-checked", String(e.activo));
    raiz.querySelector(".eq").classList.toggle("apagada", !e.activo);
    pintarPresets();
    $("eq-estado").textContent = textoEstado();
    pintarCurva(bandas);
    raiz.querySelectorAll("[data-banda]").forEach((r) => {
      const i = Number(r.dataset.banda);
      if (!moviendo) r.value = bandas[i];
      r.style.setProperty("--relleno", `${((bandas[i] + MAX_DB) / (2 * MAX_DB)) * 100}%`);
      raiz.querySelector(`[data-valor="${i}"]`).textContent = db(bandas[i]);
    });
    if (!moviendo) $("eq-preamp").value = e.preamp;
    $("eq-preamp").style.setProperty("--relleno", `${((e.preamp + MAX_DB) / (6 + MAX_DB)) * 100}%`);
    $("eq-preamp-valor").textContent = `${db(e.preamp)} dB`;
  }

  raiz.querySelectorAll("[data-banda]").forEach((r) => {
    r.oninput = () => {
      moviendo = true;
      sonido.cambiar((e) => moverBanda(e, reproductor.actual || {}, Number(r.dataset.banda), Number(r.value)));
      moviendo = false;
    };
  });
  $("eq-preamp").oninput = (ev) => {
    moviendo = true;
    sonido.cambiar((e) => ({ ...e, preamp: limitar(ev.target.value) }));
    moviendo = false;
  };
  // Doble clic en el preamplificador: el valor sugerido (para que no sature).
  $("eq-preamp").ondblclick = () => sonido.cambiar((e) => ({ ...e, preamp: preampSugerido(sonido.curva.bandas) }));

  $("eq-guardar").onclick = async (ev) => {
    const boton = ev.currentTarget;
    const nombre = await pedirTexto({ titulo: "Guardar preset", boton: "Guardar" });
    if (!nombre) return;
    const bandas = [...sonido.curva.bandas];
    sonido.cambiar((e) => ({ ...e, mios: { ...e.mios, [nombre]: bandas }, modo: "mio:" + nombre }));
    confirmar(boton, `Preset «${nombre}» guardado`);
  };
  // Guardar la curva que suena para esta canción, su disco o su artista: se aplica sola al sonar.
  $("eq-guardar-para").onclick = (ev) => {
    ev.stopPropagation(); // que este clic no cierre el menú que se abre
    const boton = ev.currentTarget;
    const c = reproductor.actual;
    if (!c) return avisar("Nada sonando");
    const r = boton.getBoundingClientRect();
    const nombres = { cancion: `Esta canción`, disco: `Este disco`, artista: `Este artista` };
    const detalle = { cancion: c.titulo, disco: c.disco || "", artista: c.artista };
    const guardado = (g) => !!sonido.estado[g.mapa][g.clave(c)];
    menuEn({ x: r.left, y: r.bottom + 6 }, GUARDADOS.filter((g) => g.clave(c)).map((g) => ({
      texto: nombres[g.tipo],
      detalle: detalle[g.tipo],
      marca: guardado(g),
      accion: () => {
        const bandas = [...sonido.curva.bandas];
        sonido.cambiar((e) => guardarPara(e, g.tipo, c, bandas));
        confirmar(boton, `Ecualización guardada para ${g.tipo === "cancion" ? `«${c.titulo}»` : g.tipo === "disco" ? `el disco «${c.disco}»` : c.artista}`);
      },
    })));
  };

  $("eq-restablecer").onclick = (ev) => {
    // Si suena un ajuste guardado (canción, disco, artista), Restablecer lo quita.
    const origen = sonido.curva.origen;
    if (reproductor.actual && GUARDADOS.some((g) => g.tipo === origen)) {
      sonido.cambiar((e) => guardarPara(e, origen, reproductor.actual, null));
      return confirmar(ev.currentTarget, `Quitado el ajuste ${origen === "cancion" ? "de esta canción" : origen === "disco" ? "de este disco" : "de este artista"}`);
    }
    const g = (genero() || "").toLocaleLowerCase("es").replace(/\s+/g, " ").trim();
    sonido.cambiar((e) => {
      if (e.modo === "auto") {
        const porGenero = { ...e.porGenero };
        delete porGenero[g];
        return { ...e, porGenero, preamp: 0 };
      }
      if (e.modo === "manual") return { ...e, modo: "plano", preamp: 0 };
      return { ...e, preamp: 0 };
    });
    confirmar(ev.currentTarget);
  };

  // ---------- Salida ----------
  async function pintarSalidas() {
    const caja = $("salidas");
    if (!sonido.puedeElegirSalida) {
      caja.innerHTML = `<p class="apagado">No disponible en este sistema.</p>`;
      return;
    }
    const lista = await sonido.salidas().catch(() => []);
    caja.innerHTML = lista.map((s) => `
      <button role="radio" aria-checked="${s.id === sonido.salida}" data-salida="${texto(s.id)}">
        ${s.id ? iconos.volumen : iconos.windows}<span>${texto(s.nombre)}</span>${s.id === sonido.salida ? `<span class="marca">✓</span>` : ""}
      </button>`).join("");
    caja.querySelectorAll("[data-salida]").forEach((b, i) => {
      b.onclick = async () => {
        try {
          await sonido.ponerSalida(lista[i].id, lista[i].nombre);
          confirmar(b, `Sonando por ${lista[i].nombre === "La de Windows" ? "la salida de Windows" : lista[i].nombre}`);
        } catch (e) {
          avisar(`No se pudo usar esa salida: ${e?.message || e}`);
        }
        pintarSalidas();
        pintarParlantes();
      };
    });
  }

  // ---------- Aparatos de la red (AirPlay, Google Cast, DLNA) ----------
  // Clic en un parlante = la música pasa a sonar ahí (se elige igual que una salida del PC).
  let parlantes = sonido.parlante ? [sonido.parlante] : [];
  function pintarParlantes(texto_ = "") {
    const caja = $("parlantes");
    if (texto_) return (caja.innerHTML = `<p class="apagado">${texto(texto_)}</p>`);
    const enUso = sonido.parlante?.nombre;
    caja.innerHTML = parlantes.map((p, i) => `
      <button role="radio" aria-checked="${p.nombre === enUso}" data-parlante="${i}">
        ${iconos.volumen}<span>${texto(p.nombre)}<small class="apagado"> · ${texto(p.tipo)}</small></span>${p.nombre === enUso ? `<span class="marca">✓</span>` : ""}
      </button>`).join("");
    caja.querySelectorAll("[data-parlante]").forEach((b) => {
      b.onclick = async () => {
        const p = parlantes[Number(b.dataset.parlante)];
        if (p.nombre === enUso) return confirmar(b);
        b.disabled = true;
        b.querySelector("span").insertAdjacentHTML("beforeend", `<small class="apagado"> · conectando…</small>`);
        try {
          await sonido.usarParlante(p);
          confirmar(b, `Sonando en ${p.nombre}`);
        } catch (e) {
          avisar(`${p.nombre} no aceptó la conexión: ${e?.message || e}`);
        }
        pintarSalidas();
        pintarParlantes();
        pintarRetraso();
      };
    });
  }
  pintarParlantes();

  // Retraso (solo se ve con un parlante en uso).
  function pintarRetraso() {
    // Solo AirPlay deja elegir su colchón (Cast y DLNA deciden el suyo).
    $("retraso-parlante").hidden = !sonido.parlante || (sonido.parlante.protocolo || "airplay") !== "airplay";
    $("retrasos").innerHTML = Object.entries(RETRASOS).map(([k, r]) => `
      <span class="chip-preset ${k === sonido.retraso ? "elegido" : ""}"><button data-retraso="${k}" aria-pressed="${k === sonido.retraso}">${r.nombre} · ${String(r.segundos).replace(".", ",")} s</button></span>`).join("");
    $("retrasos").querySelectorAll("[data-retraso]").forEach((b) => {
      b.onclick = async () => {
        if (b.dataset.retraso === sonido.retraso) return confirmar(b);
        b.disabled = true;
        try {
          await sonido.ponerRetraso(b.dataset.retraso);
          confirmar(b, `Retraso ${RETRASOS[b.dataset.retraso].nombre.toLowerCase()}`);
        } catch (e) {
          avisar(`No se pudo reconectar: ${e?.message || e}`);
        }
        pintarRetraso();
      };
    });
  }
  pintarRetraso();
  $("buscar-parlantes").onclick = async (ev) => {
    const b = ev.currentTarget;
    b.disabled = true;
    pintarParlantes("Buscando…");
    try {
      parlantes = await llamar("musica.Servicio.BuscarParlantes");
      if (sonido.parlante && !parlantes.some((p) => p.nombre === sonido.parlante.nombre)) parlantes.unshift(sonido.parlante);
      pintarParlantes(parlantes.length ? "" : "No apareció ningún aparato en la red");
    } catch (e) {
      pintarParlantes(`No se pudo buscar: ${e?.message || e}`);
    }
    b.disabled = false;
  };

  // ---------- Transiciones ----------
  function pintarTransiciones() {
    const { cruce, sinPausas } = reproductor.transicion;
    $("cruce").value = cruce;
    $("cruce").style.setProperty("--relleno", `${(cruce / MAX_CRUCE) * 100}%`);
    $("cruce-valor").textContent = cruce ? `${cruce} s` : "Apagado";
    $("sin-pausas").setAttribute("aria-checked", String(sinPausas));
    $("continuar").setAttribute("aria-checked", String(reproductor.continuar));
  }
  $("cruce").oninput = (ev) => {
    reproductor.ponerTransicion({ cruce: Number(ev.target.value) });
    pintarTransiciones();
  };
  $("continuar").onclick = () => {
    reproductor.ponerContinuar(!reproductor.continuar);
    pintarTransiciones();
  };
  $("sin-pausas").onclick = () => {
    reproductor.ponerTransicion({ sinPausas: !reproductor.transicion.sinPausas });
    pintarTransiciones();
  };
  pintarTransiciones();

  // ---------- Modo FLAC ----------
  // Vale para la canción que suena (y se recuerda para ella); sin versión FLAC no se puede encender.
  const pintarFlac = () => {
    const b = $("modo-flac");
    b.setAttribute("aria-checked", String(reproductor.suenaFlac));
    b.disabled = !reproductor.tieneFlac;
    b.title = reproductor.tieneFlac ? "" : "Esta canción no está en FLAC";
  };
  $("modo-flac").onclick = () => reproductor.alternarFlac();
  pintarFlac();

  // ---------- Nivelación ----------
  function pintarNivelacion() {
    const modo = reproductor.nivelacion;
    $("niv-modos").innerHTML = Object.entries(MODOS).map(([k, nombre]) => `
      <span class="chip-preset ${k === modo ? "elegido" : ""}"><button data-niv="${k}" aria-pressed="${k === modo}">${nombre}</button></span>`).join("");
    $("niv-modos").querySelectorAll("[data-niv]").forEach((b) => {
      b.onclick = () => {
        reproductor.ponerNivelacion(b.dataset.niv);
        pintarNivelacion();
      };
    });
    const c = reproductor.actual;
    $("niv-cancion").textContent = !c || modo === "apagada" ? "" : `«${c.titulo}»: ${db(reproductor.nivelActual())} dB`;
  }
  function pintarAvance(e) {
    if (!e) return;
    const total = e.listas + e.pendientes + e.fallidas;
    $("niv-avance").textContent = e.pendientes > 0
      ? `Midiendo ${(e.listas + e.fallidas).toLocaleString("es-CL")} de ${total.toLocaleString("es-CL")}`
      : `${e.listas.toLocaleString("es-CL")} medidas`;
  }
  pintarNivelacion();
  llamar("musica.Servicio.EstadoVolumen").then(pintarAvance).catch(() => {});
  const dejarVolumen = escuchar("musica:volumen", pintarAvance);
  const alCambiarCancion = () => { pintarNivelacion(); pintarFlac(); };
  reproductor.addEventListener("cambio", alCambiarCancion);

  const alCambiar = () => { actualizar(); pintarRetraso(); };
  sonido.addEventListener("cambio", alCambiar);
  const alPerderSalida = () => { pintarSalidas(); pintarParlantes(); pintarRetraso(); };
  sonido.addEventListener("salida-perdida", alPerderSalida);
  // devicechange puede llegar en ráfagas (al abrir y cerrar el micrófono): se espera a que se calme.
  let relojDispositivos = null;
  const alCambiarDispositivos = () => { clearTimeout(relojDispositivos); relojDispositivos = setTimeout(pintarSalidas, 600); };
  navigator.mediaDevices?.addEventListener?.("devicechange", alCambiarDispositivos);
  actualizar();
  pintarSalidas();
  return () => {
    dejarVolumen();
    reproductor.removeEventListener("cambio", alCambiarCancion);
    sonido.removeEventListener("cambio", alCambiar);
    sonido.removeEventListener("salida-perdida", alPerderSalida);
    navigator.mediaDevices?.removeEventListener?.("devicechange", alCambiarDispositivos);
  };
}
