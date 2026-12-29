// agregar-lista.js: las ventanas de «Agregar» para una lista de YouTube.
//
//   preguntarLista(mix)      → el enlace es de un video dentro de una lista: "video", "lista" o null
//   elegirDeLista(l, marcas) → casillas para elegir los videos y una marca opcional.
//                              Devuelve { videos, marca } o null si se canceló.
import { texto, numero } from "../formato.js";
import { ventana } from "../aviso.js";
import { iconos } from "../iconos.js";
import { reloj } from "../coleccion/canciones.js";
import { vieneElegido, notaDe, resumenLista } from "../coleccion/lista-youtube.js";

export const preguntarLista = (mix) => ventana(`
  <h3>${mix ? "Ese video está en un mix" : "Ese video está en una lista"}</h3>
  <div class="botones">
    <button type="button" class="boton" data-cancelar>Cancelar</button>
    <button type="button" class="boton" data-lista>${mix ? "Ver el mix" : "Ver la lista"}</button>
    <button type="button" class="boton principal" data-video>Solo el video</button>
  </div>`, (d, cerrar) => {
  d.querySelector("[data-lista]").onclick = () => cerrar("lista");
  d.querySelector("[data-video]").onclick = () => cerrar("video");
  setTimeout(() => d.querySelector("[data-video]").focus(), 0);
});

export const elegirDeLista = (l, marcas) => ventana(`
  <form method="dialog" class="lista-yt">
    <h3>${texto(l.titulo || "Lista de YouTube")}</h3>
    <p class="apagado">${texto(resumenLista(l))}</p>
    <label class="yt-todos"><input type="checkbox" data-todos><span>Todos</span></label>
    <ul class="yt-videos">${l.videos.map((v, i) => {
      const nota = notaDe(v);
      return `<li><label>
        <input type="checkbox" data-i="${i}" ${vieneElegido(v) ? "checked" : ""}>
        <span class="ag-foto">${iconos.nota}<img src="https://i.ytimg.com/vi/${texto(v.video)}/mqdefault.jpg" alt="" loading="lazy" referrerpolicy="no-referrer"></span>
        <span class="ag-datos">
          <span class="ag-nombre">${texto(v.titulo)}</span>
          <span class="ag-detalle">${texto([v.artista, v.duracionMs ? reloj(v.duracionMs) : ""].filter(Boolean).join(" · "))}${nota ? ` · <span class="ag-ya">${texto(nota)}</span>` : ""}</span>
        </span></label></li>`;
    }).join("")}</ul>
    <div class="botones">
      <label class="yt-marca">${iconos.marca}<input type="text" data-marca maxlength="80" list="yt-marcas" placeholder="Sin marca" aria-label="Marca para todas" autocomplete="off" spellcheck="false"></label>
      <datalist id="yt-marcas">${marcas.map((m) => `<option value="${texto(m)}">`).join("")}</datalist>
      <span class="separa"></span>
      <button type="button" class="boton" data-cancelar>Cancelar</button>
      <button type="submit" class="boton principal"></button>
    </div>
  </form>`, (d, cerrar) => {
  d.classList.add("ancha");
  const todos = d.querySelector("[data-todos]");
  const casillas = [...d.querySelectorAll("[data-i]")];
  const ok = d.querySelector("[type=submit]");
  const contar = () => {
    const n = casillas.filter((c) => c.checked).length;
    todos.checked = n === casillas.length;
    todos.indeterminate = n > 0 && n < casillas.length;
    ok.disabled = !n;
    ok.textContent = n ? `Agregar ${numero(n)}` : "Agregar";
  };
  casillas.forEach((c) => { c.onchange = contar; });
  todos.onchange = () => { casillas.forEach((c) => { c.checked = todos.checked; }); contar(); };
  d.querySelectorAll(".yt-videos img").forEach((i) => { i.onerror = () => i.remove(); }); // queda la nota
  d.querySelector("form").onsubmit = (e) => {
    e.preventDefault();
    if (ok.disabled) return;
    cerrar({
      videos: casillas.filter((c) => c.checked).map((c) => l.videos[Number(c.dataset.i)]).map(({ video, titulo, artista }) => ({ video, titulo, artista })),
      marca: d.querySelector("[data-marca]").value.trim(),
    });
  };
  contar();
  setTimeout(() => (ok.disabled ? todos : ok).focus(), 0);
});
