// tablaturas-ventanas.js: lo que se abre encima de Tablaturas.
//   pegarTablatura(…)   una escrita como texto (la usa también el Cancionero). Entenderla es cosa
//                       de ensayo/tablatura-pegar.js
//   elegirPostura(…)    un acorde del diccionario (ensayo/acordes.js) y cómo se pisa
import { iconos } from "../iconos.js";
import { texto } from "../formato.js";
import { ventana } from "../aviso.js";
import { INSTRUMENTOS, leerPlantillas, resumen } from "../ensayo/afinaciones.js";
import { COMPASES } from "../ensayo/metronomo.js";
import { Editor, escribirContenido } from "../ensayo/tablatura.js";
import { afinacionPegada, compasPegado, leerPegada } from "../ensayo/tablatura-pegar.js";
import { leerAcorde, leerPropios, mismasCuerdas, posiciones, reconocer } from "../ensayo/acordes.js";
import { svgDiagrama } from "../ensayo/diagrama.js";
import { HojaTablatura } from "../ensayo/tablatura-hoja.js";

const INFO = "El ritmo no viene escrito: se calcula por el espacio entre los números y se puede corregir después.";
const cuantos = (n, uno, varios) => `${n} ${n === 1 ? uno : varios}`;

// Devuelve una tablatura lista para guardar (sin id), o null.
export function pegarTablatura({ titulo = "" } = {}) {
  return ventana(`
    <form method="dialog" class="cn-ventana-texto tb-pegar">
      <h3>Pegar tablatura</h3>
      <span class="info" tabindex="0" aria-label="${INFO}">${iconos.info}<span class="globo" role="tooltip">${INFO}</span></span>
      <div class="tb-pegar-campos">
        <label>Título<input type="text" data-campo="titulo" maxlength="80" value="${texto(titulo)}" autocomplete="off" spellcheck="false"></label>
        <label>Compás<select data-campo="compas">${COMPASES.map((c) => `<option${c.id === "4/4" ? " selected" : ""}>${c.id}</option>`).join("")}</select></label>
      </div>
      <div class="tb-pegar-lados">
        <textarea class="mono" wrap="off" spellcheck="false" aria-label="Tablatura" placeholder="e|-----0-----|\nB|---1---1---|\nG|-0-------0-|\nD|-----------|\nA|-----------|\nE|-----------|"></textarea>
        <div class="tb-hoja tb-previa"><div class="tb-papel"></div></div>
      </div>
      <div class="botones">
        <span class="apagado tb-pegar-estado" role="status"></span>
        <span class="separa"></span>
        <button type="button" class="boton" data-cancelar>Cancelar</button>
        <button type="submit" class="boton principal" disabled>Crear</button>
      </div>
    </form>`, (d, cerrar) => {
    d.classList.add("ancha", "tb-ventana-pegar");
    const area = d.querySelector("textarea");
    const de = (id) => d.querySelector(`[data-campo="${id}"]`);
    const papel = d.querySelector(".tb-papel");
    const hoja = new HojaTablatura(papel);
    const plantillas = leerPlantillas(localStorage.getItem("afinador.plantillas"));
    let lista = null; // la que se crearía
    const revisar = () => {
      const compas = de("compas").value;
      const leida = leerPegada(area.value, { compas });
      const con = leida && afinacionPegada(leida, { texto: area.value, plantillas });
      lista = con && {
        instrumento: con.instrumento, afinacion: con.afinacion.nombre, cuerdas: con.afinacion.cuerdas,
        compas, bpm: leida.bpm || 90, contenido: escribirContenido(leida.compases),
      };
      papel.hidden = !lista;
      if (lista) hoja.dibujar(new Editor(lista));
      d.querySelector("[role=status]").textContent = !area.value.trim() ? "" : !lista ? "No se reconoce una tablatura" : [
        `${INSTRUMENTOS.find((i) => i.id === con.instrumento).nombre}, ${con.afinacion.nombre} (${resumen(con.afinacion)})`,
        cuantos(leida.compases.length, "compás", "compases"),
        leida.bpm ? `♩ = ${leida.bpm}` : "",
        leida.tecnicas.length ? `sin ${leida.tecnicas.join(", ")}` : "",
      ].filter(Boolean).join(" · ");
      listo();
    };
    const listo = () => { d.querySelector("[type=submit]").disabled = !lista || !de("titulo").value.trim(); };
    let reloj = 0;
    let aMano = false; // eligió el compás: ya no se cambia solo
    area.oninput = () => {
      clearTimeout(reloj);
      reloj = setTimeout(() => {
        if (!aMano) de("compas").value = compasPegado(area.value) || "4/4";
        revisar();
      }, 120);
    };
    de("compas").onchange = () => { aMano = true; revisar(); };
    de("titulo").oninput = listo;
    d.querySelector("form").onsubmit = (e) => {
      e.preventDefault();
      clearTimeout(reloj);
      revisar();
      const nombre = de("titulo").value.trim();
      if (lista && nombre) cerrar({ id: 0, titulo: nombre, ...lista, hoja: 0 });
    };
    d.addEventListener("close", () => clearTimeout(reloj));
    setTimeout(() => area.focus(), 0);
  });
}

