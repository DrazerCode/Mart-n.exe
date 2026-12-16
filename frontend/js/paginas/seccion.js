// Página de una sección (Colección, Descubridor, Ensayo…). Por ahora: título y pestañas.
// Cada sección tendrá su propio archivo cuando se construya (Colección en la Etapa 4).
export function paginaSeccion(area, seccion) {
  const pestanas = seccion.pestanas
    ? `<div class="opciones" role="tablist">${seccion.pestanas
        .map((p, i) => `<button role="tab" aria-pressed="${i === 0}">${p}</button>`)
        .join("")}</div>`
    : "";
  return `
    <h2 class="titulo-pagina">${seccion.nombre}</h2>
    ${pestanas}`;
}

// Las pestañas solo cambian cuál está marcada (aún no tienen contenido).
export function activarPestanas(raiz) {
  raiz.querySelectorAll('[role="tablist"]').forEach((lista) => {
    lista.querySelectorAll("button").forEach((b) => {
      b.onclick = () => lista.querySelectorAll("button").forEach((o) => o.setAttribute("aria-pressed", String(o === b)));
    });
  });
}
