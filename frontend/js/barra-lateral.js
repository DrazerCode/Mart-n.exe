// barra-lateral.js: dibuja la barra lateral y maneja los desplegables de cada área.
//
// Normas de Martin:
// - No hay ítem "Inicio": pulsar el área abre su página de inicio.
// - Cada área es un desplegable, contraído por defecto. TODA la fila lo despliega.
// - Las secciones se pueden mover: arrastrándolas, con Alt + ↑ ↓ o con clic derecho (orden-secciones.js).
// - Desde una sección, UN clic en el área lleva a su inicio (sin contraer);
//   estando ya en su inicio, el clic la contrae.
import { areas, buscarArea } from "./areas.js";
import { cargarOrden, ponerOrden, cambiado, restablecer } from "./orden-secciones.js";
import { menuContextual } from "./aviso.js";
import { enfocar } from "./teclado/foco.js";
import { iconos } from "./iconos.js";
import { ir } from "./rutas.js";
import { pintarIndicador } from "./actualizador.js";
import { montarMascota } from "./mascota/mascota.js";

const abiertas = new Set(); // áreas desplegadas
cargarOrden();

export function dibujarBarraLateral(ruta, version) {
  const barra = document.getElementById("barra-lateral");
  // La mascota se dibuja una sola vez: si se rehiciera en cada página, su animación saltaría.
  if (!barra.firstElementChild) {
    barra.innerHTML = `<div class="arriba-lateral"></div><div id="mascota"></div><div class="pie-lateral"></div>`;
    montarMascota(barra.querySelector("#mascota"));
  }
  barra.querySelector(".arriba-lateral").innerHTML = `
    <div class="marca"><img src="/img/logo-blanco.svg" alt=""><span>Martín.exe</span>
      <button class="atras" title="Atrás" aria-label="Atrás" ${window.navigation?.canGoBack === false ? "disabled" : ""}>${iconos.volver}</button></div>
    <nav class="areas" aria-label="Áreas">
      <div class="titulo-grupo">Áreas</div>
      ${areas.map((a) => filaArea(a, ruta)).join("")}
    </nav>`;
  barra.querySelector(".pie-lateral").innerHTML = `
      <a class="seccion ${ruta.area === "ajustes" ? "actual" : ""}" href="#/ajustes">${iconos.ajustes}Ajustes</a>
      <button class="indicador" id="indicador-actualizacion" hidden></button>
      <div class="version">${version}</div>`;

  barra.querySelector(".atras").onclick = () => history.back(); // lo mismo que Alt + ←
  pintarIndicador();
  activarMover(barra, () => dibujarBarraLateral(ruta, version));

  barra.querySelectorAll(".area").forEach((boton) => {
    boton.onclick = () => {
      const id = boton.dataset.area;
      const enSuInicio = ruta.area === id && !ruta.seccion;
      if (abiertas.has(id) && enSuInicio) {
        abiertas.delete(id); // ya estás en su inicio: contraer
        dibujarBarraLateral(ruta, version);
      } else {
        // Un solo clic: desde Colección (o cualquier sección) va directo al inicio
        // del área sin contraer la lista.
        abiertas.add(id); // desplegar y abrir el inicio del área
        ir(`#/${id}`);
      }
    };
  });
}

// ---------- Mover las secciones ----------

const MINIMO = 5; // px: menos que eso es un clic

