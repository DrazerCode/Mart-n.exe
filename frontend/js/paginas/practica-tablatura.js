// practica-tablatura.js: escuchar y practicar una tablatura: velocidad, repetir un tramo, metrónomo
// y cuenta de entrada. Lo comparten el editor (tablaturas.js) y el Cancionero (visor-tablatura.js).
// Se crea una Practica por cada tablatura que se abre: la velocidad y el tramo parten de cero.
import { iconos } from "../iconos.js";
import { avisar } from "../aviso.js";
import { aLaVista } from "../ensayo/tablatura-hoja.js";
import { COMPASES } from "../ensayo/metronomo.js";
import { leerAjustes as ajustesMetronomo, nivelesDe } from "../ensayo/metronomo-ajustes.js";
import { entradaDe, eventoEn, guionDe, mismoLugar } from "../ensayo/tablatura.js";
import { medidasDe } from "../ensayo/tablatura-estructura.js";
import { Toque } from "../ensayo/tablatura-sonido.js";
import { salidaDeMusica } from "../ensayo/salida-musica.js";

const VELOCIDAD = { min: 25, max: 150, paso: 5 }; // por ciento del tempo

// Los controles. pre: con qué empiezan sus id («tb-» en el editor). Falta el botón de escuchar,
// que cada pantalla pone donde quiere, con el id «<pre>escuchar».
export const htmlPractica = (pre) => `
  <div class="cn-paso pr-velocidad" role="group" aria-label="Velocidad de la tablatura">
    <span class="apagado">Velocidad</span>
    <button class="boton-redondo" id="${pre}velocidad-menos" aria-label="Más lento">−</button>
    <button class="mono cn-valor" id="${pre}velocidad" title="Volver a 100 %"></button>
    <button class="boton-redondo" id="${pre}velocidad-mas" aria-label="Más rápido">+</button>
  </div>
  <button class="boton-herramienta" id="${pre}repetir" title="Repetir">${iconos.repetir}<span>Repetir</span></button>
  <button class="boton-herramienta pr-icono" id="${pre}metronomo" title="Metrónomo" aria-label="Metrónomo">${iconos.metronomo}<span>Metrónomo</span></button>
  <button class="boton-herramienta pr-icono" id="${pre}entrada" title="Cuenta de entrada" aria-label="Cuenta de entrada">${iconos.entrada}<span>Entrada</span></button>`;

export class Practica {
  #pre; #raiz; #t; #ed; #hoja; #zona; #ajustes; #recordar; #cejilla; #donde; #clicToca; #alPoner;
  #tramoEl = document.createElement("div");
  #toque = new Toque(salidaDeMusica());
  #velocidad = 100;
  #repetir = false;
  #tramo = null;      // { de, a }: compases, incluidos
  #ancla = 0;         // desde y hasta dónde se eligió: el tramo puede crecer hacia atrás
  #extremo = 0;
  #arrastra = null;   // el compás donde empezó a arrastrar el mouse
  #eligio = false;
  #guion = null;      // el que suena
  #cuenta = null;     // la entrada con que partió
  #cuadro = 0;
  #reloj = 0;
  #va = -1;           // el evento que suena
  #vivo = true;