// Devuelve { nombre, trastes } o null. trastes = null: solo el nombre, sin tocar las notas.
//   cuerdas: las de la tablatura. nombre y trastes: lo que ya hay en ese pulso.
//   usados: [{ nombre, trastes }] de esta tablatura. deLaCancion: nombres, los del Cancionero.
export function elegirPostura({ cuerdas, nombre = "", trastes = [], usados = [], deLaCancion = [] }) {
  const pisa = trastes.some((f) => f >= 0);
  const propios = leerPropios(localStorage.getItem("acordes.propios")).filter((p) => mismasCuerdas(p.cuerdas, cuerdas));
  const fichas = (titulo, lista, clave) => (lista.length ? `<div class="cn-opciones"><span class="apagado">${titulo}</span>${lista.map((x, i) => `<button type="button" data-${clave}="${i}">${texto(x.nombre ?? x)}</button>`).join("")}</div>` : "");
  return ventana(`
    <form method="dialog" class="tb-elegir">
      <h3>Acorde</h3>
      <input type="text" class="mono" maxlength="14" value="${texto(nombre || (pisa ? reconocer(trastes, cuerdas) : ""))}" placeholder="Am7" aria-label="Acorde" autocomplete="off" spellcheck="false">
      ${fichas("Ya usados", usados, "usado")}${fichas("De la canción", deLaCancion, "cancion")}
      <div class="tb-posturas"></div>
      <div class="botones">
        ${nombre ? `<button type="button" class="boton" data-quitar>Quitar el nombre</button>` : ""}
        <span class="separa"></span>
        <button type="button" class="boton" data-cancelar>Cancelar</button>
        ${pisa ? `<button type="button" class="boton" data-solo>Solo el nombre</button>` : ""}
      </div>
    </form>`, (d, cerrar) => {
    d.classList.add("ancha");
    const campo = d.querySelector("input");
    const zona = d.querySelector(".tb-posturas");
    let vistas = [];
    const pintar = () => {
      const escrito = campo.value.trim();
      const acorde = leerAcorde(escrito);
      const mios = propios.filter((p) => !escrito || p.nombre.toLowerCase() === escrito.toLowerCase());
      vistas = [...mios.map((p) => ({ nombre: p.nombre, trastes: p.trastes, propio: true })), ...(acorde ? posiciones(acorde, cuerdas).map((p) => ({ ...p, nombre: escrito })) : [])];
      campo.classList.toggle("mal", Boolean(escrito) && !vistas.length);
      zona.innerHTML = vistas.map((v, i) => `<button type="button" data-i="${i}">${svgDiagrama(v.trastes, { dedos: v.dedos, cejilla: v.cejilla, nombre: texto(v.nombre) })}${v.propio ? texto(v.nombre) : ""}</button>`).join("");
      zona.querySelectorAll("[data-i]").forEach((b) => { b.onclick = () => cerrar(vistas[Number(b.dataset.i)]); });
      const solo = d.querySelector("[data-solo]");
      if (solo) solo.disabled = !escrito;
    };
    campo.oninput = pintar;
    d.querySelectorAll("[data-usado]").forEach((b) => { b.onclick = () => cerrar(usados[Number(b.dataset.usado)]); });
    d.querySelectorAll("[data-cancion]").forEach((b) => { b.onclick = () => { campo.value = deLaCancion[Number(b.dataset.cancion)]; pintar(); campo.focus(); }; });
    d.querySelector("[data-quitar]")?.addEventListener("click", () => cerrar({ nombre: "", trastes: null }));
    d.querySelector("[data-solo]")?.addEventListener("click", () => cerrar({ nombre: campo.value.trim(), trastes: null }));
    // Intro: la primera, que es la más cómoda.
    d.querySelector("form").onsubmit = (e) => { e.preventDefault(); if (vistas[0]) cerrar(vistas[0]); };
    pintar();
    setTimeout(() => { campo.focus(); campo.select(); }, 0);
  });
}