function activarMover(barra, redibujar) {
  barra.querySelectorAll(".secciones").forEach((lista) => {
    const area = buscarArea(lista.dataset.area);
    if (area.secciones.length < 2) return;
    const ids = () => [...lista.children].map((s) => s.dataset.seccion);

    // Mueve una sección un lugar y le devuelve el foco.
    const mover = (id, paso) => {
      const orden = ids();
      const i = orden.indexOf(id);
      if (i + paso < 0 || i + paso >= orden.length) return;
      orden.splice(i, 1);
      orden.splice(i + paso, 0, id);
      ponerOrden(area, orden);
      redibujar();
      enfocar(document.querySelector(`.secciones [data-seccion="${id}"]`));
    };

    [...lista.children].forEach((s) => {
      const id = s.dataset.seccion;
      s.onkeydown = (e) => {
        const paso = { ArrowUp: -1, ArrowDown: 1 }[e.key];
        if (!paso || !e.altKey || e.ctrlKey) return;
        e.preventDefault();
        mover(id, paso);
      };
      s.oncontextmenu = (e) => {
        const i = ids().indexOf(id);
        menuContextual(e, [
          i > 0 && { texto: "Subir", icono: iconos.arriba, accion: () => mover(id, -1) },
          i < lista.children.length - 1 && { texto: "Bajar", icono: iconos.abajo, accion: () => mover(id, 1) },
          ...(cambiado(area) ? ["-", { texto: "Orden original", icono: iconos.restablecer, accion: () => { restablecer(area); redibujar(); } }] : []),
        ].filter(Boolean));
      };
      s.onpointerdown = (e) => { if (e.button === 0) arrastrar(e, s, lista, () => { ponerOrden(area, ids()); redibujar(); }); };
    });
  });
}

function arrastrar(inicio, seccion, lista, alSoltar) {
  const antes = [...lista.children];
  let moviendo = false;
  const alMover = (e) => {
    if (!moviendo && Math.abs(e.clientY - inicio.clientY) < MINIMO) return;
    if (!moviendo) {
      moviendo = true;
      seccion.setPointerCapture(inicio.pointerId);
      seccion.classList.add("moviendo");
    }
    // Se acomoda en vivo: va antes de la primera cuyo centro quede bajo el puntero.
    const otras = [...lista.children].filter((s) => s !== seccion);
    const sigue = otras.find((s) => { const r = s.getBoundingClientRect(); return e.clientY < r.top + r.height / 2; }) || null;
    if (seccion.nextElementSibling !== sigue) lista.insertBefore(seccion, sigue);
  };
  const terminar = (guardar) => {
    document.removeEventListener("pointermove", alMover);
    document.removeEventListener("pointerup", soltar);
    document.removeEventListener("pointercancel", cancelar);
    document.removeEventListener("keydown", tecla, true);
    if (!moviendo) return;
    seccion.classList.remove("moviendo");
    // El clic que viene al soltar no debe abrir la sección.
    const sinClic = (e) => { e.preventDefault(); e.stopPropagation(); };
    window.addEventListener("click", sinClic, { capture: true, once: true });
    setTimeout(() => window.removeEventListener("click", sinClic, true), 0);
    if (guardar) setTimeout(alSoltar, 0);
    else lista.append(...antes);
  };
  const soltar = () => terminar(true);
  const cancelar = () => terminar(false);
  const tecla = (e) => { if (moviendo && e.key === "Escape") { e.preventDefault(); e.stopPropagation(); cancelar(); } };
  document.addEventListener("pointermove", alMover);
  document.addEventListener("pointerup", soltar);
  document.addEventListener("pointercancel", cancelar);
  document.addEventListener("keydown", tecla, true);
}

// Al entrar a un área (por ejemplo, desde un enlace), se despliega sola.
export function abrirArea(id) {
  if (id) abiertas.add(id);
}

function filaArea(area, ruta) {
  const desplegada = abiertas.has(area.id);
  const actual = ruta.area === area.id;
  const tieneSecciones = area.secciones.length > 0;
  return `
    <button class="area ${actual ? "actual" : ""}" data-area="${area.id}" aria-expanded="${desplegada && tieneSecciones}">
      <span class="punto" style="background:${area.color}"></span>
      <span class="nombre">${area.nombre}</span>
      ${tieneSecciones ? `<span class="flecha">${iconos.flecha}</span>` : ""}
    </button>
    <div class="secciones" data-area="${area.id}">
      ${area.secciones
        .map((s) => `<a class="seccion ${actual && ruta.seccion === s.id ? "actual" : ""}" href="#/${area.id}/${s.id}" data-seccion="${s.id}" draggable="false">${s.icono}${s.nombre}</a>`)
        .join("")}
    </div>`;
}
