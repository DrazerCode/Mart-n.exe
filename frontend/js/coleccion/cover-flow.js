// cover-flow.js: el Cover Flow 3D clásico (como el del iPod/iTunes).
//
// Escenario negro; la portada del centro va de frente y adelante; las demás se
// apilan a los lados, muy inclinadas (72°), con un reflejo fuerte abajo.
// Solo se dibujan las portadas cercanas al centro (±VENTANA): así anda igual
// de suave con 100 o con 2.000 discos.
//
// Se mueve con: clic en una portada, flechas ← →, Inicio/Fin, rueda del mouse,
// arrastrar, y la barra de abajo (la maneja coleccion.js con irA()).
import { texto } from "../formato.js";
import { iconos } from "../iconos.js";

const VENTANA = 12;   // portadas dibujadas a cada lado
const INVISIBLE = 9;  // desde esta distancia ya no se ven (se desvanecen)
const LADO = 220;     // tamaño de una portada en px

// Dónde va cada portada según su distancia al centro (mismos números que la maqueta).
function transformacion(d) {
  if (d === 0) return "translateX(0) translateZ(90px) rotateY(0deg)";
  const s = Math.sign(d), ad = Math.abs(d);
  return `translateX(${s * (190 + (ad - 1) * 36)}px) translateZ(-230px) rotateY(${-s * 72}deg)`;
}

export function crearCoverFlow(escenario, { alCambiar, alPulsarCentro }) {
  let discos = [];
  let idx = 0;
  const elementos = new Map(); // id del disco → <button>

  escenario.classList.add("cf-escenario");
  escenario.tabIndex = 0;

  // La portada y su reflejo (una copia dada vuelta que se funde con el negro).
  // Se hace a mano y no con -webkit-box-reflect porque WebKitGTK (Linux) no
  // aplica el degradado del reflejo.
  function portadaHTML(d) {
    const cara = d.portada
      ? `<img src="/medios/portada/${d.portada}/600" alt="" draggable="false">`
      : `<span class="cf-sin-portada" style="background:${d.color || "#39372E"}">${iconos.nota}<b>${texto(d.artista)}</b></span>`;
    return `${cara}<span class="cf-reflejo" aria-hidden="true">${cara}</span>`;
  }

  function dibujar({ animar = true } = {}) {
    const desde = Math.max(0, idx - VENTANA), hasta = Math.min(discos.length - 1, idx + VENTANA);
    const visibles = new Set();
    for (let j = desde; j <= hasta; j++) {
      const d = discos[j];
      visibles.add(d.id);
      let el = elementos.get(d.id);
      const nuevo = !el;
      if (nuevo) {
        el = document.createElement("button");
        el.className = "cf-portada";
        el.type = "button";
        el.tabIndex = -1;
        el.setAttribute("aria-label", `${d.titulo}, ${d.artista}`);
        el.innerHTML = portadaHTML(d);
        el.onclick = () => (discos[idx]?.id === d.id ? alPulsarCentro?.(d) : irA(discos.findIndex((x) => x.id === d.id)));
        escenario.append(el);
        elementos.set(d.id, el);
      }
      const dist = j - idx;
      if (nuevo || !animar) el.style.transition = "none";
      el.style.transform = transformacion(dist);
      el.style.zIndex = String(100 - Math.abs(dist));
      el.style.opacity = Math.abs(dist) > INVISIBLE ? "0" : "1";
      el.classList.toggle("centro", dist === 0);
      if (nuevo || !animar) { el.offsetWidth; el.style.transition = ""; } // aplicar sin animación y luego reactivarla
    }
    for (const [id, el] of elementos) {
      if (!visibles.has(id)) { el.remove(); elementos.delete(id); }
    }
  }

  function irA(nuevo, { avisar = true } = {}) {
    if (!discos.length) return;
    nuevo = Math.max(0, Math.min(discos.length - 1, nuevo));
    if (nuevo === idx && elementos.size) return;
    idx = nuevo;
    dibujar();
    if (avisar) alCambiar?.(discos[idx], idx);
  }

  // Teclado
  function alTeclear(e) {
    // Solo si se ve y el foco está en él o en ninguna parte (en un botón, las flechas mueven
    // el foco: teclado/foco.js).
    const libre = e.target === document.body || e.target.id === "pagina" || escenario.contains(e.target);
    if (!libre || !escenario.getClientRects().length) return;
    if (e.ctrlKey || e.altKey || e.metaKey || e.shiftKey) return;
    const pasos = { ArrowLeft: -1, ArrowRight: 1, PageUp: -5, PageDown: 5 };
    if (e.key in pasos) { e.preventDefault(); irA(idx + pasos[e.key]); }
    else if (e.key === "Home") { e.preventDefault(); irA(0); }
    else if (e.key === "End") { e.preventDefault(); irA(discos.length - 1); }
    else if (e.key === "Enter" && e.target.tagName !== "BUTTON") alPulsarCentro?.(discos[idx]);
  }
  document.addEventListener("keydown", alTeclear);

  // Rueda: un disco por "muesca" (los touchpads mandan muchos eventos chicos: se acumulan).
  let acumulado = 0;
  escenario.addEventListener("wheel", (e) => {
    e.preventDefault();
    acumulado += Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
    const pasos = Math.trunc(acumulado / 60);
    if (pasos) { acumulado -= pasos * 60; irA(idx + pasos); }
  }, { passive: false });

  // Arrastrar: cada 50 px es un disco.
  let arrastre = null;
  escenario.addEventListener("pointerdown", (e) => {
    if (e.button !== 0) return;
    arrastre = { x: e.clientX, idx, movio: false };
  });
  const alMover = (e) => {
    if (!arrastre) return;
    const dx = e.clientX - arrastre.x;
    if (Math.abs(dx) > 6) arrastre.movio = true;
    if (arrastre.movio) irA(arrastre.idx - Math.round(dx / 50));
  };
  const alSoltar = () => {
    // Si se arrastró, el clic que viene al soltar no debe abrir una portada.
    if (arrastre?.movio) escenario.addEventListener("click", (e) => e.stopPropagation(), { capture: true, once: true });
    arrastre = null;
  };
  window.addEventListener("pointermove", alMover);
  window.addEventListener("pointerup", alSoltar);

  return {
    // Cambia la lista (otro orden): se queda en el disco `centroId` si sigue estando.
    poner(lista, centroId) {
      discos = lista;
      const j = discos.findIndex((d) => d.id === centroId);
      idx = j >= 0 ? j : Math.min(idx, Math.max(0, discos.length - 1));
      for (const el of elementos.values()) el.remove();
      elementos.clear();
      dibujar({ animar: false });
      if (discos.length) alCambiar?.(discos[idx], idx);
    },
    irA,
    siguiente: () => irA(idx + 1),
    anterior: () => irA(idx - 1),
    get actual() { return discos[idx]; },
    get indice() { return idx; },
    get total() { return discos.length; },
    destruir() {
      document.removeEventListener("keydown", alTeclear);
      window.removeEventListener("pointermove", alMover);
      window.removeEventListener("pointerup", alSoltar);
    },
  };
}
