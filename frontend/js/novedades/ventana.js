// ventana.js: la ventana de novedades, la primera vez que se abre una versión nueva.
//
// Go recuerda la última versión cuyas novedades se vieron (internal/app/novedades.go).
// En una instalación nueva no aparece. Se da por vista al cerrarla.
import { llamar } from "../go.js";
import { iconos } from "../iconos.js";
import { texto } from "../formato.js";
import { ventana } from "../aviso.js";
import { entre, fechaLarga } from "./novedades.js";

const cambio = (c) => `
  <li>${iconos[c.icono] || iconos.nuevo}
    <div><strong>${texto(c.titulo || c)}</strong>${c.texto ? `<p>${texto(c.texto)}</p>` : ""}</div>
  </li>`;

export async function mostrarNovedades() {
  const [{ version }, desde] = await Promise.all([
    llamar("app.Servicio.InfoVersion"),
    llamar("app.Servicio.NovedadesDesde"),
  ]);
  const nuevas = entre(desde, version);
  if (!nuevas.length) return;
  const [ultima] = nuevas;
  await ventana(`
    <header>
      <img src="/img/logo-blanco.svg" alt="">
      <div><h3>${texto(ultima.nombre)}</h3><span class="mono">${ultima.version} · ${fechaLarga(ultima.fecha)}</span></div>
    </header>
    <div class="novedades-lista" tabindex="-1">
      ${nuevas.map((v, i) => `${i ? `<h4>${texto(v.nombre)} <span class="mono">${v.version}</span></h4>` : ""}<ul>${v.cambios.map(cambio).join("")}</ul>`).join("")}
    </div>
    <div class="botones"><button type="button" class="boton principal" data-cancelar>Listo</button></div>`, (d) => {
    d.classList.add("ventana-novedades");
    d.setAttribute("aria-label", "Novedades");
    setTimeout(() => d.querySelector("[data-cancelar]").focus(), 0);
  });
  await llamar("app.Servicio.NovedadesVistas");
}
