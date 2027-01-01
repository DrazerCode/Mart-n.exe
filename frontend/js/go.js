// go.js: puente para llamar funciones de Go desde JavaScript.
//
// Wails expone cada método público de un servicio con su nombre completo:
//   "<paquete de Go>.<Tipo>.<Método>"
// Ejemplo: llamar("app.Servicio.InfoVersion") ejecuta InfoVersion() en
// internal/app/servicio.go y devuelve una Promise con su resultado.
import { Call, Clipboard, Events, Window } from "/wails/runtime.js";

const MODULO = "github.com/DrazerCode/Mart-n.exe/internal/";

export function llamar(metodo, ...argumentos) {
  const promesa = Call.ByName(MODULO + metodo, ...argumentos);
  // Si Go devuelve un error, queda anotado en el registro (salvo el del propio registro).
  if (!metodo.startsWith("app.Servicio.AnotarError")) {
    promesa.catch((e) => anotarError(`llamada ${metodo}`, e?.message || e));
  }
  return promesa;
}

// anotarError guarda un fallo en errores.log (ver internal/app/registro.go).
// Si el mismo mensaje se repite seguido, se anota una sola vez.
let ultimo = "";
export function anotarError(origen, mensaje) {
  const linea = `${origen}: ${mensaje}`;
  if (linea === ultimo) return;
  ultimo = linea;
  Call.ByName(MODULO + "app.Servicio.AnotarError", "interfaz", linea).catch(() => {});
}

// Errores de JavaScript que nadie atrapó.
window.addEventListener("error", (e) => anotarError("js", `${e.message} (${(e.filename || "").split("/").pop()}:${e.lineno})${e.error?.stack ? " " + e.error.stack : ""}`));
window.addEventListener("unhandledrejection", (e) => anotarError("js", e.reason?.stack || e.reason?.message || String(e.reason)));

// Pantalla completa de verdad, la misma de F11. Si Martin ya estaba en pantalla completa, al
// salir se queda como estaba.
let yaEstaba = false;
export async function pantallaCompleta(si) {
  try {
    if (si) { yaEstaba = await Window.IsFullscreen(); if (!yaEstaba) await Window.Fullscreen(); }
    else if (!yaEstaba) await Window.UnFullscreen();
  } catch (e) { anotarError("pantalla completa", e?.message || e); }
}

// copiar(texto) lo deja en el portapapeles de Windows.
export const copiar = (texto) => Clipboard.SetText(texto);

// escuchar("musica:cambio", (datos) => ...) recibe los avisos que manda Go con Event.Emit.
// Devuelve una función para dejar de escuchar.
export function escuchar(evento, funcion) {
  return Events.On(evento, (e) => funcion(e.data));
}
