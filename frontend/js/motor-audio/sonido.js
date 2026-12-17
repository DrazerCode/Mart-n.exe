// sonido.js: une los ajustes de Sonido (ecualizador y salida) con el reproductor.
//
//   import { sonido } from "./motor-audio/sonido.js";
//   sonido.estado            → ajustes del ecualizador (ver ecualizador.js)
//   sonido.curva             → lo que suena ahora: { bandas, origen, preset, genero }
//   sonido.cambiar(fn)       → fn(estado) devuelve el estado nuevo; se guarda y se aplica
//   sonido.salidas()         → lista de salidas de audio [{ id, nombre }]
//   sonido.ponerSalida(id)   → cambia la salida ("" = la de Windows)
//   sonido.usarParlante(p)   → manda el sonido a un parlante AirPlay (p = el de BuscarParlantes)
//   sonido.parlante          → el parlante AirPlay en uso (o null)
//
// Avisa con el evento "cambio" (para redibujar la página Sonido).
import { reproductor } from "./reproductor.js";
import { Motor } from "./motor.js";
import { leerEstado, curvaPara } from "./ecualizador.js";
import { llamar } from "../go.js";

const PREFIJO_AIRPLAY = "airplay:";

class Sonido extends EventTarget {
  constructor() {
    super();
    this.estado = leerEstado(localStorage.getItem("sonido.eq"));
    this.salida = localStorage.getItem("sonido.salida") || "";
    this.nombreSalida = localStorage.getItem("sonido.salida.nombre") || "";
    this.curva = null;
    this.parlante = null;
    this.#aplicar();
    if (this.salida.startsWith(PREFIJO_AIRPLAY)) {
      // Se recuerda el parlante elegido: al abrir la app se vuelve a conectar.
      let p = null;
      try { p = JSON.parse(localStorage.getItem("sonido.parlante")); } catch { /* nada */ }
      if (p) this.usarParlante(p).catch(() => this.#salidaPerdida());
      else this.#salidaPerdida();
    } else if (this.salida) reproductor.motor.ponerSalida(this.salida).catch(() => this.#salidaPerdida());
    // Con la EQ automática, cada canción puede traer otra curva (otro género).
    reproductor.addEventListener("cambio", () => this.#aplicar());
    // Si se desconecta la salida elegida (audífonos USB, Bluetooth), vuelve a la de Windows.
    navigator.mediaDevices?.addEventListener?.("devicechange", () => this.#revisarSalida());
  }

  get puedeElegirSalida() { return Motor.puedeElegirSalida; }

  cambiar(fn) {
    this.estado = fn(this.estado);
    localStorage.setItem("sonido.eq", JSON.stringify(this.estado));
    this.#aplicar(true);
  }

  #aplicar(forzar = false) {
    const curva = curvaPara(this.estado, reproductor.actual);
    const igual = this.curva && JSON.stringify(curva) === JSON.stringify(this.curva);
    this.curva = curva;
    if (!igual || forzar) reproductor.motor.ponerCurva({ bandas: curva.bandas, preamp: this.estado.preamp, activo: this.estado.activo });
    this.dispatchEvent(new CustomEvent("cambio")); // también si solo cambió la canción (línea de estado)
  }

  // Lista de salidas. El navegador solo da sus nombres si la app tiene permiso de
  // micrófono: se pide una vez (Wails lo concede sin preguntar, ver main.go) y el
  // micrófono se suelta al instante: no se graba nada.
  async salidas() {
    if (!navigator.mediaDevices?.enumerateDevices) return [];
    let lista = (await navigator.mediaDevices.enumerateDevices()).filter((d) => d.kind === "audiooutput");
    if (lista.length && lista.every((d) => !d.label)) {
      try {
        const s = await navigator.mediaDevices.getUserMedia({ audio: true });
        s.getTracks().forEach((t) => t.stop());
        lista = (await navigator.mediaDevices.enumerateDevices()).filter((d) => d.kind === "audiooutput");
      } catch { /* sin permiso: quedan sin nombre */ }
    }
    // «default» y «communications» son alias de Windows: se muestran como una sola opción.
    return [
      { id: "", nombre: "La de Windows" },
      ...lista.filter((d) => d.deviceId !== "default" && d.deviceId !== "communications")
        .map((d, i) => ({ id: d.deviceId, nombre: d.label || `Salida ${i + 1}` })),
    ];
  }

  async ponerSalida(id, nombre = "") {
    if (this.parlante) await this.#soltarParlante();
    await reproductor.motor.ponerSalida(id);
    this.salida = id;
    this.nombreSalida = id ? nombre : "";
    localStorage.setItem("sonido.salida", id);
    localStorage.setItem("sonido.salida.nombre", this.nombreSalida);
    this.dispatchEvent(new CustomEvent("cambio"));
  }

  // Parlante AirPlay: Go se conecta y desde ahí el motor le manda el sonido.
  async usarParlante(p) {
    const conectado = await llamar("musica.Servicio.UsarParlante", p, Math.round(reproductor.volumen * 100));
    this.parlante = conectado;
    let relojVolumen = null;
    await reproductor.motor.ponerRemoto({
      enviar: async (datos) => {
        const r = await fetch("/medios/salida", { method: "POST", body: datos });
        if (r.status === 410 && this.parlante === conectado) this.#salidaPerdida();
      },
      // El control de volumen de la app mueve el del parlante (sin inundarlo de pedidos).
      volumen: (nivel) => {
        clearTimeout(relojVolumen);
        relojVolumen = setTimeout(() => llamar("musica.Servicio.VolumenParlante", Math.round(nivel * 100)).catch(() => {}), 120);
      },
      vaciar: () => llamar("musica.Servicio.VaciarParlante").catch(() => {}),
    });
    this.salida = PREFIJO_AIRPLAY + conectado.nombre;
    this.nombreSalida = conectado.nombre;
    localStorage.setItem("sonido.salida", this.salida);
    localStorage.setItem("sonido.salida.nombre", this.nombreSalida);
    localStorage.setItem("sonido.parlante", JSON.stringify(conectado));
    this.dispatchEvent(new CustomEvent("cambio"));
  }

  async #soltarParlante() {
    this.parlante = null;
    await reproductor.motor.ponerRemoto(null);
    await llamar("musica.Servicio.SoltarParlante").catch(() => {});
  }

  async #revisarSalida() {
    if (!this.salida || this.salida.startsWith(PREFIJO_AIRPLAY)) return;
    const ids = (await navigator.mediaDevices.enumerateDevices()).map((d) => d.deviceId);
    if (!ids.includes(this.salida)) this.#salidaPerdida();
  }

  #salidaPerdida() {
    const nombre = this.nombreSalida;
    this.ponerSalida("").catch(() => {});
    this.dispatchEvent(new CustomEvent("salida-perdida", { detail: { nombre } }));
  }
}

export const sonido = new Sonido();
