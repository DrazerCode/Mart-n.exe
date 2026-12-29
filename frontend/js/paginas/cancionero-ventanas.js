// cancionero-ventanas.js: lo que se abre encima del Cancionero (v0.10).
//   elegirCancion()          una canción de la Colección, con buscador
//   elegirHoja(hojas)        una del Cancionero
//   editarTexto(hoja)        título, artista, género y la canción como texto
//   pegarAcordes(hoja, buscar)  los acordes copiados de una página
//   elegirAcorde(donde, …)   el menú para poner un acorde sobre la letra
import { iconos } from "../iconos.js";
import { texto } from "../formato.js";
import { llamar } from "../go.js";
import { ventana } from "../aviso.js";
import { leerAcorde } from "../ensayo/acordes.js";
import { acordesDe, transponer } from "../ensayo/cancion.js";
import { datosDe, desdePegado } from "../ensayo/pegar.js";

const plano = (s) => String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
const VISIBLES = 60;

// Una lista con buscador. filas: [{ valor, nombre, detalle }]. Devuelve el valor elegido, o null.
export function elegirDeLista({ titulo, busca, filas }) {
  const lista = filas.map((f) => ({ ...f, donde: plano(`${f.nombre} ${f.detalle}`) }))
    .sort((a, b) => a.nombre.localeCompare(b.nombre, "es"));
  return ventana(`
    <h3>${titulo}</h3>
    <label class="buscador">${iconos.buscar}<input type="search" placeholder="${busca}" aria-label="${busca}" autocomplete="off" spellcheck="false"></label>
    <div class="cn-resultados"></div>
    <div class="botones"><button type="button" class="boton" data-cancelar>Cancelar</button></div>`, (d, cerrar) => {
    d.classList.add("ancha");
    const campo = d.querySelector("input");
    const zona = d.querySelector(".cn-resultados");
    let vistas = [];
    const pintar = () => {
      const palabras = plano(campo.value).split(/\s+/).filter(Boolean);
      vistas = lista.filter((x) => palabras.every((p) => x.donde.includes(p))).slice(0, VISIBLES);
      zona.innerHTML = vistas.map((f, i) => `<button type="button" data-i="${i}"><span>${texto(f.nombre)}</span><span class="apagado">${texto(f.detalle)}</span></button>`).join("") || `<p class="apagado">Sin resultados.</p>`;
      zona.querySelectorAll("[data-i]").forEach((b) => { b.onclick = () => cerrar(vistas[Number(b.dataset.i)].valor); });
    };
    campo.oninput = pintar;
    campo.onkeydown = (e) => { if (e.key === "Enter") { e.preventDefault(); if (vistas[0]) cerrar(vistas[0].valor); } };
    pintar();
    setTimeout(() => campo.focus(), 0);
  });
}

// Una canción de la Colección, o null.
export async function elegirCancion() {
  const todas = await llamar("musica.Servicio.TodasLasCanciones").catch(() => []);
  return elegirDeLista({ titulo: "De la Colección", busca: "Canción, artista o disco", filas: (todas || []).map((c) => ({ valor: c, nombre: c.titulo, detalle: `${c.artista} · ${c.disco}` })) });
}
// Una canción del Cancionero, o null.
export const elegirHoja = (hojas) => elegirDeLista({
  titulo: "Del Cancionero", busca: "Canción o artista", filas: hojas.map((h) => ({ valor: h, nombre: h.titulo, detalle: h.artista })),
});

// Devuelve { titulo, artista, genero, texto, cejilla } o null. Lo pegado desde una página, con
// los acordes en su propio renglón, se convierte solo.
export function editarTexto(hoja, { nueva = false } = {}) {
  const campo = (id, nombre) => `<label>${nombre}<input type="text" data-campo="${id}" maxlength="120" value="${texto(hoja[id])}" autocomplete="off" spellcheck="false"></label>`;
  return ventana(`
    <form method="dialog" class="cn-ventana-texto">
      <h3>${nueva ? "Canción propia" : "Editar como texto"}</h3>
      <div class="cn-campos">${campo("titulo", "Título")}${campo("artista", "Artista")}${campo("genero", "Género")}</div>
      <textarea class="mono" rows="18" spellcheck="false" aria-label="Letra con acordes" placeholder="[Am]Letra con los [F]acordes entre corchetes"></textarea>
      <div class="botones">
        <button type="button" class="boton" data-cancelar>Cancelar</button>
        <button type="submit" class="boton principal">Guardar</button>
      </div>
    </form>`, (d, cerrar) => {
    d.classList.add("ancha");
    const area = d.querySelector("textarea");
    area.value = hoja.texto;
    const de = (id) => d.querySelector(`[data-campo="${id}"]`);
    let cejilla = hoja.cejilla;
    const revisar = () => { d.querySelector("[type=submit]").disabled = !de("titulo").value.trim(); };
    de("titulo").oninput = revisar;
    revisar();
    area.addEventListener("paste", (e) => {
      const pegado = e.clipboardData?.getData("text/plain");
      if (!pegado || !pegado.includes("\n")) return;
      e.preventDefault();
      const info = datosDe(pegado);
      // Aquí se escribe lo que se pisa: si lo pegado trae {capo: 2}, basta con anotar la cejilla.
      if (info.cejilla && area.selectionStart === 0 && area.selectionEnd === area.value.length) cejilla = info.cejilla;
      if (info.titulo && !de("titulo").value) de("titulo").value = info.titulo;
      if (info.artista && !de("artista").value) de("artista").value = info.artista;
      // Lo que ya quedó en los campos no hace falta como texto.
      const sinDatos = pegado.replace(/^\s*\{\s*(title|t|subtitle|st|artist|key|capo)\s*:[^}]*\}[ \t]*\r?\n?/gim, "");
      area.setRangeText(desdePegado(sinDatos), area.selectionStart, area.selectionEnd, "end");
      revisar();
    });
    d.querySelector("form").onsubmit = (e) => {
      e.preventDefault();
      if (!de("titulo").value.trim()) return;
      cerrar({ titulo: de("titulo").value.trim(), artista: de("artista").value.trim(), genero: de("genero").value.trim(), texto: area.value.replace(/\s+$/, ""), cejilla });
    };
    setTimeout(() => (nueva || !hoja.titulo ? de("titulo") : area).focus(), 0);
  });
}

