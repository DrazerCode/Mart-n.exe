// remoto.js: la página del iPhone o el iPad (v0.5 Remoto).
//
// Recibe el estado del PC por «estado» (Server-Sent Events: el PC avisa cada cambio) y
// manda órdenes por POST a «orden». Todas las rutas son relativas a /<clave>/, así la
// clave queda en la dirección y no hay que escribirla en ningún lado.
import { iconos } from "../js/iconos.js";

const $ = (id) => document.getElementById(id);
const reloj = (s) => {
  s = Math.max(0, Math.floor(s || 0));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
};
const texto = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const portadaURL = (c, lado = 300) => (c?.portada ? `portada/${c.portada}/${lado}` : "");

// Modo claro u oscuro: el del teléfono.
const oscuro = matchMedia("(prefers-color-scheme: dark)");
const aplicarModo = () => { document.documentElement.dataset.modo = oscuro.matches ? "oscuro" : "claro"; };
aplicarModo();
oscuro.addEventListener("change", aplicarModo);

// Íconos fijos.
$("anterior").innerHTML = iconos.anterior;
$("siguiente").innerHTML = iconos.siguiente;
$("aleatorio").innerHTML = iconos.aleatorio;
$("vol-icono").innerHTML = iconos.volumen;

let est = null;          // último estado recibido
let arrastrando = false; // el dedo está en la barra de avance
let tocandoVol = false;  // el dedo está en el volumen

// ---------- Órdenes ----------
async function mandar(accion, valor) {
  try {
    await fetch("orden", { method: "POST", body: JSON.stringify({ accion, valor }) });
  } catch {
    $("sin-conexion").hidden = false;
  }
}

function pulsar(id, accion) {
  $(id).addEventListener("click", () => {
    navigator.vibrate?.(8);
    mandar(accion);
  });
}
pulsar("alternar", "alternar");
pulsar("anterior", "anterior");
pulsar("siguiente", "siguiente");
pulsar("aleatorio", "aleatorio");
pulsar("repetir", "repetir");

// El botón grande cambia al instante (no espera al PC) para que se sienta inmediato.
$("alternar").addEventListener("click", () => {
  if (!est) return;
  est.sonando = !est.sonando;
  est.hora = Date.now();
  pintarBotones();
});

const barra = $("barra");
const rellenar = (r) => r.style.setProperty("--relleno", `${(r.value / r.max) * 100}%`);
barra.addEventListener("input", () => {
  arrastrando = true;
  rellenar(barra);
  if (est?.total) $("actual").textContent = reloj((barra.value / 1000) * est.total);
});
barra.addEventListener("change", () => {
  arrastrando = false;
  if (!est?.total) return;
  const s = (barra.value / 1000) * est.total;
  est.actual = s;
  est.hora = Date.now();
  mandar("buscar", s);
});

const volumen = $("volumen");
let volReloj = null;
volumen.addEventListener("input", () => {
  tocandoVol = true;
  rellenar(volumen);
  // Mientras se arrastra, como mucho una orden cada 120 ms.
  if (!volReloj) volReloj = setTimeout(() => { volReloj = null; mandar("volumen", volumen.value / 100); }, 120);
});
volumen.addEventListener("change", () => {
  tocandoVol = false;
  mandar("volumen", volumen.value / 100);
});

$("cola").addEventListener("click", (e) => {
  const li = e.target.closest("li[data-i]");
  if (!li) return;
  li.classList.add("elegida");
  mandar("irA", Number(li.dataset.i));
});

// ---------- Pintar ----------
function pintarBotones() {
  const sonando = !!est?.sonando;
  $("alternar").innerHTML = sonando ? iconos.pausa : iconos.reproducir;
  $("alternar").setAttribute("aria-label", sonando ? "Pausa" : "Reproducir");
  $("ahora").classList.toggle("pausado", !sonando);
}

let portadaActual = null;
function pintarCancion(c) {
  const clave = c ? `${c.id}|${c.portada}` : "";
  if (clave === portadaActual) return;
  portadaActual = clave;
  $("titulo").textContent = c ? c.titulo || "Sin título" : "Nada sonando";
  $("subtitulo").textContent = c ? [c.artista, c.disco].filter(Boolean).join(" · ") : "";
  const p = $("portada");
  const url = portadaURL(c, 600);
  p.style.backgroundImage = url ? `url("${url}")` : "";
  p.innerHTML = url ? "" : iconos.nota;
  teñir(url);
  // Pantalla de bloqueo y Centro de control del teléfono (solo muestra datos; el audio
  // sigue sonando en el PC).
  if ("mediaSession" in navigator && c) {
    navigator.mediaSession.metadata = new MediaMetadata({
      title: c.titulo || "", artist: c.artista || "", album: c.disco || "",
      artwork: url ? [{ src: new URL(url, location.href).href, sizes: "600x600", type: "image/jpeg" }] : [],
    });
  }
}

