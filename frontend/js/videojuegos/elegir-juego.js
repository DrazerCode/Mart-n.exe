// elegir-juego.js: ventanita para decir a mano qué juego es (portada, año y género salen de ahí).
import { llamar } from "../go.js";
import { ventana } from "../aviso.js";
import { texto } from "../formato.js";

// Devuelve el nombre oficial elegido, «» si se pidió que lo busque la app, o null si se canceló.
export async function elegirCualEs(j) {
  const r = await ventana(`
    <div class="cual-es">
      <h3>¿Qué juego es?</h3>
      <input type="search" value="${texto(j.titulo)}" aria-label="Buscar juego" spellcheck="false">
      <div class="cual-es-lista" role="listbox" aria-label="Juegos"></div>
      <div class="botones">
        <button type="button" class="boton" data-solo>Que lo busque la app</button>
        <button type="button" class="boton" data-cancelar>Cancelar</button>
      </div>
    </div>`, (d, cerrar) => {
    d.classList.add("ventana-cual-es");
    const campo = d.querySelector("input"), lista = d.querySelector(".cual-es-lista");
    let espera, pedido = 0;
    const buscar = async () => {
      const yo = ++pedido;
      let html;
      try {
        const l = await llamar("videojuegos.Servicio.BuscarJuego", j.id, campo.value);
        html = l.map((o) => `<button type="button" role="option" data-nombre="${texto(o.nombre)}"><span>${texto(o.titulo)}</span><span class="apagado">${[o.region, o.portada ? "" : "sin portada"].filter(Boolean).map(texto).join(" · ")}</span></button>`).join("") || `<p class="apagado">Nada con ese nombre</p>`;
      } catch (e) { html = `<p class="apagado">${texto(e?.message || e)}</p>`; }
      if (yo !== pedido) return;
      lista.innerHTML = html;
      lista.querySelectorAll("[data-nombre]").forEach((b) => { b.onclick = () => cerrar(b.dataset.nombre); });
    };
    campo.oninput = () => { clearTimeout(espera); espera = setTimeout(buscar, 200); };
    campo.onkeydown = (e) => { if (e.key === "Enter") { e.preventDefault(); lista.querySelector("button")?.focus(); } };
    d.querySelector("[data-solo]").onclick = () => cerrar("");
    buscar();
    setTimeout(() => { campo.focus(); campo.select(); }, 0);
  });
  llamar("videojuegos.Servicio.SoltarBusqueda").catch(() => {});
  return r;
}
