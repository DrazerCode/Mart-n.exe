// estrellas.js: calificar canciones con 1 a 5 estrellas.
//
//   htmlEstrellas(c)              → HTML de las 5 estrellas de la canción c
//   conectarEstrellas(caja)       → hace clicables todas las estrellas dentro de caja
//   alCalificar(fn)               → avisa (id, estrellas) cuando cambia una calificación
//
// Un clic en la estrella 4 deja 4; un clic en la misma estrella que ya tiene, la borra (0).
// Al cambiar, todas las tablas abiertas y la barra de reproducción se enteran por el
// evento "calificada" de window, para que no queden mostrando la calificación vieja.
import { llamar } from "./go.js";
import { avisar } from "./aviso.js";

export function htmlEstrellas(c, clase = "") {
  const n = c.calificacion || 0;
  return `<span class="estrellas-cal ${clase} ${n ? "" : "sin"}" data-cal="${c.id}" data-n="${n}" role="group" aria-label="${n ? `${n} de 5 estrellas` : "Sin calificar"}">${
    [1, 2, 3, 4, 5].map((k) => `<button class="${k <= n ? "llena" : ""}" data-k="${k}" title="${k} ${k === 1 ? "estrella" : "estrellas"}">★</button>`).join("")
  }</span>`;
}

export function conectarEstrellas(caja) {
  caja.querySelectorAll("[data-cal] button").forEach((b) => {
    b.onclick = async (e) => {
      e.stopPropagation(); // que no suene la fila
      const grupo = b.parentElement;
      const id = Number(grupo.dataset.cal);
      const k = Number(b.dataset.k);
      const n = Number(grupo.dataset.n) === k ? 0 : k;
      pintar(grupo, n);
      try {
        await llamar("musica.Servicio.Calificar", id, n);
        window.dispatchEvent(new CustomEvent("calificada", { detail: { id, n } }));
      } catch {
        avisar("No se pudo guardar la calificación");
      }
    };
  });
}

function pintar(grupo, n) {
  grupo.dataset.n = n;
  grupo.classList.toggle("sin", !n);
  grupo.querySelectorAll("button").forEach((b) => b.classList.toggle("llena", Number(b.dataset.k) <= n));
}

// alCalificar(fn): fn(id, n) cada vez que cambia una calificación. Devuelve cómo dejar de escuchar.
export function alCalificar(fn) {
  const oyente = (e) => fn(e.detail.id, e.detail.n);
  window.addEventListener("calificada", oyente);
  return () => window.removeEventListener("calificada", oyente);
}

// Pone la calificación nueva en las canciones de una lista (las que tengan ese id).
export function actualizarCalificacion(canciones, id, n) {
  let cambio = false;
  for (const c of canciones) if (c.id === id) { c.calificacion = n; cambio = true; }
  return cambio;
}