// Tiñe el fondo con el color medio de la portada.
function teñir(url) {
  const fijar = (rgb) => document.body.style.setProperty("--tinte", rgb);
  if (!url) return fijar("60, 70, 30");
  const img = new Image();
  img.onload = () => {
    const c = document.createElement("canvas");
    c.width = c.height = 16;
    const g = c.getContext("2d");
    g.drawImage(img, 0, 0, 16, 16);
    const d = g.getImageData(0, 0, 16, 16).data;
    let r = 0, v = 0, a = 0;
    for (let i = 0; i < d.length; i += 4) { r += d[i]; v += d[i + 1]; a += d[i + 2]; }
    const n = d.length / 4;
    fijar(`${Math.round(r / n)}, ${Math.round(v / n)}, ${Math.round(a / n)}`);
  };
  img.src = url;
}

function pintarCola(cola) {
  const ol = $("cola");
  if (!cola?.length) {
    ol.innerHTML = `<li class="vacia">No hay más canciones en la cola</li>`;
    return;
  }
  ol.innerHTML = cola.map((c, i) => {
    const url = portadaURL(c);
    return `<li data-i="${i}">
      <div class="mini" style="${url ? `background-image:url('${url}')` : ""}"></div>
      <div class="txt"><b>${texto(c.titulo || "Sin título")}</b><span>${texto(c.artista)}</span></div>
    </li>`;
  }).join("");
}

function pintar() {
  if (!est) return;
  pintarCancion(est.cancion);
  pintarBotones();
  $("salida").textContent = est.salida || "";
  $("aleatorio").setAttribute("aria-pressed", String(!!est.aleatorio));
  const rep = $("repetir");
  rep.innerHTML = est.repetir === "una" ? iconos.repetirUna : iconos.repetir;
  rep.setAttribute("aria-pressed", String(est.repetir !== "no"));
  if (!tocandoVol) {
    volumen.value = Math.round((est.volumen ?? 0) * 100);
    rellenar(volumen);
  }
  $("vol-icono").innerHTML = est.volumen > 0 ? iconos.volumen : iconos.silencio;
  const colaClave = JSON.stringify(est.cola?.map((c) => c.id));
  if (colaClave !== pintar.cola) { pintar.cola = colaClave; pintarCola(est.cola); }
  pintarTiempo();
}

// Entre un aviso y otro del PC, el tiempo se calcula aquí para que avance suave.
function pintarTiempo() {
  if (!est || arrastrando) return;
  const total = est.total || 0;
  let actual = est.actual || 0;
  if (est.sonando) actual += (Date.now() - est.hora) / 1000;
  if (total) actual = Math.min(actual, total);
  $("actual").textContent = reloj(actual);
  $("total").textContent = reloj(total);
  barra.value = total ? Math.round((actual / total) * 1000) : 0;
  rellenar(barra);
}
setInterval(pintarTiempo, 250);

// ---------- Conexión ----------
// «hora» viene del reloj del PC; se reemplaza por la del teléfono al llegar para que
// la diferencia entre relojes no afecte el cálculo del tiempo.
let fuente = null;
function conectar() {
  fuente?.close();
  fuente = new EventSource("estado");
  fuente.onopen = () => { $("sin-conexion").hidden = true; };
  fuente.onmessage = (e) => {
    $("sin-conexion").hidden = true;
    try { est = JSON.parse(e.data); } catch { return; }
    est.hora = Date.now();
    pintar();
  };
  fuente.onerror = () => {
    $("sin-conexion").hidden = false;
    // EventSource reintenta solo; si quedó cerrado, se vuelve a abrir.
    if (fuente.readyState === EventSource.CLOSED) setTimeout(conectar, 2000);
  };
}
conectar();

// Al volver a la app (iOS duerme las páginas en segundo plano), se reconecta al tiro.
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "visible" && fuente?.readyState !== EventSource.OPEN) conectar();
});

pintarBotones();
pintarCola([]);
