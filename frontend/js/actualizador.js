// actualizador.js: el indicador de versión de la barra lateral (abajo, sobre la versión).
//
//   gris   «Comprobando…» / «Sin conexión» (clic: reintentar)
//   verde  «Actualizado»                   (clic: volver a comprobar; también al volver a la app)
//   ámbar  «Actualizar a Etapa 6»          (clic: descargar, instalar y reiniciar)
//   ámbar  «Descargando… 45 %»
//
// Todo el trabajo lo hace Go (internal/app/actualizador.go, con el módulo
// Actualizador). Al reiniciar, la app vuelve a la misma página.
import { llamar, escuchar } from "./go.js";
import { texto } from "./formato.js";

let estado = null;

const textos = {
  comprobando: () => ["gris", "Comprobando…"],
  aldia: () => ["verde", "Actualizado"],
  nueva: (e) => ["ambar", `Actualizar a ${e.nueva}`],
  descargando: (e) => ["ambar", `Descargando… ${e.progreso} %`],
  instalando: () => ["ambar", "Instalando…"],
  sinconexion: () => ["gris", "Sin conexión"],
  error: () => ["gris", "No se pudo actualizar"],
};

export function pintarIndicador() {
  const boton = document.getElementById("indicador-actualizacion");
  if (!boton || !estado?.estado) return;
  const [color, etiqueta] = (textos[estado.estado] || textos.comprobando)(estado);
  boton.hidden = false;
  boton.className = `indicador ${color}`;
  boton.disabled = ["comprobando", "descargando", "instalando"].includes(estado.estado);
  boton.title = estado.estado === "error" ? estado.mensaje : "";
  boton.innerHTML = `<span class="punto"></span><span>${texto(etiqueta)}</span>`;
  boton.onclick = () => {
    if (estado.estado === "nueva") llamar("app.Servicio.Actualizar", location.hash).catch(() => {});
    else revisar();
  };
  vigilar();
}

const poner = (e) => { if (e) { estado = e; pintarIndicador(); } };
const revisar = () => llamar("app.Servicio.ComprobarActualizacion").then(poner).catch(() => {});

// Respaldo de los avisos: mientras dice «Comprobando…», «Descargando…» o «Instalando…»,
// se pregunta el estado a Go cada 2 segundos. En Windows, un aviso enviado mientras la
// ventana aún cargaba se perdía y el indicador quedaba en «Comprobando…» para siempre.
let vigilando = null;
function vigilar() {
  const ocupado = ["comprobando", "descargando", "instalando"].includes(estado?.estado);
  if (ocupado && !vigilando) {
    vigilando = setInterval(() => llamar("app.Servicio.EstadoActual").then(poner).catch(() => {}), 2000);
  } else if (!ocupado && vigilando) {
    clearInterval(vigilando);
    vigilando = null;
  }
}

// Estado inicial y avisos de Go.
llamar("app.Servicio.EstadoActual").then(poner).catch(() => {});
try { escuchar("app:actualizacion", poner); } catch {}

// Si la app viene de actualizarse, vuelve a la página donde estaba.
llamar("app.Servicio.RutaInicial").then((r) => { if (r) location.hash = r; }).catch(() => {});

// Al volver a la app (desde otra ventana), revisar otra vez si pasaron 2 minutos o más.
let ultimaRevision = Date.now();
window.addEventListener("focus", () => {
  if (Date.now() - ultimaRevision < 2 * 60 * 1000) return;
  if (!["aldia", "sinconexion"].includes(estado?.estado)) return;
  ultimaRevision = Date.now();
  revisar();
});
