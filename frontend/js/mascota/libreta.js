// libreta.js: las notas libres que custodia la mascota (0.11.22), en una hoja al costado de la página.
//
//   alternarLibreta()  → la abre o la cierra (mascota.js, al tocar a la mascota)
//
// No se cierra al hacer clic fuera ni al cambiar de página: sirve para anotar sobre lo que se está
// viendo. Lo escrito a medias sigue ahí al volver a abrirla. Al anotar avisa con el evento «nota».
// Las notas están en la base (internal/biblioteca/libreta.go).
import { copiar, llamar } from "../go.js";
import { avisar, confirmar, preguntar } from "../aviso.js";
import { cuantos, texto } from "../formato.js";
import { iconos } from "../iconos.js";
import { diaNota, paraCopiar } from "./notas.js";

const S = "musica.Servicio.";
const LARGO = 2000;
let hoja = null, notas = [], editando = 0, volverA = null;
const $ = (s) => hoja.querySelector(s);

export function alternarLibreta() {
  if (!hoja) montar();
  if (!hoja.hidden) return cerrar();
  volverA = document.activeElement;
  hoja.hidden = false;
  cargar();
  $("#lb-nueva").focus();
}
function cerrar() {
  hoja.hidden = true;
  editando = 0;
  (volverA?.isConnected ? volverA : document.querySelector(".ms-ave"))?.focus({ preventScroll: true });
}

function montar() {
  hoja = document.getElementById("libreta");
  hoja.innerHTML = `
    <header><h2>Libreta</h2>
      <button class="boton-redondo" id="lb-copiar" title="Copiar las pendientes" aria-label="Copiar las pendientes">${iconos.copiar}</button>
      <button class="boton-redondo" id="lb-cerrar" title="Cerrar" aria-label="Cerrar">${iconos.quitar}</button></header>
    <textarea id="lb-nueva" rows="2" maxlength="${LARGO}" placeholder="Anotar…" aria-label="Nota nueva"></textarea>
    <ul id="lb-notas" aria-label="Notas"></ul>`;
  $("#lb-cerrar").onclick = cerrar;
  $("#lb-copiar").onclick = async (e) => {
    const boton = e.currentTarget, n = notas.filter((x) => !x.lista).length;
    try { await copiar(paraCopiar(notas)); confirmar(boton, `${cuantos(n, "nota copiada", "notas copiadas")}`); } catch { avisar("No se pudo copiar"); }
  };
  const nueva = $("#lb-nueva");
  nueva.oninput = () => crecer(nueva);
  nueva.onkeydown = (e) => { if (esIntro(e)) { e.preventDefault(); anotar(); } };
  hoja.addEventListener("keydown", (e) => {
    if (e.key !== "Escape" || document.querySelector(".menu-contextual")) return;
    e.preventDefault();
    e.stopPropagation();
    if (editando) return dejarDeEditar();
    cerrar();
  });
  $("#lb-notas").onclick = (e) => {
    const b = e.target.closest("[data-hacer]"), n = b && notas.find((x) => x.id === Number(b.closest("li").dataset.nota));
    if (n) ({ marcar, editar, borrar })[b.dataset.hacer](n);
  };
}
const esIntro = (e) => e.key === "Enter" && !e.shiftKey && !e.isComposing; // Mayús + Intro baja de línea
function crecer(area) {
  area.style.height = "auto";
  area.style.height = `${area.scrollHeight + 2}px`;
}

async function cargar() {
  const l = await llamar(`${S}NotasLibreta`).catch(() => null);
  if (!l) return avisar("No se pudieron leer las notas");
  notas = l;
  pintar();
}
// Hace el cambio y vuelve a leer. Devuelve si se pudo.
async function cambiar(metodo, ...datos) {
  try { await llamar(S + metodo, ...datos); } catch { avisar("No se pudo guardar"); return false; }
  await cargar();
  return true;
}

function pintar() {
  $("#lb-copiar").disabled = !notas.some((n) => !n.lista);
  $("#lb-notas").innerHTML = notas.map((n) => `
    <li data-nota="${n.id}" class="${n.lista ? "lista" : ""}">
      <button class="lb-marca" data-hacer="marcar" role="checkbox" aria-checked="${n.lista > 0}" aria-label="Resuelta">${n.lista ? iconos.listo : ""}</button>
      ${n.id === editando ? `<textarea rows="1" maxlength="${LARGO}" aria-label="Editar nota">${texto(n.texto)}</textarea>`
        : `<button class="lb-texto" data-hacer="editar" title="Editar">${texto(n.texto)}</button>
      <time>${diaNota(n.creada)}</time>
      <button class="lb-borrar" data-hacer="borrar" title="Borrar" aria-label="Borrar">${iconos.borrar}</button>`}
    </li>`).join("");
}
const enfocar = (id, que) => $(`[data-nota="${id}"] [data-hacer="${que}"]`)?.focus();

let guardando = false;
async function anotar() {
  const nueva = $("#lb-nueva"), escrito = nueva.value.trim();
  if (!escrito || guardando) return;
  guardando = true;
  if (await cambiar("AnotarLibreta", escrito)) {
    nueva.value = "";
    crecer(nueva);
    window.dispatchEvent(new CustomEvent("nota")); // la mascota lo celebra
  }
  guardando = false;
}
async function marcar(n) {
  if (await cambiar("MarcarNotaLibreta", n.id, !n.lista)) enfocar(n.id, "marcar");
}
async function borrar(n) {
  if (!await preguntar({ titulo: "¿Borrar esta nota?", texto: n.texto.length > 120 ? `${n.texto.slice(0, 120)}…` : n.texto, boton: "Borrar", peligro: true })) return;
  if (await cambiar("BorrarNotaLibreta", n.id)) $("#lb-nueva").focus();
}
// Se edita ahí mismo: Intro o salir del campo guardan, y Esc lo deja como estaba.
function editar(n) {
  editando = n.id;
  pintar();
  const area = $(`[data-nota="${n.id}"] textarea`);
  const guardar = async (conFoco) => {
    if (editando !== n.id) return;
    const t = area.value.trim();
    editando = 0;
    if (t && t !== n.texto) await cambiar("CambiarNotaLibreta", n.id, t); else pintar();
    if (conFoco) enfocar(n.id, "editar");
  };
  crecer(area);
  area.focus();
  area.setSelectionRange(area.value.length, area.value.length);
  area.oninput = () => crecer(area);
  area.onkeydown = (e) => { if (esIntro(e)) { e.preventDefault(); guardar(true); } };
  area.onblur = () => guardar(false);
}
function dejarDeEditar() {
  const id = editando;
  editando = 0;
  pintar();
  enfocar(id, "editar");
}
