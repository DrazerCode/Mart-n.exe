// llenar-pantalla.js: que una herramienta de Ensayo ocupe justo el alto que queda en la página,
// para que cada lado (la lista y la hoja) se desplace por su cuenta. Lo usan Cancionero y Tablaturas.
export function llenarPantalla(zona, alMedir = () => {}) {
  const pagina = document.getElementById("pagina");
  const medir = () => {
    if (!zona.isConnected) return;
    const relleno = parseFloat(getComputedStyle(pagina).paddingBottom) || 0;
    const arriba = zona.getBoundingClientRect().top - pagina.getBoundingClientRect().top + pagina.scrollTop;
    zona.style.height = `${Math.max(380, pagina.clientHeight - arriba - relleno)}px`;
    alMedir();
  };
  // En el cuadro siguiente: cambiar tamaños dentro del aviso, el navegador lo cuenta como error.
  let cuadro = 0;
  const vigia = new ResizeObserver(() => { cancelAnimationFrame(cuadro); cuadro = requestAnimationFrame(medir); });
  vigia.observe(pagina);
  return { medir, soltar: () => { cancelAnimationFrame(cuadro); vigia.disconnect(); } };
}
