// Página de inicio de un área: banner con el color y el nombre del área.
// Más adelante tendrá resúmenes y accesos rápidos (en Música: últimos agregados, lo más escuchado).
export function paginaInicioArea(area) {
  const hora = new Date().getHours();
  const saludo = hora < 12 ? "Buenos días" : hora < 20 ? "Buenas tardes" : "Buenas noches";
  return `
    <section class="banner" style="--color-area:${area.color};--sobre-area:${area.sobreColor}">
      <h1>${area.nombre}</h1>
      <p>${saludo}, Martin.</p>
    </section>`;
}
