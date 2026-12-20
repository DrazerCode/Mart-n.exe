// karaoke.js: la pantalla Karaoke (v0.7, 0.6.3), encima de todo.
//
// Letra grande al centro con la portada difuminada de fondo. La línea que suena
// se va «pintando» de izquierda a derecha según el tiempo hasta la siguiente.
// - Quitar voz: al tiro, el motor resta un canal del otro (ver motor.js); en paralelo
//   la IA separa la canción (separar-voz.js) y, cuando termina, suena la pista sin
//   voz de la IA. La próxima vez ya está guardada. Solo mientras el karaoke está
//   abierto; la elección se recuerda (localStorage karaoke.sinVoz).
// - Desfase: si la letra va adelantada o atrasada, se corrige de a 0,1 s y se
//   recuerda por canción (localStorage karaoke.desfase.<id>).
// Esc cierra; espacio pausa.
import { reproductor, urlPortada } from "./motor-audio/reproductor.js";
import { llamar } from "./go.js";
import { iconos } from "./iconos.js";
import { texto } from "./formato.js";
import { confirmar } from "./aviso.js";
import { leerLetra, lineaActual } from "./coleccion/letra.js";
import { separarVoz, seguirSeparacion, tieneSinVoz, urlSinVoz, prepararParaKaraoke, enFila } from "./separar-voz.js";

let abierto = null; // función para cerrar

export const karaokeAbierto = () => !!abierto;

const claveDesfase = (id) => `karaoke.desfase.${id}`;
const leerDesfase = (id) => Number(localStorage.getItem(claveDesfase(id)) || 0);
const textoDesfase = (d) => (d === 0 ? "0 s" : `${d > 0 ? "+" : "−"}${Math.abs(d).toFixed(1).replace(".", ",")} s`);

