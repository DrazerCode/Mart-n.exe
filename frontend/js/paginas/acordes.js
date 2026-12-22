// Ensayo › Acordes (v0.9, etapa 5): la pantalla del diccionario.
//   - ensayo/acordes.js: notas, nombres y posiciones, calculadas para cualquier afinación
//   - ensayo/diagrama.js: el dibujo
//   - ensayo/cuerda.js: el sonido (tocarAcorde)
// A la izquierda las tarjetas; a la derecha el acorde elegido con todas sus posiciones, o el
// editor de un acorde propio. Tecla P (teclado/atajos.js): escuchar.
//
// Se recuerda en localStorage:
//   acordes          { instrumento, afinacion: { guitarra: id… }, nota, tipo }
//   acordes.favoritos ["9|m|", "p:<id>"…]  (raíz|tipo|bajo, o un acorde propio)
//   acordes.propios   ver leerPropios() en ensayo/acordes.js
import { iconos } from "../iconos.js";
import { texto } from "../formato.js";
import { avisar, confirmar, menuContextual, preguntar } from "../aviso.js";
import { INSTRUMENTOS, afinacionesDe, leerPlantillas, nombreNota, resumen } from "../ensayo/afinaciones.js";
import {
  TIPOS, buscarAcordes, digitar, dosNombres, leerAcorde, leerPropios, mismasCuerdas, nombreAcorde, nombreRaiz,
  notasAcorde, notasQueSuenan, posiciones, reconocer,
} from "../ensayo/acordes.js";
import { svgDiagrama } from "../ensayo/diagrama.js";
import { callarAcorde, tocarAcorde } from "../ensayo/cuerda.js";

// Los botones de tipo; los que no están aquí van en «Más…».
const GRUPOS = [
  { id: "todos", nombre: "Todos", tipos: null },
  { id: "", nombre: "Mayor", tipos: [""] },
  { id: "m", nombre: "menor", tipos: ["m"] },
  { id: "7", nombre: "7", tipos: ["7"] },
  { id: "maj7", nombre: "maj7", tipos: ["maj7"] },
  { id: "m7", nombre: "m7", tipos: ["m7"] },
  { id: "sus", nombre: "sus", tipos: ["sus2", "sus4", "7sus4"] },
  { id: "add9", nombre: "add9", tipos: ["add9", "madd9"] },
];
const EN_MAS = TIPOS.filter((x) => !GRUPOS.some((g) => g.tipos?.includes(x.id)));
const RASGUEO = 0.035;     // segundos entre cuerda y cuerda
const NOTA_POR_NOTA = 0.42;
const FORMAS = 8;           // posiciones por acorde
const FILAS_EDITOR = 5;
const MAX_TRASTE = 20;

const claveDe = (a) => (a.propio ? `p:${a.propio.id}` : `${a.raiz}|${a.tipo}|${a.bajo ?? ""}`);
function deClave(clave, propios) {
  if (clave.startsWith("p:")) {
    const propio = propios.find((p) => p.id === clave.slice(2));
    return propio ? { propio } : null;
  }
  const [raiz, tipo, bajo] = clave.split("|");
  if (!TIPOS.some((x) => x.id === tipo) || !(Number(raiz) >= 0 && Number(raiz) < 12)) return null;
  return { raiz: Number(raiz), tipo, bajo: bajo === "" ? null : Number(bajo) };
}
const nombreDe = (a) => (a.propio ? a.propio.nombre : nombreAcorde(a));

function leerJSON(clave, fabrica) {
  try { return { ...fabrica, ...JSON.parse(localStorage.getItem(clave) || "{}") }; } catch { return { ...fabrica }; }
}
function leerFavoritos() {
  try {
    const f = JSON.parse(localStorage.getItem("acordes.favoritos") || "[]");
    return Array.isArray(f) ? f.filter((x) => typeof x === "string") : [];
  } catch { return []; }
}

