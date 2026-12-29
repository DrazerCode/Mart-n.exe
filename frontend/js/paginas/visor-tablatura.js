// visor-tablatura.js: la tablatura de una canción, al lado de su letra en el Cancionero (0.10.12).
// Se ve y se practica (practica-tablatura.js); para editarla se abre en Ensayo › Tablaturas.
import { iconos } from "../iconos.js";
import { texto } from "../formato.js";
import { menuContextual } from "../aviso.js";
import { INSTRUMENTOS } from "../ensayo/afinaciones.js";
import { Editor } from "../ensayo/tablatura.js";
import { HojaTablatura } from "../ensayo/tablatura-hoja.js";
import { guardarAjustes, leerAjustes } from "../ensayo/tablatura-ajustes.js";
import { Practica, htmlPractica } from "./practica-tablatura.js";

// opciones(tablatura): el menú ⋯. alElegir(tablatura): eligió otra. cejilla(tablatura): semitonos.
// Devuelve { poner(lista, id), retocar(), activo, soltar() }.
export function montarVisor(caja, { opciones, alElegir, cejilla }) {
  const ajustes = leerAjustes();
  let lista = [];
  let t = null, ed = null, hoja = null, practica = null;
  const $ = (id) => caja.querySelector(`#${id}`);

  function dibujar() {
    caja.innerHTML = `
      <div class="cn-visor-cabecera">
        <button class="boton-redondo acento" id="cv-escuchar"></button>
        ${lista.length > 1
          ? `<button class="boton-herramienta cn-grupo" id="cv-cual" title="Otra tablatura"><span>${texto(t.titulo)}</span>${iconos.abajo}</button>`
          : `<strong class="cn-visor-titulo">${texto(t.titulo)}</strong>`}
        <span class="espacio"></span>
        <span class="apagado mono" id="cv-donde"></span>
        <button class="boton-redondo" id="cv-opciones" title="Más" aria-label="Más opciones de la tablatura">⋯</button>
      </div>
      <div class="cn-visor-practica">${htmlPractica("cv-")}</div>
      <div class="tb-hoja cn-visor-hoja" tabindex="0" role="application" aria-label="Tablatura"><div class="tb-papel"></div></div>`;
    const zona = caja.querySelector(".cn-visor-hoja");
    const papel = caja.querySelector(".tb-papel");
    hoja = new HojaTablatura(papel);
    hoja.dibujar(ed);
    practica = new Practica({
      pre: "cv-", raiz: caja, t, ed, hoja, zona, papel, ajustes, clicToca: true,
      recordar: () => guardarAjustes({ metronomo: ajustes.metronomo, entrada: ajustes.entrada }),
      cejilla: () => cejilla(t),
      donde: (que) => { $("cv-donde").textContent = que || ""; },
    });
    zona.onkeydown = alTeclear;
    const debajo = (e) => { e.stopPropagation(); const r = e.currentTarget.getBoundingClientRect(); return { clientX: r.left, clientY: r.bottom + 6 }; };
    $("cv-opciones").onclick = (e) => menuContextual(debajo(e), opciones(t));
    if (lista.length > 1) $("cv-cual").onclick = (e) => menuContextual(debajo(e), lista.map((x) => ({
      texto: x.titulo, detalle: INSTRUMENTOS.find((i) => i.id === x.instrumento)?.nombre, marca: x === t, accion: () => { poner(lista, x.id); alElegir(x); },
    })));
  }

  // Con el foco en la tablatura, las mismas teclas de practicar que en su editor.
  function alTeclear(e) {
    if (e.ctrlKey || e.altKey || e.metaKey) return;
    const paso = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
    const hacer = paso && e.shiftKey ? () => practica.extenderTramo(paso)
      : paso ? () => {
        ed.ir(Math.max(0, Math.min(ed.compases.length - 1, ed.cursor.m + paso)), 0);
        if (practica.activo) practica.tocar(); else hoja.marcar(ed.cursor.m, 0);
      }
      : { " ": () => practica.escuchar(), l: () => practica.alternar("repetir"), m: () => practica.alternar("metronomo"), e: () => practica.alternar("entrada"),
        Escape: () => { if (practica.activo) practica.parar(); else if (practica.hayTramo) practica.quitarTramo(); else $("cv-escuchar").focus(); } }[e.key.length === 1 ? e.key.toLowerCase() : e.key];
    if (!hacer) return; // las demás siguen a teclado/atajos.js
    e.preventDefault();
    if (!e.repeat || paso) hacer();
  }

  // Muestra la de ese id, o la primera. Sin lista, queda vacío.
  function poner(nuevas, id) {
    practica?.soltar();
    practica = hoja = null;
    lista = nuevas;
    t = lista.find((x) => x.id === id) || lista[0] || null;
    ed = t && new Editor(t);
    if (t) dibujar(); else caja.innerHTML = "";
  }

  let porDibujar = 0;
  const vigia = new ResizeObserver(() => {
    cancelAnimationFrame(porDibujar);
    porDibujar = requestAnimationFrame(() => { if (hoja && !caja.hidden && caja.isConnected && hoja.cambioElAncho) { hoja.dibujar(ed); practica.alDibujar(); } });
  });
  vigia.observe(caja);

  return {
    poner,
    retocar: () => practica?.retocar(),
    get activo() { return Boolean(practica?.activo); },
    soltar: () => { cancelAnimationFrame(porDibujar); vigia.disconnect(); practica?.soltar(); practica = hoja = null; },
  };
}
