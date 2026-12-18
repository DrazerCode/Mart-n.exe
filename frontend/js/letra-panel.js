// letra-panel.js: la pestaña «Letra» del panel de la barra de reproducción (v0.7).
//
// Pide la letra a Go (está dentro del archivo), la lee con coleccion/letra.js y,
// si es sincronizada, marca la línea que suena y la mantiene al centro. Un clic en
// una línea salta a ese momento de la canción.
import { llamar } from "./go.js";
import { texto } from "./formato.js";
import { leerLetra, lineaActual } from "./coleccion/letra.js";

let cargada = { id: null, letra: null };
let pedido = 0;
let actual = -2;

// pintarLetra dibuja la letra de la canción en la caja (vuelve a pedirla si cambió de canción o forzar).
export async function pintarLetra(caja, cancion, cabecera, { forzar = false, buscar } = {}) {
  if (!cancion) {
    caja.innerHTML = cabecera + `<p class="apagado vacio">No suena nada.</p>`;
    return;
  }
  if (forzar || cargada.id !== cancion.id) {
    const yo = ++pedido;
    if (cargada.id !== cancion.id) caja.innerHTML = cabecera + `<p class="apagado vacio">Cargando la letra…</p>`;
    const crudo = await llamar("musica.Servicio.Letra", cancion.id).catch(() => "");
    if (yo !== pedido) return;
    cargada = { id: cancion.id, letra: leerLetra(crudo) };
  }
  const { letra } = cargada;
  actual = -2;
  if (!letra.lineas.length) {
    caja.innerHTML = cabecera + `<p class="apagado vacio">Esta canción no tiene letra todavía.</p>`;
    return;
  }
  caja.innerHTML = cabecera + `
    <div class="letra ${letra.sincronizada ? "sincronizada" : ""}" id="letra">
      ${letra.lineas.map((l, i) => `<p data-i="${i}">${l.texto ? texto(l.texto) : '<span class="apagado">♪</span>'}</p>`).join("")}
    </div>
    ${letra.sincronizada ? "" : `<p class="apagado letra-nota">Letra sin tiempos</p>`}`;
  if (letra.sincronizada && buscar) {
    caja.querySelectorAll(".letra p[data-i]").forEach((p) => {
      p.onclick = () => buscar(letra.lineas[Number(p.dataset.i)].t);
    });
  }
}

// moverLetra marca la línea del segundo t y la lleva al centro.
export function moverLetra(caja, t) {
  const { letra } = cargada;
  const cont = caja.querySelector("#letra.sincronizada");
  if (!cont || !letra?.sincronizada) return;
  const i = lineaActual(letra.lineas, t + 0.15); // un pelín antes: se lee mientras se canta
  if (i === actual) return;
  const saltoGrande = Math.abs(i - actual) > 2;
  actual = i;
  cont.querySelectorAll("p.actual").forEach((p) => p.classList.remove("actual"));
  cont.querySelectorAll("p").forEach((p, k) => p.classList.toggle("pasada", k < i));
  const p = cont.querySelector(`p[data-i="${i}"]`);
  if (!p) return cont.scrollTo({ top: 0, behavior: "smooth" });
  p.classList.add("actual");
  cont.scrollTo({ top: p.offsetTop - cont.clientHeight / 2 + p.clientHeight / 2, behavior: saltoGrande ? "auto" : "smooth" });
}
