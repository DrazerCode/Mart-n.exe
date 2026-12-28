// sonando.js: la pantalla de lo que suena, que sube desde el reproductor chico. En el centro va la
// portada, la letra o la cola. Funciona igual si suena aquí o en el PC (app.js decide a quién se le pide).
import { iconos } from "./js/iconos.js";
import { tonoDe } from "./js/tono.js";
import { leerLetra, lineaActual } from "./js/coleccion/letra.js";
import { $, app, corazon, esFavorita, fondo, leer, menuCancion, portadaURL, puntos, reloj, texto } from "./remoto/comun.js";

for (const [id, icono] of [["cerrar-sonando", "abajo"], ["ver-cola", "lista"], ["anterior", "anterior"], ["siguiente", "siguiente"], ["mini-siguiente", "siguiente"],
  ["aleatorio", "aleatorio"], ["atras5", "atras5"], ["adelante5", "adelante5"], ["ver-letra", "letra"]]) $(id).innerHTML = iconos[icono];
$("opciones").innerHTML = puntos;

let est = {};
let arrastrando = false; // el dedo está en la barra de avance

// ---------- Botones ----------
for (const [id, accion, valor] of [["alternar", "alternar"], ["mini-alternar", "alternar"], ["anterior", "anterior"], ["siguiente", "siguiente"], ["mini-siguiente", "siguiente"],
  ["aleatorio", "aleatorio"], ["repetir", "repetir"], ["atras5", "adelantar", -5], ["adelante5", "adelantar", 5]]) {
  $(id).onclick = () => app.mandar(accion, valor);
}
$("ir-artista").onclick = () => est.cancion && app.verArtista(est.cancion.artista);
$("ir-disco").onclick = () => est.cancion?.discoId && app.verDisco(est.cancion.discoId);
$("opciones").onclick = () => est.cancion && menuCancion(est.cancion, { sonando: true });
$("cola").onclick = (e) => {
  const li = e.target.closest("li[data-i]");
  if (!li) return;
  li.classList.add("elegida");
  app.mandar("irA", Number(li.dataset.i));
};

export function abrirSonando() {
  $("sonando").hidden = false;
  document.body.classList.add("con-sonando"); // que no se mueva lo de atrás
}
export function cerrarSonando() {
  $("sonando").hidden = true;
  document.body.classList.remove("con-sonando");
}
$("cerrar-sonando").onclick = cerrarSonando;
// Deslizar hacia abajo desde arriba también la cierra.
let desde = null;
$("sonando").addEventListener("touchstart", (e) => { desde = e.target.closest("input, .letra, .cola") ? null : e.touches[0].clientY; }, { passive: true });
$("sonando").addEventListener("touchend", (e) => { if (desde !== null && e.changedTouches[0].clientY - desde > 90) cerrarSonando(); });

// ---------- Portada, letra o cola ----------
let centro = "portada";
function mostrarCentro(que) {
  centro = que;
  $("portada").hidden = que !== "portada";
  $("letra").hidden = que !== "letra";
  $("panel-cola").hidden = que !== "cola";
  $("ver-letra").setAttribute("aria-pressed", String(que === "letra"));
  $("ver-cola").setAttribute("aria-pressed", String(que === "cola"));
  if (que === "letra") cargarLetra();
}
$("ver-letra").onclick = () => mostrarCentro(centro === "letra" ? "portada" : "letra");
$("ver-cola").onclick = () => mostrarCentro(centro === "cola" ? "portada" : "cola");

let letra = { sincronizada: false, lineas: [] };
let letraDe = null;
async function cargarLetra() {
  const id = est.cancion?.id;
  if (letraDe === id) return;
  letraDe = id;
  letra = { sincronizada: false, lineas: [] };
  $("letra").innerHTML = "";
  if (!id) return;
  let crudo = "";
  try { crudo = await leer(`letra/${id}`); } catch { /* sin PC y sin guardar: como si no tuviera */ }
  if (letraDe !== id) return;
  letra = { ...leerLetra(crudo || ""), vista: -1 };
  $("letra").classList.toggle("sincronizada", letra.sincronizada);
  $("letra").innerHTML = letra.lineas.map((l, i) => `<p data-linea="${i}">${texto(l.texto) || "&nbsp;"}</p>`).join("") || `<p class="vacio">Esta canción no tiene letra</p>`;
  $("letra").scrollTop = 0;
}
$("letra").onclick = (e) => {
  const l = letra.sincronizada && letra.lineas[e.target.closest("[data-linea]")?.dataset.linea];
  if (l) saltar(l.t);
};
function seguirLetra(t) {
  if (centro !== "letra" || !letra.sincronizada) return;
  const i = lineaActual(letra.lineas, t);
  if (i === letra.vista) return;
  letra.vista = i;
  $("letra").querySelectorAll("p").forEach((p, k) => p.classList.toggle("ahora", k === i));
  const p = $("letra").children[i];
  if (p) $("letra").scrollTo({ top: p.offsetTop - $("letra").clientHeight / 2 + p.clientHeight / 2, behavior: "smooth" });
}

