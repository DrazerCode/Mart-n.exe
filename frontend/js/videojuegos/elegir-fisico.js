// elegir-fisico.js: ventanita para agregar un juego físico, o decir que es otro.
// Devuelve { consola, titulo, caja } o null si se canceló.
import { llamar } from "../go.js";
import { ventana } from "../aviso.js";
import { plano, texto } from "../formato.js";
import { VITRINA } from "./vitrina.js";

const ULTIMA = "fisicos.consola"; // los juegos se suelen agregar de a varios de la misma

export async function elegirFisico(f) {
  const consola = f?.consola || localStorage.getItem(ULTIMA) || "switch";
  const r = await ventana(`
    <form method="dialog" class="cual-es">
      <h3>${f ? "¿Qué juego es?" : "Agregar juego"}</h3>
      <select aria-label="Consola">${VITRINA.map((g) => `<optgroup label="${g.nombre}">${g.consolas.map((c) => `<option value="${c.id}" ${c.id === consola ? "selected" : ""}>${c.nombre}</option>`).join("")}</optgroup>`).join("")}</select>
      <input type="text" maxlength="120" value="${texto(f?.titulo || "")}" placeholder="Título" aria-label="Título" spellcheck="false">
      <div class="cual-es-lista" role="listbox" aria-label="Juegos"></div>
      <div class="botones">
        <button type="button" class="boton" data-cancelar>Cancelar</button>
        <button type="submit" class="boton principal">${f ? "Guardar" : "Agregar"}</button>
      </div>
    </form>`, (d, cerrar) => {
    d.classList.add("ventana-cual-es");
    const campo = d.querySelector("input"), cual = d.querySelector("select"), lista = d.querySelector(".cual-es-lista"), listo = d.querySelector("[type=submit]");
    let espera, pedido = 0, opciones = [];
    const elegir = (o) => cerrar({ consola: cual.value, titulo: o.titulo, caja: o.nombre });
    const buscar = async () => {
      const yo = ++pedido, que = campo.value.trim();
      opciones = [];
      let html = "";
      if (que) {
        try {
          const l = await llamar("videojuegos.Servicio.BuscarCaja", cual.value, que);
          if (yo !== pedido) return;
          opciones = l;
          html = l.map((o, i) => `<button type="button" role="option" data-i="${i}"><span>${texto(o.titulo)}</span><span class="apagado">${texto(o.region)}</span></button>`).join("");
        } catch (e) { html = `<p class="apagado">${texto(e?.message || e)}</p>`; }
      }
      if (yo !== pedido) return;
      lista.innerHTML = html;
      lista.querySelectorAll("[data-i]").forEach((b) => { b.onclick = () => elegir(opciones[b.dataset.i]); });
    };
    const revisar = () => { listo.disabled = !campo.value.trim(); };
    campo.oninput = () => { revisar(); opciones = []; clearTimeout(espera); espera = setTimeout(buscar, 200); };
    cual.onchange = buscar;
    // Con lo escrito tal cual: si es el nombre exacto de uno de la lista, se queda con su portada.
    d.querySelector("form").onsubmit = (e) => {
      e.preventDefault();
      const titulo = campo.value.trim();
      if (!titulo) return;
      const igual = opciones.find((o) => plano(o.titulo) === plano(titulo));
      if (igual) return elegir(igual);
      const mismo = f && f.titulo === titulo && f.consola === cual.value;
      cerrar({ consola: cual.value, titulo, caja: mismo ? f.caja : "" });
    };
    revisar();
    if (f) buscar();
    setTimeout(() => { campo.focus(); campo.select(); }, 0);
  });
  llamar("videojuegos.Servicio.SoltarBusqueda").catch(() => {});
  if (r) localStorage.setItem(ULTIMA, r.consola);
  return r;
}
