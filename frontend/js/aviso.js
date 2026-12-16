// aviso.js: respuestas visuales a lo que hace Martin.
//
//   confirmar(boton, texto) → el botón "salta" con un destello y aparece un aviso
//                             corto sobre la barra de reproducción (p. ej. «agregada a la cola»).
//   menuContextual(evento, opciones) → menú de clic derecho.
import { texto as escapar } from "./formato.js";

let caja = null;
let reloj = null;

export function avisar(mensaje) {
  if (!caja) {
    caja = document.createElement("div");
    caja.className = "aviso";
    caja.setAttribute("role", "status");
    document.querySelector(".columna").append(caja);
  }
  caja.textContent = mensaje;
  caja.classList.remove("visible");
  void caja.offsetWidth; // reiniciar la animación si llegan dos seguidos
  caja.classList.add("visible");
  clearTimeout(reloj);
  reloj = setTimeout(() => caja.classList.remove("visible"), 2200);
}

export function confirmar(boton, mensaje) {
  if (boton) {
    boton.classList.remove("hecho");
    void boton.offsetWidth;
    boton.classList.add("hecho");
    setTimeout(() => boton.classList.remove("hecho"), 700);
  }
  if (mensaje) avisar(mensaje);
}

let menuAbierto = null;
function cerrarMenu() { menuAbierto?.remove(); menuAbierto = null; }
document.addEventListener("click", cerrarMenu);
document.addEventListener("keydown", (e) => { if (e.key === "Escape") cerrarMenu(); });
window.addEventListener("blur", cerrarMenu);

// opciones: [{ texto, icono, accion }]
export function menuContextual(evento, opciones) {
  evento.preventDefault();
  cerrarMenu();
  const menu = document.createElement("div");
  menu.className = "menu menu-contextual";
  menu.setAttribute("role", "menu");
  menu.innerHTML = opciones.map((o, i) => `<button role="menuitem" data-i="${i}">${o.icono || ""}<span>${escapar(o.texto)}</span></button>`).join("");
  document.body.append(menu);
  const { innerWidth: an, innerHeight: al } = window;
  const r = menu.getBoundingClientRect();
  menu.style.left = `${Math.min(evento.clientX, an - r.width - 8)}px`;
  menu.style.top = `${Math.min(evento.clientY, al - r.height - 8)}px`;
  menu.querySelectorAll("button").forEach((b) => { b.onclick = () => { cerrarMenu(); opciones[Number(b.dataset.i)].accion(); }; });
  menuAbierto = menu;
}