// ---------- Avance ----------
const barra = $("barra");
const rellenar = () => barra.style.setProperty("--relleno", `${barra.value / 10}%`);
barra.oninput = () => {
  arrastrando = true;
  rellenar();
  $("actual").textContent = reloj((barra.value / 1000) * (est.total || 0));
};
barra.onchange = () => {
  arrastrando = false;
  if (est.total) saltar((barra.value / 1000) * est.total);
};
function saltar(s) {
  est.actual = s;
  est.hora = Date.now();
  app.mandar("buscar", s);
}
// Entre un aviso y otro, el tiempo se calcula aquí para que avance suave.
function pintarTiempo() {
  if (arrastrando || $("sonando").hidden) return;
  const total = est.total || 0;
  const t = Math.min((est.actual || 0) + (est.sonando ? (Date.now() - est.hora) / 1000 : 0), total || Infinity);
  $("actual").textContent = reloj(t);
  $("total").textContent = reloj(total);
  barra.value = total ? (t / total) * 1000 : 0;
  rellenar();
  seguirLetra(t);
}
setInterval(pintarTiempo, 250);

// ---------- Pintar ----------
let cancionVista = null;
let colaVista = null;
export function pintarSonando(nuevo) {
  est = nuevo;
  const c = est.cancion;
  if (!c) cerrarSonando();
  const clave = c && `${c.id}|${c.portada}|${est.tono}`;
  if (c && clave !== cancionVista) {
    const chica = portadaURL(c);
    const grande = portadaURL(c, 600);
    for (const [id, valor] of [["titulo", c.titulo || "Sin título"], ["mini-titulo", c.titulo || "Sin título"], ["ir-artista", c.artista], ["mini-artista", c.artista], ["ir-disco", c.disco]]) $(id).textContent = valor || "";
    $("mini-portada").style.backgroundImage = chica ? `url("${chica}")` : "";
    $("portada").style.backgroundImage = grande ? `url("${grande}")` : "";
    $("portada").innerHTML = grande ? "" : iconos.nota;
    $("mi-corazon").innerHTML = corazon(c, "grande");
    teñir(c);
  }
  cancionVista = clave;
  if (centro === "letra") cargarLetra();
  $("mi-corazon").firstElementChild?.classList.toggle("lleno", !!c && esFavorita(c));

  for (const id of ["alternar", "mini-alternar"]) {
    $(id).innerHTML = est.sonando ? iconos.pausa : iconos.reproducir;
    $(id).setAttribute("aria-label", est.sonando ? "Pausa" : "Reproducir");
  }
  $("ahora").classList.toggle("pausado", !est.sonando);
  $("salida").innerHTML = `${iconos.volumen}<span>${texto(est.salida || "")}</span>`;
  $("aleatorio").setAttribute("aria-pressed", String(!!est.aleatorio));
  $("repetir").innerHTML = est.repetir === "una" ? iconos.repetirUna : iconos.repetir;
  $("repetir").setAttribute("aria-pressed", String(!!est.repetir && est.repetir !== "no"));

  const cola = est.cola || [];
  const claveCola = cola.map((x) => x.id).join();
  if (claveCola !== colaVista) {
    colaVista = claveCola;
    $("cola").innerHTML = cola.map((x, i) => `<li data-i="${i}"><div class="mini" ${fondo(portadaURL(x))}></div><div class="txt"><b>${texto(x.titulo || "Sin título")}</b><span>${texto(x.artista)}</span></div></li>`).join("")
      || `<li class="vacia">No hay más canciones en la cola</li>`;
  }
  pintarTiempo();
}

// Tiñe la app con el color vivo de la portada, como el Remoto y el escritorio (tono.js).
let tonoDe_ = null;
async function teñir(c) {
  tonoDe_ = c;
  const t = est.tono === "no" ? null : await tonoDe(c, "portada/").catch(() => null);
  if (tonoDe_ !== c) return; // llegó otra canción mientras tanto
  if (t) document.documentElement.style.setProperty("--tono", t);
  else document.documentElement.style.removeProperty("--tono");
}