export function abrirKaraoke() {
  if (abierto) return abierto();
  const caja = document.createElement("div");
  caja.className = "karaoke";
  caja.setAttribute("role", "dialog");
  caja.setAttribute("aria-label", "Karaoke");
  caja.innerHTML = `
    <div class="karaoke-fondo" id="k-fondo"></div>
    <header class="karaoke-cabecera">
      <div class="karaoke-cancion"><div class="mini-portada" id="k-portada"></div>
        <div><div class="fila-titulo" id="k-titulo"></div><div class="apagado" id="k-artista"></div></div></div>
      <button class="br-boton" id="k-cerrar" title="Cerrar (Esc)" aria-label="Cerrar karaoke">${iconos.quitar}</button>
    </header>
    <div class="karaoke-letra" id="k-letra"></div>
    <footer class="karaoke-controles">
      <button class="br-boton" id="k-anterior" title="Anterior">${iconos.anterior}</button>
      <button class="br-boton grande" id="k-tocar" title="Reproducir / pausa"></button>
      <button class="br-boton" id="k-siguiente" title="Siguiente">${iconos.siguiente}</button>
      <span class="karaoke-separador"></span>
      <button class="boton chico" id="k-voz" aria-pressed="false">${iconos.microfono}Quitar voz</button>
      <button class="boton chico" id="k-fiesta" aria-pressed="false" title="Quitar la voz de todo lo que viene en la cola">Modo fiesta</button>
      <span class="karaoke-ia apagado" id="k-ia"></span>
      <span class="karaoke-desfase" title="Desfase de la letra (se recuerda por canción)">
        <button class="boton chico" id="k-menos" aria-label="Letra antes">−</button>
        <button class="boton chico" id="k-desfase" title="Volver a 0"></button>
        <button class="boton chico" id="k-mas" aria-label="Letra después">+</button>
      </span>
    </footer>`;
  document.body.append(caja);
  const $ = (id) => caja.querySelector("#" + id);

  let letra = { lineas: [], sincronizada: false };
  let id = null;
  let desfase = 0;
  let actual = -2;
  let pedido = 0;

  // ----- Quitar voz -----
  let sinVoz = localStorage.getItem("karaoke.sinVoz") === "si";
  const pintarVoz = () => {
    $("k-voz").setAttribute("aria-pressed", String(sinVoz));
    $("k-voz").classList.toggle("encendido", sinVoz);
  };
  reproductor.quitarVoz(sinVoz);
  pintarVoz();
  $("k-voz").onclick = (e) => {
    sinVoz = !sinVoz;
    localStorage.setItem("karaoke.sinVoz", sinVoz ? "si" : "no");
    reproductor.quitarVoz(sinVoz);
    pintarVoz();
    confirmar(e.currentTarget, sinVoz ? "Voz quitada" : "Voz de vuelta");
    if (sinVoz) { usarIA(); prepararCola(); }
    else reproductor.ponerPistaSinVoz(null);
    pintarIA();
  };

  // ----- Quitar voz con IA -----
  let fiesta = localStorage.getItem("karaoke.fiesta") === "si";
  let estadoIA = { fase: "libre" };
  const pct = (x) => `${Math.round((x || 0) * 100)} %`;
  function pintarIA() {
    const e = estadoIA;
    let t = "";
    if (!sinVoz || id == null) t = "";
    else if (reproductor.conPistaSinVoz) t = "Voz quitada con IA";
    else if (e.fase === "descargando") t = `Descargando la IA · ${pct(e.avance)}`;
    else if (e.id !== id) t = "";
    else if (e.fase === "cargando") t = "Preparando la IA…";
    else if (e.fase === "leyendo") t = "Leyendo la canción…";
    else if (e.fase === "separando") t = `Separando la voz con IA · ${pct(e.avance)}${e.gpu === false ? " · sin tarjeta de video, va lento" : ""}`;
    else if (e.fase === "guardando") t = "Guardando…";
    else if (e.fase === "error") t = "La IA no pudo con esta canción";
    const faltan = enFila() - (e.id === id && !["lista", "error"].includes(e.fase) ? 1 : 0);
    if (fiesta && sinVoz && faltan > 0) t = [t, `${faltan} ${faltan === 1 ? "canción" : "canciones"} en preparación`].filter(Boolean).join(" · ");
    $("k-ia").textContent = t;
    $("k-ia").title = e.fase === "error" && e.id === id ? e.mensaje || "" : "";
  }
  const dejarIA = seguirSeparacion((e) => { estadoIA = e; pintarIA(); });

  // ----- Modo fiesta (0.6.6): lo que viene en la cola se va separando antes de que suene -----
  const pintarFiesta = () => {
    $("k-fiesta").setAttribute("aria-pressed", String(fiesta));
    $("k-fiesta").classList.toggle("encendido", fiesta);
  };
  const proximas = () => {
    const { orden, pos } = reproductor.cola;
    return orden.slice(pos + 1).map((e) => e.cancion.id);
  };
  const prepararCola = () => { if (fiesta && sinVoz) prepararParaKaraoke(proximas()); };
  $("k-fiesta").onclick = (e) => {
    fiesta = !fiesta;
    localStorage.setItem("karaoke.fiesta", fiesta ? "si" : "no");
    if (fiesta && !sinVoz) $("k-voz").click(); // la fiesta es sin voz
    pintarFiesta();
    prepararCola();
    pintarIA();
    confirmar(e.currentTarget, fiesta ? "Modo fiesta: la cola se va preparando" : "Modo fiesta apagado");
  };
  pintarFiesta();
  async function usarIA() {
    const mio = id;
    if (mio == null || !sinVoz) return;
    if (!(await tieneSinVoz(mio))) {
      try {
        await separarVoz(mio);
      } catch {
        return pintarIA(); // queda el método de siempre
      }
    }
    if (mio !== id || !sinVoz || !caja.isConnected) return;
    await reproductor.ponerPistaSinVoz(urlSinVoz(mio));
    pintarIA();
  }

  // ----- Desfase -----
  const pintarDesfase = () => { $("k-desfase").textContent = textoDesfase(desfase); };
  const moverDesfase = (d, boton) => {
    desfase = Math.round((d) * 10) / 10;
    if (id != null) {
      if (desfase) localStorage.setItem(claveDesfase(id), String(desfase));
      else localStorage.removeItem(claveDesfase(id));
    }
    pintarDesfase();
    actual = -2;
    mover(true);
    confirmar(boton);
  };
  $("k-menos").onclick = (e) => moverDesfase(desfase - 0.1, e.currentTarget);
  $("k-mas").onclick = (e) => moverDesfase(desfase + 0.1, e.currentTarget);
  $("k-desfase").onclick = (e) => moverDesfase(0, e.currentTarget);

  // ----- Controles -----
  const pintarTocar = () => { $("k-tocar").innerHTML = reproductor.sonando ? iconos.pausa : iconos.reproducir; };
  $("k-tocar").onclick = (e) => { confirmar(e.currentTarget); reproductor.alternar(); };
  $("k-anterior").onclick = (e) => { confirmar(e.currentTarget); reproductor.anterior(); };
  $("k-siguiente").onclick = (e) => { confirmar(e.currentTarget); reproductor.siguiente(); };
  $("k-cerrar").onclick = () => cerrar();

  // ----- Canción y letra -----
  async function cargar() {
    const c = reproductor.actual;
    if (c?.id === id) return;
    id = c?.id ?? null;
    reproductor.ponerPistaSinVoz(null);
    usarIA();
    desfase = id != null ? leerDesfase(id) : 0;
    pintarDesfase();
    $("k-titulo").textContent = c?.titulo || "No suena nada";
    $("k-artista").textContent = c?.artista || "";
    const portada = urlPortada(c, 600);
    $("k-portada").innerHTML = portada ? `<img src="${portada}" alt="">` : "";
    $("k-fondo").style.backgroundImage = portada ? `url("${portada}")` : "";
    letra = { lineas: [], sincronizada: false };
    actual = -2;
    if (!c) return pintarLetra("");
    $("k-letra").innerHTML = `<p class="apagado karaoke-aviso">Cargando la letra…</p>`;
    const yo = ++pedido;
    const crudo = await llamar("musica.Servicio.Letra", c.id).catch(() => "");
    if (yo !== pedido || !caja.isConnected) return;
    letra = leerLetra(crudo);
    pintarLetra();
  }

  function pintarLetra() {
    const cont = $("k-letra");
    if (!letra.lineas.length) {
      cont.innerHTML = `<p class="apagado karaoke-aviso">${id == null ? "No suena nada." : "Esta canción no tiene letra todavía."}</p>`;
      return;
    }
    cont.classList.toggle("sincronizada", letra.sincronizada);
    cont.innerHTML = `<div class="karaoke-lineas" id="k-lineas">${letra.lineas
      .map((l, i) => `<p data-i="${i}">${l.texto ? `<span>${texto(l.texto)}</span>` : '<span class="apagado">♪</span>'}</p>`)
      .join("")}</div>`;
    if (letra.sincronizada) {
      cont.querySelectorAll("p[data-i]").forEach((p) => {
        p.onclick = () => reproductor.buscar(Math.max(0, letra.lineas[Number(p.dataset.i)].t - desfase));
      });
    }
    mover(true);
  }

  // mover: marca la línea que suena, la centra y pinta su avance.
  function mover(salto = false) {
    if (!letra.sincronizada) return;
    const t = (reproductor.motor?.actual ?? 0) + desfase;
    const i = lineaActual(letra.lineas, t);
    const cont = $("k-lineas");
    if (!cont) return;
    if (i !== actual) {
      const lejos = salto || Math.abs(i - actual) > 2;
      actual = i;
      cont.querySelectorAll("p").forEach((p, k) => {
        p.classList.toggle("pasada", k < i);
        p.classList.toggle("actual", k === i);
        p.classList.toggle("proxima", k === i + 1);
      });
      const p = cont.querySelector(`p[data-i="${i}"]`);
      const caja = $("k-letra");
      const top = p ? p.offsetTop - caja.clientHeight / 2 + p.clientHeight / 2 : 0;
      caja.scrollTo({ top, behavior: lejos ? "auto" : "smooth" });
    }
    const p = cont.querySelector("p.actual");
    if (p) {
      const ini = letra.lineas[i].t;
      const fin = letra.lineas[i + 1]?.t ?? ini + 4;
      // La línea se termina de pintar un poco antes de la siguiente (se canta antes del silencio).
      const avance = Math.min(1, Math.max(0, (t - ini) / Math.max(0.5, Math.min(fin - ini, 8) * 0.9)));
      p.style.setProperty("--avance", `${(avance * 100).toFixed(1)}%`);
    }
  }

  // El evento «tiempo» llega ~4 veces por segundo: para que el pintado sea suave se usa un reloj propio.
  let cuadro = 0;
  const animar = () => { mover(); cuadro = requestAnimationFrame(animar); };
  cuadro = requestAnimationFrame(animar);

  const alCambio = () => { cargar(); prepararCola(); };
  const alEstado = () => pintarTocar();
  reproductor.addEventListener("cambio", alCambio);
  reproductor.addEventListener("estado", alEstado);
  const teclas = (e) => {
    if (e.key === "Escape") { e.stopImmediatePropagation(); cerrar(); }
  };
  document.addEventListener("keydown", teclas, true);

  function cerrar() {
    cancelAnimationFrame(cuadro);
    reproductor.removeEventListener("cambio", alCambio);
    reproductor.removeEventListener("estado", alEstado);
    document.removeEventListener("keydown", teclas, true);
    reproductor.quitarVoz(false);
    reproductor.ponerPistaSinVoz(null);
    dejarIA();
    caja.remove();
    abierto = null;
    document.dispatchEvent(new CustomEvent("karaoke", { detail: { abierto: false } }));
  }
  abierto = cerrar;
  pintarTocar();
  cargar();
  prepararCola();
  $("k-tocar").focus();
  document.dispatchEvent(new CustomEvent("karaoke", { detail: { abierto: true } }));
}