  // raiz: donde están los controles; t, ed y hoja: la tablatura, su Editor y su HojaTablatura;
  // zona: el elemento que se desplaza y recibe el mouse; papel: el de la HojaTablatura.
  // ajustes { metronomo, entrada } y recordar() los guarda. cejilla(): semitonos que suben las notas.
  // donde(texto): «Compás 2 de 9», «Entrada: 3», o null al detenerse.
  // clicToca: un clic toca desde ahí aunque esté detenida. alPoner(): se movió el cursor con el mouse.
  constructor({ pre, raiz, t, ed, hoja, zona, papel, ajustes, recordar, cejilla = () => 0, donde = () => {}, clicToca = false, alPoner = () => {} }) {
    [this.#pre, this.#raiz, this.#t, this.#ed, this.#hoja, this.#zona] = [pre, raiz, t, ed, hoja, zona];
    [this.#ajustes, this.#recordar, this.#cejilla, this.#donde, this.#clicToca, this.#alPoner] = [ajustes, recordar, cejilla, donde, clicToca, alPoner];
    this.#tramoEl.className = "tb-tramo";
    papel.append(this.#tramoEl);
    this.#toque.alTerminar = () => this.#dejarDeSeguir();
    // Con el mouse, el foco vuelve a la hoja para seguir ahí; con el teclado se queda en el botón.
    const boton = (id, hacer) => { this.#el(id).onclick = (e) => { hacer(); if (e.detail) zona.focus({ preventScroll: true }); }; };
    boton("escuchar", () => this.escuchar());
    boton("repetir", () => this.alternar("repetir"));
    boton("metronomo", () => this.alternar("metronomo"));
    boton("entrada", () => this.alternar("entrada"));
    boton("velocidad", () => this.#ponerVelocidad(100));
    boton("velocidad-menos", () => this.#ponerVelocidad(this.#velocidad - VELOCIDAD.paso));
    boton("velocidad-mas", () => this.#ponerVelocidad(this.#velocidad + VELOCIDAD.paso));
    this.#conMouse();
    this.#pintarBoton();
    this.#pintar();
  }
  #el(id) { return this.#raiz.querySelector(`#${this.#pre}${id}`); }

  get activo() { return this.#toque.activo; }
  get tramo() { return this.#tramo; }
  get hayTramo() { return this.#tramo !== null; }

  // ---------- Escuchar ----------
  escuchar() { if (this.activo) this.parar(); else this.tocar({ conEntrada: this.#ajustes.entrada }); }
  parar() {
    this.#toque.detener();
    this.#dejarDeSeguir();
  }
  #dejarDeSeguir() {
    cancelAnimationFrame(this.#cuadro);
    this.#va = -1;
    if (!this.#vivo) return;
    this.#hoja.marcar();
    this.#pintarBoton();
    this.#donde(null);
  }
  // La cuenta de entrada va con el compás y el tempo de donde se parte.
  #entrada(m) {
    const { compas, bpm } = medidasDe(this.#ed.compases, { compas: this.#ed.compas, bpm: this.#t.bpm })[m];
    return entradaDe({ compas, bpm: (bpm * this.#velocidad) / 100 });
  }
  // Los acentos, el sonido y el volumen de los golpes son los del Metrónomo.
  #armarGuion() {
    const { compases, cuerdas, compas } = this.#ed;
    const sube = this.#cejilla();
    const conocidos = [compas, ...compases.map((c) => c.compas).filter(Boolean)].every((x) => COMPASES.some((c) => c.id === x));
    return guionDe({ compases, cuerdas: cuerdas.map((c) => c + sube), compas, bpm: this.#t.bpm }, {
      tramo: this.#tramo, repetir: this.#repetir, velocidad: this.#velocidad / 100,
      // Un compás que el Metrónomo no tiene (1/4, 13/16…) va con los acentos de fábrica.
      ...(conocidos ? { nivelesDe: (cual) => nivelesDe({ ...ajustesMetronomo(), compas: cual }) } : {}),
    });
  }
  // Parte al principio del tramo o, sin tramo, donde está el cursor; si después no hay nada
  // escrito, desde el principio.
  tocar({ conEntrada = false } = {}) {
    const nuevo = this.#armarGuion();
    if (!nuevo.eventos.length) { this.parar(); return avisar(this.#tramo ? "Ese tramo está vacío" : "Todavía no hay nada escrito"); }
    const { m, b } = this.#ed.cursor;
    const parte = (!this.#tramo && nuevo.eventos.find((e) => e.m > m || (e.m === m && e.b >= b))) || nuevo.eventos[0];
    this.#cuenta = this.#entrada(parte.m);
    this.#sonar(nuevo, () => (parte === nuevo.eventos[0] ? 0 : parte.s), conEntrada);
  }
  // Cambió la velocidad, el tramo, la cejilla o el metrónomo: sigue por donde va.
  retocar() {
    if (!this.activo) return;
    const antes = this.#guion;
    const segundo = this.#toque.lugar?.segundo;
    if (segundo == null) return this.tocar({ conEntrada: this.#ajustes.entrada }); // estaba contando
    const nuevo = this.#armarGuion();
    if (!nuevo.eventos.length) return this.parar();
    this.#sonar(nuevo, () => mismoLugar(antes, nuevo, this.#toque.lugar?.segundo ?? segundo), false);
  }
  #sonar(nuevo, desde, conEntrada) {
    const { sonido, volumen } = ajustesMetronomo();
    this.#toque.tocar(nuevo, {
      desde, repetir: this.#repetir, la: Number(localStorage.getItem("afinador.la")) || 440,
      metronomo: this.#ajustes.metronomo ? { sonido, volumen } : null,
      entrada: conEntrada ? this.#cuenta : null,
      conEntrada: { sonido, volumen },
      alSonar: () => { this.#guion = nuevo; this.#va = -1; },
    }).catch((e) => { this.#dejarDeSeguir(); avisar(`No se pudo tocar: ${e.message}`); });
    this.#guion ||= nuevo;
    this.#pintarBoton();
    cancelAnimationFrame(this.#cuadro);
    this.#seguir();
  }
  // La línea sale del reloj del propio audio: no se puede separar de lo que suena.
  #seguir() {
    if (!this.activo) return;
    this.#toque.seguirVolumen();
    const lugar = this.#toque.lugar;
    if (lugar && lugar.segundo === null) {
      this.#donde(`Entrada: ${Math.floor(lugar.entrada / this.#cuenta.pulso) + 1}`);
    }
    const i = lugar && lugar.segundo !== null ? eventoEn(this.#guion.eventos, lugar.segundo + 0.01) : -1;
    if (i !== this.#va && i >= 0) {
      this.#va = i;
      const { m, b } = this.#guion.eventos[i];
      this.#hoja.marcar(m, b);
      this.#donde(`Compás ${m + 1} de ${this.#ed.compases.length}`);
    }
    this.#cuadro = requestAnimationFrame(() => this.#seguir());
  }
  #pintarBoton() {
    const b = this.#el("escuchar");
    b.innerHTML = this.activo ? iconos.pausa : iconos.reproducir;
    b.title = this.activo ? "Detener" : "Escuchar";
    b.setAttribute("aria-label", b.title);
  }

  // ---------- Controles ----------
  #ponerVelocidad(v) {
    this.#velocidad = Math.min(VELOCIDAD.max, Math.max(VELOCIDAD.min, v));
    this.#pintar();
    // Al apretar − varias veces seguidas se arma un solo audio.
    clearTimeout(this.#reloj);
    this.#reloj = setTimeout(() => this.retocar(), 150);
  }
  // que: "repetir", "metronomo" o "entrada"
  alternar(que) {
    if (que === "repetir") this.#repetir = !this.#repetir;
    else { this.#ajustes[que] = !this.#ajustes[que]; this.#recordar(); }
    this.#pintar();
    if (que !== "entrada") this.retocar(); // la entrada vale para la próxima vez
  }
  #pintar() {
    this.#el("velocidad").textContent = `${this.#velocidad} %`;
    const encender = (id, si) => { const b = this.#el(id); b.setAttribute("aria-pressed", String(si)); b.classList.toggle("encendido", si); };
    encender("repetir", this.#repetir);
    encender("metronomo", Boolean(this.#ajustes.metronomo));
    encender("entrada", Boolean(this.#ajustes.entrada));
    const t = this.#tramo;
    this.#el("repetir").querySelector("span").textContent = !t ? "Repetir" : t.de === t.a ? `Compás ${t.de + 1}` : `Compases ${t.de + 1} a ${t.a + 1}`;
  }

  // ---------- El tramo ----------
  // Elegir un tramo lo deja repitiendo; quitarlo, no.
  #ponerTramo(nuevo) {
    const antes = this.#tramo;
    if (nuevo?.de === antes?.de && nuevo?.a === antes?.a) return;
    if (!nuevo !== !antes) this.#repetir = Boolean(nuevo);
    this.#tramo = nuevo;
    this.#pintar();
    this.#pintarTramo();
    if (this.#arrastra === null) this.retocar(); // al arrastrar, cuando suelte
  }
  quitarTramo() { this.#ponerTramo(null); }
  #tramoHasta(desde, hasta) {
    this.#ancla = desde;
    this.#extremo = hasta;
    this.#ponerTramo({ de: Math.min(desde, hasta), a: Math.max(desde, hasta) });
  }
  // Mayús + flecha: el primero es el compás del cursor, y desde ahí crece o se achica.
  extenderTramo(paso) {
    if (!this.#tramo) this.#tramoHasta(this.#ed.cursor.m, this.#ed.cursor.m);
    else this.#tramoHasta(this.#ancla, Math.max(0, Math.min(this.#ed.compases.length - 1, this.#extremo + paso)));
    if (!this.activo) aLaVista(this.#tramoEl.children[this.#extremo < this.#ancla ? 0 : this.#tramoEl.children.length - 1], 10);
  }
  elegirTodo() { this.#tramoHasta(0, this.#ed.compases.length - 1); }
  // Una banda por cada fila que toca.
  #pintarTramo() {
    const { alto, filas } = this.#hoja;
    const t = this.#tramo;
    this.#tramoEl.innerHTML = !t ? "" : filas.map((fila, f) => {
      const dentro = fila.filter((c) => c.m >= t.de && c.m <= t.a);
      if (!dentro.length) return "";
      const x = dentro[0].x, fin = dentro.at(-1).x + dentro.at(-1).ancho;
      return `<div style="left:${x}px;top:${f * alto}px;width:${fin - x}px;height:${alto - 6}px"></div>`;
    }).join("");
  }
  // Se llama cada vez que se dibuja la hoja: pudo cambiar de ancho o perder compases.
  alDibujar() {
    if (!this.#tramo) return;
    const n = this.#ed.compases.length - 1;
    this.#tramo = { de: Math.min(this.#tramo.de, n), a: Math.min(this.#tramo.a, n) };
    [this.#ancla, this.#extremo] = [Math.min(this.#ancla, n), Math.min(this.#extremo, n)];
    this.#pintar();
    this.#pintarTramo();
  }

  // Un clic pone el cursor; arrastrar, o Mayús + clic, elige los compases que se repiten.
  #conMouse() {
    const zona = this.#zona;
    zona.onpointerdown = (e) => {
      const p = e.button ? null : this.#hoja.puntoDe(e);
      if (!p) return;
      if (e.shiftKey) {
        e.preventDefault();
        zona.focus({ preventScroll: true });
        return this.#tramoHasta(this.#tramo ? this.#ancla : this.#ed.cursor.m, p.m);
      }
      this.#ed.ir(p.m, p.b, p.c);
      this.#alPoner();
      this.#arrastra = p.m;
      this.#eligio = false;
      zona.setPointerCapture(e.pointerId);
    };
    zona.onpointermove = (e) => {
      if (this.#arrastra === null) return;
      const p = this.#hoja.puntoDe(e);
      if (!p || (!this.#eligio && p.m === this.#arrastra)) return;
      this.#eligio = true;
      this.#tramoHasta(this.#arrastra, p.m);
    };
    zona.onpointerup = () => {
      const m = this.#arrastra;
      if (m === null) return;
      this.#arrastra = null;
      if (this.#eligio) return this.retocar();
      if (this.#tramo && (m < this.#tramo.de || m > this.#tramo.a)) this.quitarTramo();
      if (this.activo ? !this.#tramo : this.#clicToca) this.tocar(); // desde donde se hizo clic
    };
    zona.onpointercancel = () => { this.#arrastra = null; };
  }

  soltar() {
    this.#vivo = false;
    clearTimeout(this.#reloj);
    cancelAnimationFrame(this.#cuadro);
    this.#toque.detener();
  }
}
