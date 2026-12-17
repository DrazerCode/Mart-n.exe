// Página Ajustes: carpetas de música, carpeta de entrada, apariencia y registro de errores.
import { aplicarModo, modoGuardado } from "../modo.js";
import { ALCANCES, alcanceGuardado, aplicarAlcance } from "../tono.js";
import { panelCarpetas, activarCarpetas } from "./carpetas.js";
import { panelEntrada, activarEntrada } from "./entrada.js";
import { llamar } from "../go.js";
import { numero, texto } from "../formato.js";
import { confirmar } from "../aviso.js";

export function paginaAjustes() {
  const modo = modoGuardado();
  const opcion = (valor, texto) => `<button data-modo="${valor}" aria-pressed="${modo === valor}">${texto}</button>`;
  return `
    <h2 class="titulo-pagina">Ajustes</h2>
    ${panelCarpetas()}
    ${panelEntrada()}
    <div class="panel">
      <div class="fila-ajuste">
        <span>Apariencia</span>
        <div class="opciones" id="modo">${opcion("claro", "Claro")}${opcion("oscuro", "Oscuro")}${opcion("sistema", "Como Windows")}</div>
      </div>
      <div class="fila-ajuste">
        <span>Color de la portada que suena</span>
        <div class="opciones" id="tono">${Object.entries(ALCANCES).map(([v, t]) => `<button data-tono="${v}" aria-pressed="${alcanceGuardado() === v}">${t}</button>`).join("")}</div>
      </div>
    </div>
    <div class="panel">
      <div class="fila-ajuste">
        <span>Registro de errores <span class="apagado" id="registro-cuenta"></span></span>
        <div class="botones">
          <button class="boton" id="registro-ver" aria-expanded="false" hidden>Ver últimos</button>
          <button class="boton" id="registro-abrir">Mostrar archivo</button>
          <button class="boton" id="registro-vaciar">Vaciar</button>
        </div>
      </div>
      <ul class="registro-ultimos mono" id="registro-ultimos" hidden></ul>
    </div>`;
}

export function activarAjustes(raiz) {
  const salirCarpetas = activarCarpetas(raiz);
  const salirEntrada = activarEntrada(raiz);
  const salir = () => { salirCarpetas(); salirEntrada(); };
  raiz.querySelectorAll("#modo button").forEach((b) => {
    b.onclick = () => {
      aplicarModo(b.dataset.modo);
      raiz.querySelectorAll("#modo button").forEach((o) => o.setAttribute("aria-pressed", String(o === b)));
    };
  });
  raiz.querySelectorAll("#tono button").forEach((b) => {
    b.onclick = () => {
      aplicarAlcance(b.dataset.tono);
      raiz.querySelectorAll("#tono button").forEach((o) => o.setAttribute("aria-pressed", String(o === b)));
    };
  });
  const pintarRegistro = () => llamar("app.Servicio.Registro").then((r) => {
    raiz.querySelector("#registro-cuenta").textContent = r.cantidad ? `· ${numero(r.cantidad)} anotados` : "· sin errores";
    raiz.querySelector("#registro-vaciar").disabled = !r.cantidad;
    raiz.querySelector("#registro-ultimos").innerHTML = r.ultimos.map((l) => `<li>${texto(l)}</li>`).join("");
    // Las líneas quedan plegadas: solo se ven al pulsar «Ver últimos».
    const ver = raiz.querySelector("#registro-ver");
    ver.hidden = !r.cantidad;
    if (!r.cantidad) mostrarUltimos(false);
  }).catch(() => {});
  const mostrarUltimos = (abrir) => {
    raiz.querySelector("#registro-ultimos").hidden = !abrir;
    const ver = raiz.querySelector("#registro-ver");
    ver.setAttribute("aria-expanded", String(abrir));
    ver.textContent = abrir ? "Ocultar" : "Ver últimos";
  };
  raiz.querySelector("#registro-ver").onclick = () => mostrarUltimos(raiz.querySelector("#registro-ultimos").hidden);
  raiz.querySelector("#registro-abrir").onclick = (e) => llamar("app.Servicio.AbrirRegistro").catch((err) => confirmar(e.currentTarget, err?.message || String(err)));
  raiz.querySelector("#registro-vaciar").onclick = async (e) => {
    const boton = e.currentTarget;
    await llamar("app.Servicio.VaciarRegistro").catch(() => {});
    confirmar(boton, "Registro vaciado");
    pintarRegistro();
  };
  pintarRegistro();
  return salir;
}
