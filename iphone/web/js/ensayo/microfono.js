// microfono.js: reemplaza al de frontend/js/ensayo/ dentro de la app. El Afinador lo usa igual,
// pero aquí el sonido lo entrega Swift (app/Microfono.swift): una página fuera de https no recibe micrófono.
import { alAvisar, leerMuestras, pedir } from "../../puente.js";
import { centrar, detectarTono, muestrasNecesarias, volumen } from "./deteccion.js";

export const hayMicrofono = () => true;

export class Escucha {
  constructor(alLeer) {
    this.alLeer = alLeer; // ({ hz, claridad, nivel } | null) => void
    this.rango = { fmin: 30, fmax: 1500 };
    this.activo = false;
  }

  async abrir() {
    ({ tasa: this.tasa } = await pedir("abrirMicrofono"));
    this.ajustarVentana();
    this.activo = true;
    alAvisar("sonido", ({ muestras }) => this.leer(leerMuestras(muestras)));
  }

  // El largo de la ventana depende de la nota más grave a escuchar (el bajo pide más).
  ajustarVentana() {
    if (this.tasa) this.ventana = new Float32Array(muestrasNecesarias(this.rango.fmin, this.tasa));
  }

  ponerRango(rango) {
    this.rango = rango;
    this.ajustarVentana();
  }

  leer(nuevas) {
    if (!this.activo) return;
    nuevas = nuevas.slice(-this.ventana.length);
    this.ventana.copyWithin(0, nuevas.length);
    this.ventana.set(nuevas, this.ventana.length - nuevas.length);
    const datos = this.ventana.slice(); // centrar() cambia los números
    centrar(datos);
    const r = detectarTono(datos, this.tasa, this.rango);
    this.alLeer(r ? { ...r, nivel: volumen(datos) } : null);
  }

  cerrar() {
    if (!this.activo) return;
    this.activo = false;
    pedir("cerrarMicrofono");
  }
}