// «Buscar acordes» (0.10.4): el navegador ya se abrió con la búsqueda; aquí se pega lo copiado.
// buscar() lo abre de nuevo. Devuelve { texto, cejilla } (ChordPro, como venía) o null.
export function pegarAcordes(hoja, buscar) {
  return ventana(`
    <form method="dialog" class="cn-ventana-texto">
      <h3>Acordes de «${texto(hoja.titulo)}»</h3>
      <textarea class="mono" rows="18" spellcheck="false" aria-label="Letra con acordes" placeholder="Pega aquí la letra con acordes"></textarea>
      <div class="botones">
        <button type="button" class="boton con-icono" data-buscar>${iconos.buscar}Buscar de nuevo</button>
        <span class="apagado cn-cuantos-acordes" role="status"></span>
        <span class="separa"></span>
        <button type="button" class="boton" data-cancelar>Cancelar</button>
        <button type="submit" class="boton principal" disabled>${hoja.acordes.length ? "Reemplazar" : "Usar"}</button>
      </div>
    </form>`, (d, cerrar) => {
    d.classList.add("ancha");
    const area = d.querySelector("textarea");
    let cejilla = 0;
    const revisar = () => {
      const n = acordesDe(area.value).length;
      d.querySelector("[role=status]").textContent = area.value.trim() ? `${n || "Sin"} ${n === 1 ? "acorde" : "acordes"}` : "";
      d.querySelector("[type=submit]").disabled = !n;
    };
    area.oninput = revisar;
    area.addEventListener("paste", (e) => {
      const pegado = e.clipboardData?.getData("text/plain");
      if (!pegado) return;
      e.preventDefault();
      cejilla = datosDe(pegado).cejilla || cejilla;
      area.setRangeText(desdePegado(pegado.replace(/^\s*\{[^}\n]*:[^}\n]*\}[ \t]*\r?\n?/gm, (l) => (/\{\s*(c|comment|ci|chorus|soc|sov|sob|start_of_\w+)\s*:/i.test(l) ? l : ""))), area.selectionStart, area.selectionEnd, "end");
      revisar();
    });
    d.querySelector("[data-buscar]").onclick = () => buscar();
    d.querySelector("form").onsubmit = (e) => { e.preventDefault(); if (acordesDe(area.value).length) cerrar({ texto: area.value.trimEnd(), cejilla }); };
    setTimeout(() => area.focus(), 0);
  });
}

// El menú para un acorde: escribirlo, o elegir uno de la canción o del tono.
// Devuelve el nombre, "" para quitarlo o null si se cerró.
export function elegirAcorde(donde, { actual, usados, delTono }) {
  return new Promise((resolver) => {
    document.querySelector(".cn-elegir")?.cerrar();
    const menu = document.createElement("div");
    menu.className = "menu cn-elegir";
    menu.setAttribute("role", "dialog");
    menu.setAttribute("aria-label", "Acorde");
    const botones = (lista) => `<div class="cn-opciones">${lista.map((a) => `<button type="button" data-elige="${texto(a)}">${texto(a)}</button>`).join("")}</div>`;
    const otros = delTono.filter((a) => !usados.includes(a));
    menu.innerHTML = `
      <input type="text" class="mono" value="${texto(actual)}" placeholder="Am" maxlength="14" aria-label="Acorde" autocomplete="off" spellcheck="false">
      ${usados.length ? botones(usados) : ""}
      ${otros.length ? `<div class="menu-titulo">Del tono</div>${botones(otros)}` : ""}
      ${actual ? `<button type="button" data-elige="">${iconos.borrar}<span>Quitar</span></button>` : ""}`;
    document.body.append(menu);
    const r = donde.getBoundingClientRect();
    menu.style.left = `${Math.max(8, Math.min(r.left - 12, innerWidth - menu.offsetWidth - 8))}px`;
    const abajo = r.bottom + 8;
    menu.style.top = `${abajo + menu.offsetHeight > innerHeight - 8 ? Math.max(8, r.top - menu.offsetHeight - 26) : abajo}px`;

    const campo = menu.querySelector("input");
    const cerrar = (valor = null) => {
      document.removeEventListener("pointerdown", afuera, true);
      menu.remove();
      resolver(valor);
    };
    menu.cerrar = cerrar;
    const afuera = (e) => { if (!menu.contains(e.target)) cerrar(); };
    document.addEventListener("pointerdown", afuera, true);
    menu.querySelectorAll("[data-elige]").forEach((b) => { b.onclick = (e) => { e.stopPropagation(); cerrar(b.dataset.elige); }; });
    menu.onkeydown = (e) => { if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); cerrar(); } };
    campo.oninput = () => campo.classList.remove("mal");
    campo.onkeydown = (e) => {
      if (e.key !== "Enter") return;
      e.preventDefault();
      e.stopPropagation();
      const v = campo.value.trim();
      if (!v) return cerrar("");
      if (!leerAcorde(v) && !/^n\.?c\.?$/i.test(v)) return campo.classList.add("mal");
      cerrar(transponer(v[0].toUpperCase() + v.slice(1), 0));
    };
    campo.focus();
    campo.select();
  });
}
