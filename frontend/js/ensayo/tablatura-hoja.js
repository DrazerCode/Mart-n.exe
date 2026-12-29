// tablatura-hoja.js: una tablatura puesta en la página, con la línea que marca lo que suena
// (0.10.14). La usan el editor (paginas/tablaturas.js), el Cancionero (paginas/visor-tablatura.js)
// y la vista previa al pegar. El dibujo sale de tablatura-dibujo.js.
import { CABEZA, ENTRE, altoFila, disponer, extrasDe, lugarDe, pulsoEn, svgFila, yCuerda } from "./tablatura-dibujo.js";

export class HojaTablatura {
  #papel;
  #zona = document.createElement("div");
  #suena = document.createElement("div");
  #dibujadas = []; // el SVG de cada fila, para no repetir las que no cambian
  #ed = null;
  #extras = {}; // los renglones de más que lleva cada fila (extrasDe)
  filas = [];
  ancho = 0;

  // papel: un elemento con la clase «tb-papel». Lo que ya tenga queda encima del dibujo.
  constructor(papel) {
    this.#papel = papel;
    this.#zona.className = "tb-filas";
    this.#suena.className = "tb-suena";
    this.#suena.hidden = true;
    papel.prepend(this.#zona, this.#suena);
  }

  get alto() { return altoFila(this.#ed.cuerdas.length, this.#extras); }
  get #baja() { return this.#extras.cabeza ? CABEZA : 0; }
  get cambioElAncho() { return this.#papel.clientWidth !== this.ancho; }

  dibujar(ed) {
    this.#ed = ed;
    this.#extras = extrasDe(ed);
    this.ancho = this.#papel.clientWidth;
    this.filas = disponer(ed, this.ancho);
    this.filas.forEach((fila, i) => {
      const svg = svgFila(ed, fila, this.ancho, this.#extras);
      if (svg === this.#dibujadas[i]) return;
      this.#dibujadas[i] = svg;
      if (!this.#zona.children[i]) this.#zona.append(document.createElement("div"));
      this.#zona.children[i].style.height = `${this.alto}px`;
      this.#zona.children[i].innerHTML = svg;
    });
    while (this.#zona.children.length > this.filas.length) this.#zona.lastChild.remove();
    this.#dibujadas.length = this.filas.length;
  }

  // Lleva un elemento a un pulso; y = la de yCuerda().
  poner(el, m, b, y) {
    const l = lugarDe(this.filas, m, b);
    if (l) el.style.transform = `translate(${l.x}px, ${l.fila * this.alto + this.#baja + y}px)`;
  }

  // La línea de lo que suena, sobre un pulso. Sin argumentos se esconde.
  marcar(m, b) {
    this.#suena.hidden = m === undefined;
    if (m === undefined) return;
    const n = this.#ed.cuerdas.length;
    this.#suena.style.height = `${(n - 1) * ENTRE + 16}px`;
    this.poner(this.#suena, m, b, yCuerda(n - 1, n) - 8);
    this.#suena.scrollIntoView({ block: "nearest" });
  }

  // Qué pulso y qué cuerda hay bajo el mouse: { m, b, c }, o null.
  puntoDe(e) {
    const papel = this.#papel.getBoundingClientRect();
    const y = e.clientY - papel.top;
    const f = Math.floor(y / this.alto);
    return y < 0 || !this.filas[f] ? null : pulsoEn(this.filas[f], e.clientX - papel.left, y - f * this.alto - this.#baja, this.#ed.cuerdas.length);
  }
}
