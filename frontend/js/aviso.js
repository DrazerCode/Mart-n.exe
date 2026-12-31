// aviso.js: respuestas visuales a lo que hace Martin.
//
//   confirmar(boton, texto) → el botón "salta" con un destello y aparece un aviso
//                             corto sobre la barra de reproducción (p. ej. «agregada a la cola»).
//   menuContextual(evento, opciones) → menú de clic derecho.
//   pedirTexto({...}) / preguntar({...}) → ventanitas para escribir un nombre o confirmar.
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

// opciones: [{ texto, icono, accion, detalle, marca, peligro }] o "-" para una línea separadora.
// accion recibe { x, y } (dónde se abrió el menú), por si quiere abrir otro menú ahí mismo.
export function menuContextual(evento, opciones) {
  evento.preventDefault?.();
  cerrarMenu();
  const menu = document.createElement("div");
  menu.className = "menu menu-contextual";
  menu.setAttribute("role", "menu");
  menu.innerHTML = opciones.map((o, i) => o === "-"
    ? `<hr>`
    : `<button role="menuitem" data-i="${i}"${o.peligro ? ` class="borra"` : ""}>${o.icono || ""}<span>${escapar(o.texto)}</span>${o.marca ? `<span class="marca">✓</span>` : ""}${o.detalle ? `<span class="apagado">${escapar(o.detalle)}</span>` : ""}</button>`).join("");
  document.body.append(menu);
  const { innerWidth: an, innerHeight: al } = window;
  const r = menu.getBoundingClientRect();
  menu.style.left = `${Math.max(8, Math.min(evento.clientX, an - r.width - 8))}px`;
  menu.style.top = `${Math.max(8, Math.min(evento.clientY, al - r.height - 8))}px`;
  const donde = { x: evento.clientX, y: evento.clientY };
  menu.querySelectorAll("button").forEach((b) => {
    b.onclick = (e) => {
      e.stopPropagation(); // si la acción abre otro menú, que este clic no lo cierre
      cerrarMenu();
      opciones[Number(b.dataset.i)].accion(donde);
    };
  });
  menuAbierto = menu;
}

// Abre un menú en un punto de la pantalla (sin evento de clic derecho).
export const menuEn = ({ x, y }, opciones) => menuContextual({ clientX: x, clientY: y }, opciones);

// ---------- Ventanitas ----------
// Usan <dialog>: bloquean el resto de la app mientras están abiertas y se cierran con Esc.
export function ventana(html, alAbrir) {
  return new Promise((resolver) => {
    const d = document.createElement("dialog");
    d.className = "ventana";
    d.innerHTML = html;
    document.body.append(d);
    let valor = null;
    const cerrar = (v) => { valor = v; d.close(); };
    d.addEventListener("close", () => { d.remove(); resolver(valor); });
    d.addEventListener("click", (e) => { if (e.target === d) cerrar(null); }); // clic fuera
    d.querySelector("[data-cancelar]").onclick = () => cerrar(null);
    alAbrir(d, cerrar);
    d.showModal();
  });
}

// pedirLetra: la letra de una canción para editar (con o sin tiempos [mm:ss.xx]).
// Devuelve el texto (vacío = sin letra) o null si se canceló.
export function pedirLetra({ titulo, valor = "" }) {
  return ventana(`
    <form method="dialog" class="ventana-letra">
      <h3>${escapar(titulo)}</h3>
      <textarea rows="16" spellcheck="false" aria-label="Letra">${escapar(valor)}</textarea>
      <div class="botones">
        <button type="button" class="boton" data-vaciar>Quitar letra</button>
        <span class="separa"></span>
        <button type="button" class="boton" data-cancelar>Cancelar</button>
        <button type="submit" class="boton principal">Guardar</button>
      </div>
    </form>`, (d, cerrar) => {
    d.classList.add("ancha");
    const area = d.querySelector("textarea");
    d.querySelector("form").onsubmit = (e) => { e.preventDefault(); cerrar(area.value); };
    d.querySelector("[data-vaciar]").onclick = () => { area.value = ""; area.focus(); };
    setTimeout(() => area.focus(), 0);
  });
}

// pedirTexto: devuelve el texto escrito o null si se canceló.
export function pedirTexto({ titulo, valor = "", boton = "Guardar", largo = 80 }) {
  return ventana(`
    <form method="dialog">
      <h3>${escapar(titulo)}</h3>
      <input type="text" maxlength="${largo}" value="${escapar(valor)}" aria-label="${escapar(titulo)}" spellcheck="false">
      <div class="botones">
        <button type="button" class="boton" data-cancelar>Cancelar</button>
        <button type="submit" class="boton principal" disabled>${escapar(boton)}</button>
      </div>
    </form>`, (d, cerrar) => {
    const entrada = d.querySelector("input");
    const ok = d.querySelector("[type=submit]");
    const revisar = () => { ok.disabled = !entrada.value.trim(); };
    entrada.oninput = revisar;
    revisar();
    d.querySelector("form").onsubmit = (e) => { e.preventDefault(); if (entrada.value.trim()) cerrar(entrada.value.trim()); };
    setTimeout(() => { entrada.focus(); entrada.select(); }, 0);
  });
}

// preguntar: devuelve true si se aceptó. peligro = el botón se ve rojo (para borrar).
export function preguntar({ titulo, texto = "", boton = "Aceptar", peligro = false }) {
  return ventana(`
    <h3>${escapar(titulo)}</h3>
    ${texto ? `<p class="apagado">${escapar(texto)}</p>` : ""}
    <div class="botones">
      <button type="button" class="boton" data-cancelar>Cancelar</button>
      <button type="button" class="boton ${peligro ? "peligro" : "principal"}" data-aceptar>${escapar(boton)}</button>
    </div>`, (d, cerrar) => {
    const aceptar = d.querySelector("[data-aceptar]");
    aceptar.onclick = () => cerrar(true);
    setTimeout(() => aceptar.focus(), 0);
  }).then(Boolean);
}
