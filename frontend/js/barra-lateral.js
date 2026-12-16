// barra-lateral.js: dibuja la barra lateral y maneja los desplegables de cada área.
//
// Normas de Martin:
// - No hay ítem "Inicio": pulsar el área abre su página de inicio.
// - Cada área es un desplegable, contraído por defecto. TODA la fila lo despliega.
import { areas } from "./areas.js";
import { iconos } from "./iconos.js";
import { ir } from "./rutas.js";
import { pintarIndicador } from "./actualizador.js";

const abiertas = new Set(); // áreas desplegadas

export function dibujarBarraLateral(ruta, version) {
  const barra = document.getElementById("barra-lateral");
  barra.innerHTML = `
    <div class="marca"><img src="/img/logo-blanco.svg" alt=""><span>Martín.exe</span></div>
    <nav class="areas" aria-label="Áreas">
      <div class="titulo-grupo">Áreas</div>
      ${areas.map((a) => filaArea(a, ruta)).join("")}
    </nav>
    <div class="pie-lateral">
      <a class="seccion ${ruta.area === "ajustes" ? "actual" : ""}" href="#/ajustes">${iconos.ajustes}Ajustes</a>
      <button class="indicador" id="indicador-actualizacion" hidden></button>
      <div class="version">${version}</div>
    </div>`;

  pintarIndicador();

  barra.querySelectorAll(".area").forEach((boton) => {
    boton.onclick = () => {
      const id = boton.dataset.area;
      if (abiertas.has(id) && ruta.area === id) {
        abiertas.delete(id); // ya estás dentro: contraer y quedarse donde está
        dibujarBarraLateral(ruta, version);
      } else {
        abiertas.add(id); // desplegar y abrir el inicio del área
        ir(`#/${id}`);
      }
    };
  });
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
    <div class="secciones">
      ${area.secciones
        .map((s) => `<a class="seccion ${actual && ruta.seccion === s.id ? "actual" : ""}" href="#/${area.id}/${s.id}">${s.icono}${s.nombre}</a>`)
        .join("")}
    </div>`;
}
