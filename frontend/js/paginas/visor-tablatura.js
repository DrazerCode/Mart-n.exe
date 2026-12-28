// visor-tablatura.js: la tablatura de una canción, al lado de su letra en el Cancionero (0.10.12).
// Se ve y se escucha; para editarla se abre en Ensayo › Tablaturas.
import { iconos } from "../iconos.js";
import { texto } from "../formato.js";
import { avisar, menuContextual } from "../aviso.js";
import { INSTRUMENTOS } from "../ensayo/afinaciones.js";
import { Editor, eventoEn, guionDe, mismoLugar } from "../ensayo/tablatura.js";
import { HojaTablatura } from "../ensayo/tablatura-hoja.js";
import { Toque } from "../ensayo/tablatura-sonido.js";
import { salidaDeMusica } from "../ensayo/salida-musica.js";

const VELOCIDAD = { min: 25, max: 150, paso: 5 };

// opciones(tablatura): el menú ⋯. Devuelve { poner(lista, id), activo, soltar() }.
export function montarVisor(caja, { opciones, alElegir }) {
  const toque = new Toque(salidaDeMusica());
  let lista = [];
  let t = null, ed = null, hoja = null;
  let velocidad = 100;
  let guion = null, cuadro = 0, va = -1, reloj = 0;
  const $ = (id) => caja.querySelector(`#${id}`);

  function pintarBoton() {
    const b = $("cn-tocar-tablatura");
    b.innerHTML = toque.activo ? iconos.pausa : iconos.reproducir;
    b.title = toque.activo ? "Detener" : "Escuchar la tablatura";
    b.setAttribute("aria-label", b.title);
  }
  function parar() {
    toque.detener();
    dejarDeSeguir();
  }
  function dejarDeSeguir() {
    cancelAnimationFrame(cuadro);
    va = -1;
    if (!hoja) return;
    hoja.marcar();
    pintarBoton();
  }
  toque.alTerminar = dejarDeSeguir;

  function sonar(nuevo, desde) {
    toque.tocar(nuevo, { desde, la: Number(localStorage.getItem("afinador.la")) || 440, alSonar: () => { guion = nuevo; va = -1; } })
      .catch((e) => { dejarDeSeguir(); avisar(`No se pudo tocar: ${e.message}`); });
    pintarBoton();
    cancelAnimationFrame(cuadro);
    seguir();
  }
  const armar = () => guionDe({ ...t, compases: ed.compases, bpm: (t.bpm * velocidad) / 100 });
  function tocarDesde(m = 0, b = 0) {
    const nuevo = armar();
    if (!nuevo.eventos.length) return avisar("Esa tablatura está vacía");
    const s = nuevo.eventos.find((e) => e.m > m || (e.m === m && e.b >= b))?.s || 0;
    sonar(nuevo, () => s);
  }
  function seguir() {
    if (!toque.activo) return;
    toque.seguirVolumen();
    const s = toque.lugar?.segundo;
    const i = s == null || !guion ? -1 : eventoEn(guion.eventos, s + 0.01);
    if (i !== va && i >= 0) {
      va = i;
      hoja.marcar(guion.eventos[i].m, guion.eventos[i].b);
    }
    cuadro = requestAnimationFrame(seguir);
  }
  function ponerVelocidad(v) {
    velocidad = Math.min(VELOCIDAD.max, Math.max(VELOCIDAD.min, v));
    $("cn-velocidad-tablatura").textContent = `${velocidad} %`;
    clearTimeout(reloj);
    reloj = setTimeout(() => {
      if (!toque.activo || !guion) return;
      const antes = guion, nuevo = armar(), s = toque.lugar?.segundo ?? 0;
      sonar(nuevo, () => mismoLugar(antes, nuevo, toque.lugar?.segundo ?? s));
    }, 150);
  }

  function dibujar() {
    caja.innerHTML = `
      <div class="cn-visor-cabecera">
        <button class="boton-redondo acento" id="cn-tocar-tablatura"></button>
        ${lista.length > 1
          ? `<button class="boton-herramienta cn-grupo" id="cn-cual-tablatura" title="Otra tablatura"><span>${texto(t.titulo)}</span>${iconos.abajo}</button>`
          : `<strong class="cn-visor-titulo">${texto(t.titulo)}</strong>`}
        <span class="espacio"></span>
        <div class="cn-paso" role="group" aria-label="Velocidad de la tablatura">
          <button class="boton-redondo" id="cn-tablatura-lento" aria-label="Más lento">−</button>
          <button class="mono cn-valor" id="cn-velocidad-tablatura" title="Volver a 100 %"></button>
          <button class="boton-redondo" id="cn-tablatura-rapido" aria-label="Más rápido">+</button>
        </div>
        <button class="boton-redondo" id="cn-opciones-tablatura" title="Más" aria-label="Más opciones de la tablatura">⋯</button>
      </div>
      <div class="tb-hoja cn-visor-hoja"><div class="tb-papel"></div></div>`;
    hoja = new HojaTablatura(caja.querySelector(".tb-papel"));
    hoja.dibujar(ed);
    const debajo = (e) => { e.stopPropagation(); const r = e.currentTarget.getBoundingClientRect(); return { clientX: r.left, clientY: r.bottom + 6 }; };
    $("cn-tocar-tablatura").onclick = () => (toque.activo ? parar() : tocarDesde());
    $("cn-tablatura-lento").onclick = () => ponerVelocidad(velocidad - VELOCIDAD.paso);
    $("cn-tablatura-rapido").onclick = () => ponerVelocidad(velocidad + VELOCIDAD.paso);
    $("cn-velocidad-tablatura").onclick = () => ponerVelocidad(100);
    $("cn-opciones-tablatura").onclick = (e) => menuContextual(debajo(e), opciones(t));
    if (lista.length > 1) $("cn-cual-tablatura").onclick = (e) => menuContextual(debajo(e), lista.map((x) => ({
      texto: x.titulo, detalle: INSTRUMENTOS.find((i) => i.id === x.instrumento)?.nombre, marca: x === t, accion: () => { poner(lista, x.id); alElegir(x); },
    })));
    // Un clic la toca desde ahí.
    caja.querySelector(".cn-visor-hoja").onclick = (e) => { const p = hoja.puntoDe(e); if (p) tocarDesde(p.m, p.b); };
    ponerVelocidad(velocidad);
    pintarBoton();
  }

  // Muestra la de ese id, o la primera. Sin lista, queda vacío.
  function poner(nuevas, id) {
    if (hoja) parar();
    clearTimeout(reloj);
    lista = nuevas;
    const antes = t;
    t = lista.find((x) => x.id === id) || lista[0] || null;
    if (t !== antes) velocidad = 100;
    guion = null;
    ed = t && new Editor(t);
    if (t) dibujar(); else { hoja = null; caja.innerHTML = ""; }
  }

  let porDibujar = 0;
  const vigia = new ResizeObserver(() => {
    cancelAnimationFrame(porDibujar);
    porDibujar = requestAnimationFrame(() => { if (hoja && !caja.hidden && caja.isConnected && hoja.cambioElAncho) hoja.dibujar(ed); });
  });
  vigia.observe(caja);

  return {
    poner,
    get activo() { return toque.activo; },
    soltar: () => { clearTimeout(reloj); cancelAnimationFrame(porDibujar); vigia.disconnect(); if (hoja) parar(); hoja = null; },
  };
}
