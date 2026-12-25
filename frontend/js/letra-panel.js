// letra-panel.js: la pestaña «Letra» del panel de la barra de reproducción (v0.7).
//
// Pide la letra a Go (está dentro del archivo), la lee con coleccion/letra.js y,
// si es sincronizada, marca la línea que suena y la mantiene al centro. Un clic en
// una línea salta a ese momento de la canción.
//
// «Traducir» (0.10.5) muestra cada línea en español debajo, entre paréntesis. Traduce DeepL con la
// clave de Martin (Ajustes); cada letra se traduce una vez y queda guardada. Se recuerda si está
// puesto (localStorage «letra.traducir»), y entonces se traduce sola la canción que suene.
import { llamar } from "./go.js";
import { texto } from "./formato.js";
import { leerLetra, lineaActual } from "./coleccion/letra.js";
import { iconos } from "./iconos.js";
import { avisar } from "./aviso.js";
import { ir } from "./rutas.js";

let cargada = { id: null, letra: null };
let pedido = 0;
let actual = -2;
let traducir = localStorage.getItem("letra.traducir") === "si";
let traducida = null; // { letra, lineas }: la última que se tradujo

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
    <div class="letra-barra"><span class="apagado" id="letra-estado" role="status"></span>
      <button class="boton chico con-icono" id="letra-traducir" aria-pressed="${traducir}">${iconos.traducir}Traducir</button></div>
    <div class="letra ${letra.sincronizada ? "sincronizada" : ""}" id="letra">
      ${letra.lineas.map((l, i) => `<p data-i="${i}">${l.texto ? texto(l.texto) : '<span class="apagado">♪</span>'}</p>`).join("")}
    </div>
    ${letra.sincronizada ? "" : `<p class="apagado letra-nota">Letra sin tiempos</p>`}`;
  caja.querySelector("#letra-traducir").onclick = () => {
    traducir = !traducir;
    localStorage.setItem("letra.traducir", traducir ? "si" : "no");
    caja.querySelector("#letra-traducir").setAttribute("aria-pressed", String(traducir));
    ponerTraduccion(caja, cancion, letra, { pedida: true });
  };
  if (traducir) ponerTraduccion(caja, cancion, letra);
  if (letra.sincronizada && buscar) {
    caja.querySelectorAll(".letra p[data-i]").forEach((p) => {
      p.onclick = () => buscar(letra.lineas[Number(p.dataset.i)].t);
    });
  }
}

// Agrega (o saca) la traducción bajo cada línea. pedida = Martin acaba de pulsar el botón.
async function ponerTraduccion(caja, cancion, letra, { pedida = false } = {}) {
  const sigue = () => cargada.letra === letra && caja.querySelector("#letra");
  const decir = (s) => { const e = caja.querySelector("#letra-estado"); if (e) e.textContent = s; };
  const pintar = (lineas) => {
    caja.querySelectorAll("#letra p[data-i]").forEach((p) => {
      p.querySelector(".traduccion")?.remove();
      const t = lineas?.[Number(p.dataset.i)];
      if (t) p.insertAdjacentHTML("beforeend", `<span class="traduccion">(${texto(t)})</span>`);
    });
    // Las líneas cambiaron de alto: la que suena vuelve al centro.
    const p = caja.querySelector("#letra.sincronizada p.actual");
    if (p) p.parentElement.scrollTop = p.offsetTop - p.parentElement.clientHeight / 2 + p.clientHeight / 2;
  };
  decir("");
  if (!traducir) return pintar(null);
  if (traducida?.letra === letra) return pintar(traducida.lineas);
  decir("Traduciendo…");
  let r = null, problema = "";
  try { r = await llamar("musica.Servicio.TraducirLetra", cancion.id, letra.lineas.map((l) => l.texto)); }
  catch (e) { problema = e?.message || String(e); }
  if (!sigue()) return;
  decir(r?.espanol ? "Ya está en español" : r?.faltaClave ? "Falta la clave de DeepL" : problema);
  if (r?.faltaClave && pedida) { avisar("Para traducir, pega tu clave gratuita de DeepL en Ajustes"); ir("#/ajustes"); }
  if (!r?.lineas) return;
  if (!r.lineas.some(Boolean)) decir("Ya está en español");
  traducida = { letra, lineas: r.lineas };
  if (traducir) pintar(r.lineas);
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
