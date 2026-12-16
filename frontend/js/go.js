// go.js: puente para llamar funciones de Go desde JavaScript.
//
// Wails expone cada método público de un servicio con su nombre completo:
//   "<paquete de Go>.<Tipo>.<Método>"
// Ejemplo: llamar("app.Servicio.InfoVersion") ejecuta InfoVersion() en
// internal/app/servicio.go y devuelve una Promise con su resultado.
import { Call, Events } from "/wails/runtime.js";

const MODULO = "github.com/DrazerCode/Mart-n.exe/internal/";

export function llamar(metodo, ...argumentos) {
  return Call.ByName(MODULO + metodo, ...argumentos);
}

// escuchar("musica:cambio", (datos) => ...) recibe los avisos que manda Go con Event.Emit.
// Devuelve una función para dejar de escuchar.
export function escuchar(evento, funcion) {
  return Events.On(evento, (e) => funcion(e.data));
}
