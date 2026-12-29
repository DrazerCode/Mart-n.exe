// tablaturas-ventanas.js: lo que se abre encima de Tablaturas.
//   pegarTablatura(…)   una escrita como texto (la usa también el Cancionero). Entenderla es cosa
//                       de ensayo/tablatura-pegar.js
//   abrirGuitarPro()    un archivo de Guitar Pro y una de sus pistas (ensayo/tablatura-guitarpro.js)
//   elegirPostura(…)    un acorde del diccionario (ensayo/acordes.js) y cómo se pisa
import { iconos } from "../iconos.js";
import { texto } from "../formato.js";
import { avisar, ventana } from "../aviso.js";
import { INSTRUMENTOS, leerPlantillas, resumen } from "../ensayo/afinaciones.js";
import { COMPASES } from "../ensayo/metronomo.js";
import { Editor, escribirContenido } from "../ensayo/tablatura.js";
import { afinacionPegada, compasPegado, leerPegada } from "../ensayo/tablatura-pegar.js";
import { leerAcorde, leerPropios, mismasCuerdas, posiciones, reconocer } from "../ensayo/acordes.js";
import { svgDiagrama } from "../ensayo/diagrama.js";
import { convertirPista, leerGuitarPro, pistasDe } from "../ensayo/tablatura-guitarpro.js";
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

// ---------- Guitar Pro ----------
const elegirArchivo = () => new Promise((resolver) => {
  const campo = document.createElement("input");
  campo.type = "file";
  campo.accept = ".gp,.gpx,.gp5,.gp4,.gp3";
  campo.onchange = () => resolver(campo.files[0] || null);
  campo.oncancel = () => resolver(null);
  campo.click();
});

const FUERA = {
  voces: (n) => `la segunda voz de ${cuantos(n, "compás", "compases")}`,
  adornos: (n) => cuantos(n, "nota de adorno", "notas de adorno"),
  armonicos: (n) => `${cuantos(n, "armónico", "armónicos")} como nota normal`,
  trastes: (n) => cuantos(n, "nota fuera del mástil", "notas fuera del mástil"),
  ritmos: (n) => cuantos(n, "ritmo aproximado", "ritmos aproximados"),
};
const INFO_GP = "El archivo se lee con alphaTab (alphatab.net) y no se modifica. Se crea una tablatura nueva con la pista elegida.";

// Devuelve la pista elegida como tablatura lista para guardar (sin id), o null.
export async function abrirGuitarPro() {
  const archivo = await elegirArchivo();
  if (!archivo) return null;
  let partitura;
  try {
    partitura = await leerGuitarPro(new Uint8Array(await archivo.arrayBuffer()));
  } catch {
    avisar("No se pudo leer ese archivo de Guitar Pro");
    return null;
  }
  return elegirPista(partitura, archivo.name.replace(/\.\w+$/, ""));
}

export function elegirPista(partitura, nombreArchivo) {
  const pistas = pistasDe(partitura);
  const primera = pistas.find((p) => p.sirve);
  if (!primera) { avisar("Ese archivo no tiene pistas de cuerdas"); return Promise.resolve(null); }
  const cancion = partitura.title.trim() || nombreArchivo;
  const tituloDe = (p) => (pistas.filter((x) => x.sirve).length > 1 ? `${cancion} – ${p.nombre}` : cancion).slice(0, 80);
  return ventana(`
    <form method="dialog" class="cn-ventana-texto tb-pegar">
      <h3>Abrir Guitar Pro</h3>
      <span class="info" tabindex="0" aria-label="${INFO_GP}">${iconos.info}<span class="globo" role="tooltip">${INFO_GP}</span></span>
      <div class="tb-pegar-campos"><label>Título<input type="text" data-campo="titulo" maxlength="80" autocomplete="off" spellcheck="false"></label></div>
      <div class="tb-pegar-lados tb-gp-lados">
        <div class="tb-pistas" role="radiogroup" aria-label="Pistas">
          ${pistas.map((p) => `<button type="button" role="radio" aria-checked="false" data-pista="${p.indice}" ${p.sirve ? "" : "disabled"}>
            <span>${texto(p.nombre)}</span><span class="apagado">${p.sirve ? `${INSTRUMENTOS.find((i) => i.id === p.instrumento).nombre} · ${texto(p.afinacion)}` : p.motivo}</span></button>`).join("")}
        </div>
        <div class="tb-hoja tb-previa"><div class="tb-papel"></div></div>
      </div>
      <div class="botones">
        <span class="apagado tb-pegar-estado" role="status"></span>
        <span class="separa"></span>
        <button type="button" class="boton" data-cancelar>Cancelar</button>
        <button type="submit" class="boton principal">Crear</button>
      </div>
    </form>`, (d, cerrar) => {
    d.classList.add("ancha", "tb-ventana-pegar");
    const titulo = d.querySelector("[data-campo=titulo]");
    const previa = d.querySelector(".tb-previa");
    const hoja = new HojaTablatura(d.querySelector(".tb-papel"));
    let lista = null;
    let aMano = false; // escribió el título: ya no cambia con la pista
    const elegir = (p) => {
      const { tablatura, fuera } = convertirPista(partitura, p.indice);
      lista = tablatura;
      if (!aMano) titulo.value = tituloDe(p);
      d.querySelectorAll("[data-pista]").forEach((b) => b.setAttribute("aria-checked", String(Number(b.dataset.pista) === p.indice)));
      previa.scrollTop = 0;
      hoja.dibujar(new Editor(tablatura));
      const quedan = Object.entries(fuera).filter(([, n]) => n).map(([que, n]) => FUERA[que](n));
      d.querySelector("[role=status]").textContent = [cuantos(p.compases, "compás", "compases"), `♩ = ${tablatura.bpm}`, quedan.length ? `sin convertir: ${quedan.join(", ")}` : ""].filter(Boolean).join(" · ");
      listo();
    };
    const listo = () => { d.querySelector("[type=submit]").disabled = !titulo.value.trim(); };
    titulo.oninput = () => { aMano = true; listo(); };
    d.querySelectorAll("[data-pista]").forEach((b) => { b.onclick = () => elegir(pistas[Number(b.dataset.pista)]); });
    d.querySelector("form").onsubmit = (e) => {
      e.preventDefault();
      if (lista && titulo.value.trim()) cerrar({ ...lista, titulo: titulo.value.trim() });
    };
    setTimeout(() => { elegir(primera); d.querySelector(`[data-pista="${primera.indice}"]`).focus(); }, 0); // ya se ve, y tiene ancho
  });
}
