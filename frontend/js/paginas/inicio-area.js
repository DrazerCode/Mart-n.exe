// Página de inicio de un área: banner con el color y el nombre del área.
// Música muestra además los totales de la colección.
// Más adelante tendrá resúmenes y accesos rápidos (últimos agregados, lo más escuchado).
import { llamar, escuchar } from "../go.js";
import { numero } from "../formato.js";

export function paginaInicioArea(area) {
  const hora = new Date().getHours();
  const saludo = hora < 12 ? "Buenos días" : hora < 20 ? "Buenas tardes" : "Buenas noches";
  return `
    <section class="banner" style="--color-area:${area.color};--sobre-area:${area.sobreColor}">
      <h1>${area.nombre}</h1>
      <p>${saludo}, Martin.</p>
      ${area.id === "musica" ? `<div class="cifras" id="cifras"></div>` : ""}
    </section>`;
}

export function activarInicioArea(raiz, area) {
  if (area.id !== "musica") return;
  const dibujar = (r) => {
    const cifra = (n, nombre) => `<div class="cifra"><strong>${numero(n)}</strong><span>${nombre}</span></div>`;
    raiz.querySelector("#cifras").innerHTML =
      cifra(r.canciones, "canciones") + cifra(r.discos, "discos") + cifra(r.artistas, "artistas");
  };
  llamar("musica.Servicio.Resumen").then(dibujar).catch(() => {});
  return escuchar("musica:cambio", dibujar);
}
