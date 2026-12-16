// Página Ajustes: por ahora, el modo claro/oscuro.
import { aplicarModo, modoGuardado } from "../modo.js";

export function paginaAjustes() {
  const modo = modoGuardado();
  const opcion = (valor, texto) => `<button data-modo="${valor}" aria-pressed="${modo === valor}">${texto}</button>`;
  return `
    <h2 class="titulo-pagina">Ajustes</h2>
    <div class="panel">
      <div class="fila-ajuste">
        <span>Apariencia</span>
        <div class="opciones" id="modo">${opcion("claro", "Claro")}${opcion("oscuro", "Oscuro")}${opcion("sistema", "Como Windows")}</div>
      </div>
    </div>`;
}

export function activarAjustes(raiz) {
  raiz.querySelectorAll("#modo button").forEach((b) => {
    b.onclick = () => {
      aplicarModo(b.dataset.modo);
      raiz.querySelectorAll("#modo button").forEach((o) => o.setAttribute("aria-pressed", String(o === b)));
    };
  });
}
