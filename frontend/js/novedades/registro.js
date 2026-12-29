// registro.js: Ajustes › Registro de cambios. Un botón lo despliega, por etapas; se ve
// abierta la última y las demás se abren con un clic.
import { iconos } from "../iconos.js";
import { texto } from "../formato.js";
import { porEtapas, fechaLarga } from "./novedades.js";

export const panelCambios = () => `
  <div class="panel">
    <div class="fila-ajuste">
      <span>Registro de cambios <span class="apagado" id="cambios-version"></span></span>
      <div class="botones"><button class="boton" id="cambios-ver" aria-expanded="false" aria-controls="cambios">Ver cambios</button></div>
    </div>
    <div class="cambios" id="cambios" hidden></div>
  </div>`;

const version = (v) => `
  <li>
    <div class="cambios-version"><strong>${texto(v.nombre)}</strong><span class="mono">${v.version} · ${fechaLarga(v.fecha)}</span></div>
    <ul>${v.cambios.map((c) => `<li>${texto(c.titulo ? `${c.titulo}. ${c.texto}` : c)}</li>`).join("")}</ul>
  </li>`;

const etapa = (e, i) => `
  <button class="cambios-etapa" aria-expanded="${i === 0}">
    <span>${texto(e.nombre)}</span>
    <span class="mono">${e.versiones.at(-1).version === e.hasta ? e.hasta : `${e.versiones.at(-1).version} – ${e.hasta}`}</span>${iconos.abajo}
  </button>
  <ol ${i === 0 ? "" : "hidden"}>${e.versiones.map(version).join("")}</ol>`;

export function activarCambios(raiz) {
  const boton = raiz.querySelector("#cambios-ver");
  const caja = raiz.querySelector("#cambios");
  boton.onclick = () => {
    const abrir = caja.hidden;
    if (abrir && !caja.innerHTML) {
      caja.innerHTML = porEtapas().map(etapa).join("");
      caja.querySelectorAll(".cambios-etapa").forEach((b) => {
        b.onclick = () => {
          const lista = b.nextElementSibling;
          lista.hidden = !lista.hidden;
          b.setAttribute("aria-expanded", String(!lista.hidden));
        };
      });
    }
    caja.hidden = !abrir;
    boton.setAttribute("aria-expanded", String(abrir));
    boton.textContent = abrir ? "Ocultar" : "Ver cambios";
  };
}
