// dibujo.js: pone a la mascota en pantalla. La usan la barra lateral y su rincón.
//
//   htmlDibujo(aspecto, animacion)  → el HTML, quieto en un cuadro
//   new Dibujo(elemento)            → lo anima: .vestir(aspecto), .poner(animacion), .parar()
//   animarTodo(raiz)                → anima los [data-animacion] que haya; devuelve cómo parar
//   cambiar(caja, dibujo, suceso)   → la escena de nacer, crecer o irse, una vez
//
// aspecto = { quien, forma, cantos, ropa: { sitio: accesorio } }. Son capas de la misma hoja: abajo
// la mascota y encima cada accesorio. El tamaño lo pone el CSS con --p (píxeles por punto).
//
// Un reloj por dibujo cambia el cuadro, y solo con la ventana a la vista. No es una animación de
// CSS porque esa trabaja en cada cuadro de la pantalla.
import { ANIMACIONES, CUADROS, filaDe } from "./animaciones.js";
import { hojasDe } from "./hojas.js";

const quieta = matchMedia("(prefers-reduced-motion: reduce)");
const capas = (aspecto) => hojasDe(aspecto).map((h) => `<i style="background-image:url(${h})"></i>`).join("");

export function htmlDibujo(aspecto, animacion = "quieto", clase = "") {
  const fila = filaDe(aspecto.forma, animacion, aspecto.cantos);
  return `<span aria-hidden="true" class="ms-dibujo ${clase}" data-animacion="${fila}" style="--fila:${ANIMACIONES[fila][0]}">${capas(aspecto)}</span>`;
}

export class Dibujo {
  #el; #aspecto = null; #hojas = ""; #animacion = "quieto"; #fila = ""; #cuadro = 0; #reloj = 0; #parado = false;
  #alCambiar = () => this.#andar();

  constructor(el) {
    this.#el = el;
    document.addEventListener("visibilitychange", this.#alCambiar);
    quieta.addEventListener("change", this.#alCambiar);
  }
  vestir(aspecto) {
    this.#aspecto = aspecto;
    const html = capas(aspecto);
    if (html !== this.#hojas) this.#el.innerHTML = this.#hojas = html;
    this.poner(this.#animacion);
  }
  poner(animacion) {
    this.#animacion = animacion;
    if (this.#aspecto) this.ponerFila(filaDe(this.#aspecto.forma, animacion, this.#aspecto.cantos));
  }
  ponerFila(fila) {
    if (fila === this.#fila && this.#reloj) return;
    if (fila !== this.#fila) this.#cuadro = 0;
    this.#fila = fila;
    this.#el.style.setProperty("--fila", ANIMACIONES[fila][0]);
    this.#el.style.setProperty("--cuadro", this.#cuadro);
    this.#andar();
  }
  pausar(si) { this.#parado = si; this.#andar(); }
  parar() {
    clearInterval(this.#reloj);
    document.removeEventListener("visibilitychange", this.#alCambiar);
    quieta.removeEventListener("change", this.#alCambiar);
  }
  #andar() {
    clearInterval(this.#reloj);
    this.#reloj = 0;
    if (!this.#fila || this.#parado || document.hidden || quieta.matches) return;
    this.#reloj = setInterval(() => {
      if (this.#fila === "nace" && this.#cuadro === CUADROS - 1) return; // nace una sola vez
      this.#el.style.setProperty("--cuadro", this.#cuadro = (this.#cuadro + 1) % CUADROS);
    }, ANIMACIONES[this.#fila][1] / CUADROS);
  }
}

export function animarTodo(raiz) {
  const dibujos = [...raiz.querySelectorAll("[data-animacion]")].map((el) => {
    const d = new Dibujo(el);
    d.ponerFila(el.dataset.animacion);
    return d;
  });
  return () => dibujos.forEach((d) => d.parar());
}

// ---------- Nacer, crecer e irse ----------

const espera = (ms) => new Promise((r) => setTimeout(r, ms));
const DURA = { nace: 2500, crece: 2600, adios: 3800 };

// caja es el lugar del dibujo (posición relativa); antes, el aspecto que tenía; despues, el nuevo.
export async function cambiar(caja, dibujo, { tipo, antes, despues }) {
  if (quieta.matches) return dibujo.vestir(despues);
  if (tipo === "nace") {
    dibujo.vestir({ ...despues, forma: "huevo", cantos: 0 });
    dibujo.ponerFila("nace");
    await espera(DURA.nace);
    return dibujo.vestir(despues);
  }
  const encima = document.createElement("span");
  encima.className = `ms-escena ms-${tipo}`;
  encima.innerHTML = tipo === "crece"
    ? htmlDibujo(antes, "quieto", "ms-antes") + htmlDibujo(despues, "quieto", "ms-despues")
    : htmlDibujo(despues, "quieto", "ms-llega") + htmlDibujo(antes, "vuela", antes.quien === "maqui" ? "ms-vuela" : "ms-corre");
  caja.classList.add("ms-cambiando"); // esconde el dibujo de siempre
  caja.append(encima);
  const parar = animarTodo(tipo === "crece" ? document.createElement("i") : encima);
  await espera(DURA[tipo]);
  parar();
  dibujo.vestir(despues);
  encima.remove();
  caja.classList.remove("ms-cambiando");
}