const html = () => `
  <div class="acordes">
    <div class="ac-cabecera">
      <label class="buscador">${iconos.buscar}<input type="search" id="ac-buscar" placeholder="Buscar acorde" aria-label="Buscar acorde" autocomplete="off" spellcheck="false"></label>
      <button class="boton-herramienta" id="ac-afinacion"></button>
      <div class="opciones" role="group" aria-label="Instrumento">
        ${INSTRUMENTOS.map((i) => `<button data-instrumento="${i.id}">${i.nombre}</button>`).join("")}
      </div>
      <button class="boton principal con-icono" id="ac-agregar">${iconos.mas}Agregar acorde</button>
    </div>
    <div class="af-afinaciones" id="ac-notas" role="group" aria-label="Nota"></div>
    <div class="af-afinaciones" id="ac-tipos" role="group" aria-label="Tipo"></div>
    <div class="ac-cuerpo">
      <div class="ac-tarjetas" id="ac-tarjetas"></div>
      <section class="panel ac-panel" id="ac-panel" hidden></section>
    </div>
  </div>`;

export function activarAcordes(caja) {
  caja.innerHTML = html();
  const $ = (id) => caja.querySelector(`#${id}`);
  const ajustes = leerJSON("acordes", { instrumento: "guitarra", afinacion: {}, nota: 0, tipo: "todos" });
  if (!INSTRUMENTOS.some((i) => i.id === ajustes.instrumento)) ajustes.instrumento = "guitarra";
  let propios = leerPropios(localStorage.getItem("acordes.propios"));
  let favoritos = leerFavoritos();
  let afinacion = null;
  let elegido = null;   // { raiz, tipo, bajo } o { propio }
  let formas = [];      // posiciones del elegido
  let forma = 0;        // cuál se ve
  let editando = false;
  const cache = new Map(); // clave → posiciones, para la afinación actual

  const guardar = () => localStorage.setItem("acordes", JSON.stringify(ajustes));
  const guardarFavoritos = () => localStorage.setItem("acordes.favoritos", JSON.stringify(favoritos));
  const guardarPropios = () => localStorage.setItem("acordes.propios", JSON.stringify(propios));
  const la = () => Number(localStorage.getItem("afinador.la")) || 440; // el mismo La del Afinador
  const misAcordes = () => propios.filter((p) => p.instrumento === ajustes.instrumento && mismasCuerdas(p.cuerdas, afinacion.cuerdas));

  function formasDe(acorde) {
    if (acorde.propio) return [{ trastes: acorde.propio.trastes, ...(digitar(acorde.propio.trastes) || { dedos: null, cejilla: null }) }];
    const clave = claveDe(acorde);
    if (!cache.has(clave)) cache.set(clave, posiciones(acorde, afinacion.cuerdas, FORMAS));
    return cache.get(clave);
  }
  function tocar(trastes, separacion = RASGUEO) {
    tocarAcorde(notasQueSuenan(trastes, afinacion.cuerdas), { la: la(), separacion })
      .catch((e) => avisar(`No se pudo tocar el acorde: ${e.message}`));
  }

  // ---------- Filtros ----------
  function dibujarFiltros() {
    const chip = (atributo, valor, contenido, puesto, titulo = "") =>
      `<span class="chip-preset${puesto ? " elegido" : ""}"><button ${atributo}="${texto(String(valor))}" aria-pressed="${puesto}"${titulo ? ` title="${titulo}"` : ""}>${contenido}</button></span>`;
    const { nota, tipo } = ajustes;
    $("ac-notas").innerHTML = `<span class="apagado">Nota</span>`
      + chip("data-nota", "todas", "Todas", nota === "todas")
      + Array.from({ length: 12 }, (_, i) => chip("data-nota", i, dosNombres(i).join("/"), nota === i)).join("")
      + `<span class="separador"></span>`
      + chip("data-nota", "favoritos", `${iconos.corazon}Favoritos`, nota === "favoritos")
      + chip("data-nota", "mios", "Mis acordes", nota === "mios");
    const otro = EN_MAS.find((x) => x.id === tipo);
    $("ac-tipos").innerHTML = `<span class="apagado">Tipo</span>`
      + GRUPOS.map((g) => chip("data-tipo", g.id, g.nombre, tipo === g.id)).join("")
      + (otro ? chip("data-tipo", otro.id, otro.nombre, true) : "")
      + `<span class="chip-preset"><button id="ac-mas">Más…</button></span>`;
    caja.querySelectorAll("[data-nota]").forEach((b) => {
      b.onclick = () => {
        const v = b.dataset.nota;
        ajustes.nota = /^\d+$/.test(v) ? Number(v) : v;
        if (v === "favoritos" || v === "mios") ajustes.tipo = "todos"; // que no quede nada escondido
        filtrar();
      };
    });
    caja.querySelectorAll("[data-tipo]").forEach((b) => { b.onclick = () => { ajustes.tipo = b.dataset.tipo; filtrar(); }; });
    $("ac-mas").onclick = (e) => {
      e.stopPropagation();
      const r = e.currentTarget.getBoundingClientRect();
      menuContextual({ clientX: r.left, clientY: r.bottom + 6 }, EN_MAS.map((x) => ({
        texto: x.nombre, marca: x.id === tipo, detalle: x.grados.map((g) => g.grado).join(" "), accion: () => { ajustes.tipo = x.id; filtrar(); },
      })));
    };
  }
  function filtrar() {
    $("ac-buscar").value = "";
    guardar();
    dibujarFiltros();
    dibujarTarjetas();
  }

  // Los acordes que tocan según el buscador o los filtros.
  function lista() {
    const mios = misAcordes().map((propio) => ({ propio, leido: leerAcorde(propio.nombre) }));
    const busca = $("ac-buscar").value.trim();
    if (busca) {
      const calculados = buscarAcordes(busca);
      const igual = (m) => m.propio.nombre.toLowerCase().includes(busca.toLowerCase())
        || (m.leido && calculados.some((a) => a.raiz === m.leido.raiz && a.tipo === m.leido.tipo));
      return [...calculados, ...mios.filter(igual)];
    }
    const tipos = GRUPOS.find((g) => g.id === ajustes.tipo)?.tipos ?? (ajustes.tipo === "todos" ? null : [ajustes.tipo]);
    const calza = (a) => !tipos || (a && tipos.includes(a.tipo));
    if (ajustes.nota === "favoritos") {
      return favoritos.map((f) => deClave(f, misAcordes())).filter(Boolean)
        .filter((a) => calza(a.propio ? leerAcorde(a.propio.nombre) : a));
    }
    if (ajustes.nota === "mios") return mios.filter((m) => calza(m.leido));
    const notas = ajustes.nota === "todas" ? Array.from({ length: 12 }, (_, i) => i) : [ajustes.nota];
    return notas.flatMap((raiz) => [
      ...TIPOS.filter((x) => calza({ tipo: x.id })).map((x) => ({ raiz, tipo: x.id, bajo: null })),
      ...mios.filter((m) => m.leido?.raiz === raiz && calza(m.leido)),
    ]);
  }

  // ---------- Tarjetas ----------
  // Primero salen los nombres y después, de a poco, los dibujos: con «Todas» son más de
  // trescientos acordes por calcular y así la app no se traba.
  let cuadro = 0;
  function dibujarTarjetas() {
    cancelAnimationFrame(cuadro);
    const acordes = lista();
    const zona = $("ac-tarjetas");
    zona.innerHTML = acordes.map((a, i) => `
      <button class="ac-tarjeta" data-acorde="${i}" data-clave="${texto(claveDe(a))}">
        <span class="ac-nombre mono">${texto(nombreDe(a))}${a.propio ? `<span class="ac-mio">Mío</span>` : ""}</span>
        <span class="ac-dibujo"></span>
        <span class="ac-fav" aria-hidden="true">${iconos.corazon}</span>
      </button>`).join("") || `<p class="apagado">${$("ac-buscar").value.trim() ? "Sin resultados." : "Nada todavía."}</p>`;
    const botones = [...zona.querySelectorAll("[data-acorde]")];
    botones.forEach((b, i) => {
      b.onclick = () => { elegir(acordes[i]); if (formas[forma]) tocar(formas[forma].trastes); };
      b.oncontextmenu = (e) => menuContextual(e, opcionesDe(acordes[i]));
    });
    marcar();
    let hecho = 0;
    const seguir = () => {
      const limite = performance.now() + 8;
      while (hecho < botones.length && performance.now() < limite) {
        const primera = formasDe(acordes[hecho])[0];
        botones[hecho].querySelector(".ac-dibujo").innerHTML = primera
          ? svgDiagrama(primera.trastes, { cejilla: primera.cejilla, nombre: texto(nombreDe(acordes[hecho])) })
          : `<span class="apagado">—</span>`;
        hecho++;
      }
      if (hecho < botones.length) cuadro = requestAnimationFrame(seguir);
    };
    seguir();
  }

  // Cuál está elegida y cuáles son favoritas, sin volver a dibujar.
  function marcar() {
    const clave = elegido && claveDe(elegido);
    caja.querySelectorAll("[data-clave]").forEach((b) => {
      b.classList.toggle("elegida", b.dataset.clave === clave);
      b.classList.toggle("favorita", favoritos.includes(b.dataset.clave));
    });
  }

  function opcionesDe(acorde) {
    const esFavorito = favoritos.includes(claveDe(acorde));
    const opciones = [{ texto: esFavorito ? "Quitar de favoritos" : "Agregar a favoritos", icono: iconos.corazon, accion: () => alternarFavorito(acorde) }];
    if (acorde.propio) {
      opciones.push({ texto: "Editar", icono: iconos.editar, accion: () => editar(acorde.propio) });
      opciones.push({ texto: "Borrar", icono: iconos.borrar, accion: () => borrar(acorde.propio) });
    }
    return opciones;
  }

  function alternarFavorito(acorde) {
    const clave = claveDe(acorde);
    const estaba = favoritos.includes(clave);
    favoritos = estaba ? favoritos.filter((f) => f !== clave) : [...favoritos, clave];
    guardarFavoritos();
    avisar(`${nombreDe(acorde)}: ${estaba ? "fuera de favoritos" : "en favoritos"}`);
    if (ajustes.nota === "favoritos" && !$("ac-buscar").value.trim()) dibujarTarjetas(); else marcar();
    if (!editando) pintarCorazon();
  }

  async function borrar(propio) {
    if (!(await preguntar({ titulo: `¿Borrar «${propio.nombre}»?`, boton: "Borrar", peligro: true }))) return;
    propios = propios.filter((p) => p.id !== propio.id);
    favoritos = favoritos.filter((f) => f !== `p:${propio.id}`);
    guardarPropios();
    guardarFavoritos();
    if (elegido?.propio?.id === propio.id) elegirPrimero();
    dibujarTarjetas();
  }

  // ---------- El acorde elegido ----------
  function elegir(acorde) {
    editando = false;
    elegido = acorde;
    formas = formasDe(acorde);
    forma = 0;
    dibujarPanel();
    marcar();
  }
  function elegirPrimero() {
    const primero = lista()[0] || { raiz: 0, tipo: "", bajo: null };
    elegir(primero);
  }

  // Las notas con su grado. En un acorde propio se sacan de lo que se pisa.
  function notasDe(acorde) {
    if (!acorde.propio) return notasAcorde(acorde);
    const leido = leerAcorde(acorde.propio.nombre);
    const conocidas = leido ? notasAcorde(leido) : [];
    const suenan = [...new Set(notasQueSuenan(acorde.propio.trastes, afinacion.cuerdas).map((m) => m % 12))];
    return suenan.map((clase) => conocidas.find((n) => n.clase === clase) || { nota: nombreNota(clase, afinacion.bemoles), grado: "", clase });
  }

  function dibujarPanel() {
    const panel = $("ac-panel");
    const nombre = nombreDe(elegido);
    // «C♯» también se llama «D♭»: se dice al lado.
    const otra = elegido.propio ? null : dosNombres(elegido.raiz).find((n) => n !== nombreRaiz(elegido.raiz, elegido.tipo));
    panel.hidden = false;
    panel.innerHTML = `
      <div class="ac-titulo">
        <h3 class="mono">${texto(nombre)}</h3>
        ${otra ? `<span class="apagado mono">${otra}${texto(elegido.tipo)}</span>` : ""}
        ${elegido.propio ? `<span class="ac-mio">Mío</span>` : ""}
        <span class="espacio"></span>
        ${elegido.propio ? `<button class="boton-redondo" id="ac-editar" aria-label="Editar" title="Editar">${iconos.editar}</button><button class="boton-redondo" id="ac-borrar" aria-label="Borrar" title="Borrar">${iconos.borrar}</button>` : ""}
        <button class="corazon" id="ac-favorito">${iconos.corazon}</button>
      </div>
      <div class="ac-grados">${notasDe(elegido).map((n) => `<span><strong class="mono">${n.nota}</strong><small class="mono">${n.grado}</small></span>`).join("")}</div>
      ${formas.length ? `
        <div class="ac-grande" id="ac-grande"></div>
        <div class="ac-oir">
          <button class="boton-herramienta" id="ac-escuchar">${iconos.reproducir}<span>Escuchar</span></button>
          <button class="boton-herramienta" id="ac-notas-sueltas">Nota por nota</button>
        </div>
        ${formas.length > 1 ? `<div class="ac-formas" role="group" aria-label="Posiciones">${formas.map((f, i) => `<button data-forma="${i}" aria-label="Posición ${i + 1}">${svgDiagrama(f.trastes, { cejilla: f.cejilla, nombre: `${texto(nombre)}, posición ${i + 1}` })}</button>`).join("")}</div>` : ""}`
      : `<p class="apagado">No cabe en esta afinación.</p>`}`;
    $("ac-favorito").onclick = () => alternarFavorito(elegido);
    pintarCorazon();
    if (elegido.propio) {
      $("ac-editar").onclick = () => editar(elegido.propio);
      $("ac-borrar").onclick = () => borrar(elegido.propio);
    }
    if (!formas.length) return;
    $("ac-escuchar").onclick = () => tocar(formas[forma].trastes);
    $("ac-notas-sueltas").onclick = () => tocar(formas[forma].trastes, NOTA_POR_NOTA);
    panel.querySelectorAll("[data-forma]").forEach((b) => {
      b.onclick = () => { forma = Number(b.dataset.forma); mostrarForma(); tocar(formas[forma].trastes); };
    });
    mostrarForma();
  }
  function mostrarForma() {
    const f = formas[forma];
    $("ac-grande").innerHTML = svgDiagrama(f.trastes, { dedos: f.dedos, cejilla: f.cejilla, nombre: texto(nombreDe(elegido)) });
    caja.querySelectorAll("[data-forma]").forEach((b) => b.setAttribute("aria-pressed", String(Number(b.dataset.forma) === forma)));
  }
  function pintarCorazon() {
    const b = $("ac-favorito");
    if (!b) return;
    const lleno = favoritos.includes(claveDe(elegido));
    b.classList.toggle("lleno", lleno);
    b.setAttribute("aria-pressed", String(lleno));
    b.setAttribute("aria-label", lleno ? "Quitar de favoritos" : "Agregar a favoritos");
  }

  // ---------- Editor de un acorde propio ----------
  // Parte de la posición que se está viendo (o del propio que se edita). Clic en un traste lo
  // pisa; otro clic lo suelta. Arriba, cada cuerda pasa de al aire (○) a muda (×).
  // El nombre se reconoce solo hasta que Martin escribe el suyo.
  function editar(propio) {
    editando = true;
    const base = propio?.trastes || formas[forma]?.trastes || afinacion.cuerdas.map(() => 0);
    const trastes = [...base];
    const pisados = trastes.filter((f) => f > 0);
    let desde = Math.max(...trastes) <= FILAS_EDITOR ? 1 : Math.min(...pisados);
    let nombreAMano = Boolean(propio);
    const panel = $("ac-panel");
    panel.hidden = false;
    panel.innerHTML = `
      <div class="ac-titulo"><h3>${propio ? "Editar acorde" : "Agregar un acorde"}</h3></div>
      <label class="ac-campo">Nombre<input type="text" class="mono" id="ac-ed-nombre" maxlength="20" autocomplete="off" spellcheck="false"></label>
      <div class="ac-campo" role="group" aria-label="Traste inicial">Traste inicial
        <span class="ac-desde"><button class="boton-redondo" id="ac-ed-menos" aria-label="Bajar el traste inicial">−</button><strong class="mono" id="ac-ed-desde"></strong><button class="boton-redondo" id="ac-ed-mas" aria-label="Subir el traste inicial">+</button></span>
      </div>
      <div class="ac-mastil" id="ac-mastil" style="--n:${trastes.length}">
        ${trastes.map((_, i) => `<button class="ac-arriba" data-cuerda="${i}"></button>`).join("")}
        ${Array.from({ length: FILAS_EDITOR }, (_, fila) => trastes.map((_, i) => `<button class="ac-casilla" data-cuerda="${i}" data-fila="${fila}"><span></span></button>`).join("")).join("")}
      </div>
      <div class="botones">
        <button class="boton" id="ac-escuchar">Escuchar</button>
        <span class="espacio"></span>
        <button class="boton" id="ac-ed-cancelar">Cancelar</button>
        <button class="boton principal" id="ac-ed-guardar">Guardar</button>
      </div>`;
    const campo = $("ac-ed-nombre");
    campo.value = propio ? propio.nombre : "";

    function pintar() {
      if (!nombreAMano) campo.value = reconocer(trastes, afinacion.cuerdas);
      $("ac-ed-desde").textContent = desde;
      $("ac-ed-menos").disabled = desde <= 1;
      $("ac-ed-mas").disabled = desde + FILAS_EDITOR - 1 >= MAX_TRASTE;
      $("ac-mastil").classList.toggle("con-cejuela", desde === 1);
      const cuerda = (i) => `${nombreNota(afinacion.cuerdas[i], afinacion.bemoles)}, ${trastes.length - i}ª cuerda`;
      panel.querySelectorAll(".ac-arriba").forEach((b, i) => {
        const f = trastes[i];
        b.textContent = f < 0 ? "×" : f === 0 ? "○" : "";
        b.setAttribute("aria-label", `${cuerda(i)}: ${f < 0 ? "muda" : f === 0 ? "al aire" : `traste ${f}`}`);
      });
      panel.querySelectorAll(".ac-casilla").forEach((b) => {
        const i = Number(b.dataset.cuerda);
        const f = desde + Number(b.dataset.fila);
        b.setAttribute("aria-pressed", String(trastes[i] === f));
        b.setAttribute("aria-label", `${cuerda(i)}, traste ${f}`);
      });
      revisar();
    }
    const revisar = () => { $("ac-ed-guardar").disabled = !campo.value.trim() || trastes.every((f) => f < 0); };
    campo.oninput = () => { nombreAMano = campo.value.trim() !== ""; revisar(); };
    panel.querySelectorAll(".ac-arriba").forEach((b, i) => { b.onclick = () => { trastes[i] = trastes[i] === 0 ? -1 : 0; pintar(); }; });
    panel.querySelectorAll(".ac-casilla").forEach((b) => {
      b.onclick = () => {
        const i = Number(b.dataset.cuerda);
        const f = desde + Number(b.dataset.fila);
        trastes[i] = trastes[i] === f ? 0 : f;
        pintar();
      };
    });
    // Mover el traste inicial corre también lo que ya está pisado: la misma forma, más arriba.
    const correr = (d) => {
      const max = Math.max(...trastes);
      if (max > 0 && max + d > MAX_TRASTE) return;
      desde += d;
      trastes.forEach((f, i) => { if (f > 0) trastes[i] = f + d; });
      pintar();
    };
    $("ac-ed-menos").onclick = () => correr(-1);
    $("ac-ed-mas").onclick = () => correr(1);
    $("ac-escuchar").onclick = () => tocar(trastes);
    $("ac-ed-cancelar").onclick = () => elegir(propio ? { propio } : elegido);
    $("ac-ed-guardar").onclick = () => {
      const nuevo = {
        id: propio?.id || Date.now().toString(36), nombre: campo.value.trim(),
        instrumento: ajustes.instrumento, cuerdas: [...afinacion.cuerdas], trastes: [...trastes],
      };
      propios = propio ? propios.map((p) => (p.id === nuevo.id ? nuevo : p)) : [...propios, nuevo];
      guardarPropios();
      avisar(`Acorde «${nuevo.nombre}» guardado`);
      elegir({ propio: nuevo });
      dibujarTarjetas();
    };
    pintar();
    panel.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }
  $("ac-agregar").onclick = () => editar(null);

  // ---------- Instrumento y afinación ----------
  function elegirAfinacion(id) {
    const plantillas = leerPlantillas(localStorage.getItem("afinador.plantillas"));
    const todas = afinacionesDe(ajustes.instrumento, plantillas);
    afinacion = todas.find((a) => a.id === id) || todas[0];
    ajustes.afinacion[ajustes.instrumento] = afinacion.id;
    guardar();
    cache.clear();
    $("ac-afinacion").innerHTML = `<span>${texto(afinacion.nombre)}</span><span class="apagado mono">${texto(resumen(afinacion))}</span>${iconos.abajo}`;
    $("ac-afinacion").setAttribute("aria-label", `Afinación: ${afinacion.nombre}`);
    $("ac-afinacion").onclick = (e) => {
      e.stopPropagation();
      const r = e.currentTarget.getBoundingClientRect();
      menuContextual({ clientX: r.left, clientY: r.bottom + 6 }, todas.map((a) => ({
        texto: a.nombre, detalle: resumen(a), marca: a.id === afinacion.id, accion: () => elegirAfinacion(a.id),
      })));
    };
    dibujarTarjetas();
    // El mismo acorde en la afinación nueva; uno propio solo vale en la suya.
    if (elegido && !elegido.propio) elegir(elegido); else elegirPrimero();
  }
  function elegirInstrumento(id) {
    ajustes.instrumento = id;
    caja.querySelectorAll("[data-instrumento]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.instrumento === id)));
    elegirAfinacion(ajustes.afinacion[id]);
  }
  caja.querySelectorAll("[data-instrumento]").forEach((b) => { b.onclick = () => elegirInstrumento(b.dataset.instrumento); });

  let relojBuscar = null;
  $("ac-buscar").oninput = () => {
    clearTimeout(relojBuscar);
    relojBuscar = setTimeout(() => {
      dibujarTarjetas();
      if ($("ac-buscar").value.trim() && lista().length) elegirPrimero(); // lo escrito queda a la vista
    }, 150);
  };

  // Intro baja a los resultados, como en los demás buscadores.
  $("ac-buscar").onkeydown = (e) => {
    if (e.key !== "Enter") return;
    e.preventDefault();
    clearTimeout(relojBuscar);
    dibujarTarjetas();
    const primera = caja.querySelector("[data-acorde]");
    if (primera) { elegirPrimero(); primera.focus(); }
  };

  dibujarFiltros();
  elegirInstrumento(ajustes.instrumento);

  return () => {
    clearTimeout(relojBuscar);
    cancelAnimationFrame(cuadro);
    callarAcorde();
    caja.innerHTML = "";
  };
}
