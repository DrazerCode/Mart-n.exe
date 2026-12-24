// tiempo.js: cuánto se ensaya (0.10.1). Lo guarda internal/biblioteca/ensayo.go.
//
// Cuenta mientras se ve una herramienta de Ensayo y la app está a la vista. Si pasan 10 minutos
// sin mouse ni teclado, se pausa y descuenta esos 10 minutos, que ya se habían guardado. No se
// pausa si algo de la herramienta sigue andando (`mientras`): el metrónomo, la letra que avanza
// o la canción abierta que suena.
//
// Gasta lo mínimo: fuera de Ensayo, minimizada o en pausa no hay ningún reloj. En Ensayo hay uno
// solo, cada 30 segundos, y el mouse y el teclado solo anotan la hora.
export const CADA = 30_000;
export const PAUSA = 10 * 60_000;
const SALTO = 95_000; // más que esto entre dos vueltas = el equipo estuvo dormido: no se cuenta

const dos = (n) => String(n).padStart(2, "0");
export const diaDe = (ms) => { const d = new Date(ms); return `${d.getFullYear()}-${dos(d.getMonth() + 1)}-${dos(d.getDate())}`; };
const medianoche = (ms) => { const d = new Date(ms); return new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1).getTime(); };

// La cuenta, sin pantalla ni relojes: recibe la hora desde afuera, y por eso se puede probar.
export class Cuenta {
  #sumas = new Map(); // «dia|herramienta|hoja» → ms sin guardar
  #cola = [];         // lo contado desde la última actividad: lo que se descuenta al pausar
  #desde = 0;         // hasta dónde se contó

  herramienta = null;
  hoja = 0;
  ultima = 0;         // última actividad
  pausada = false;

  get contando() { return this.herramienta !== null && !this.pausada; }

  empezar(herramienta, ahora) {
    this.herramienta = herramienta;
    this.hoja = 0;
    this.retomar(ahora);
  }
  retomar(ahora) {
    this.pausada = false;
    this.#cola = [];
    this.#desde = this.ultima = ahora;
  }
  // Suma lo que va desde la vuelta anterior. sigue = algo de la herramienta está andando.
  avanzar(ahora, sigue = false) {
    if (!this.contando) return;
    const desde = this.#desde;
    this.#desde = ahora;
    if (ahora < desde || ahora - desde > SALTO) return void this.retomar(ahora);
    if (sigue) this.ultima = ahora;
    if (ahora > desde) this.#cola.push({ desde, hasta: ahora, herramienta: this.herramienta, hoja: this.hoja });
    this.#sumar(desde, ahora, this.herramienta, this.hoja, 1);
    this.#cola = this.#cola.filter((x) => x.hasta > this.ultima);
    if (ahora - this.ultima < PAUSA) return;
    for (const x of this.#cola) this.#sumar(Math.max(x.desde, this.ultima), x.hasta, x.herramienta, x.hoja, -1);
    this.#cola = [];
    this.pausada = true;
  }
  #sumar(desde, hasta, herramienta, hoja, signo) {
    while (desde < hasta) { // un ensayo que cruza la medianoche se reparte entre los dos días
      const fin = Math.min(hasta, medianoche(desde));
      const clave = `${diaDe(desde)}|${herramienta}|${hoja}`;
      this.#sumas.set(clave, (this.#sumas.get(clave) || 0) + signo * (fin - desde));
      desde = fin;
    }
  }
  // Los segundos enteros que faltan por guardar; lo que sobra queda para la próxima.
  sacar() {
    const tramos = [];
    for (const [clave, ms] of this.#sumas) {
      const segundos = Math.trunc(ms / 1000);
      if (!segundos) continue;
      this.#sumas.set(clave, ms - segundos * 1000);
      const [dia, herramienta, hoja] = clave.split("|");
      tramos.push({ dia, herramienta, hoja: Number(hoja), segundos });
    }
    for (const [clave, ms] of this.#sumas) if (!ms) this.#sumas.delete(clave);
    return tramos;
  }
  devolver(tramos) { // no se pudieron guardar: van en la próxima
    for (const t of tramos) {
      const clave = `${t.dia}|${t.herramienta}|${t.hoja}`;
      this.#sumas.set(clave, (this.#sumas.get(clave) || 0) + t.segundos * 1000);
    }
  }
}

const ACTIVIDAD = ["pointermove", "pointerdown", "wheel", "keydown"];
const OPCIONES = { capture: true, passive: true };

// Une la cuenta con la app. guardar(tramos) devuelve una promesa.
export class TiempoEnsayo {
  #cuenta = new Cuenta();
  #guardar;
  #reloj = 0;
  #herramienta = null;
  #mientras = null;
  guardado = Promise.resolve(); // el inicio espera esto para mostrar la cifra al día

  constructor(guardar) { this.#guardar = guardar; }

  // Al mostrar una herramienta (null = ninguna que cuente).
  poner(herramienta) {
    if (this.#herramienta) this.#detener();
    if (this.#herramienta && !herramienta) {
      document.removeEventListener("visibilitychange", this.#alVerse);
    } else if (!this.#herramienta && herramienta) {
      document.addEventListener("visibilitychange", this.#alVerse);
    }
    this.#herramienta = herramienta;
    this.#mientras = null;
    this.#hoja = 0;
    this.#cuenta.herramienta = null;
    if (herramienta && !document.hidden) this.#partir();
  }
  // Qué evita la pausa en la herramienta que se ve: una función que devuelve true o false.
  set mientras(f) { this.#mientras = f; }
  // La canción abierta en el Cancionero (0 = ninguna).
  set hoja(id) {
    if (id === this.#hoja) return;
    this.#vuelta(); // lo de antes es de la canción anterior
    this.#hoja = this.#cuenta.hoja = id;
  }
  #hoja = 0;

  #partir(hoja = 0) {
    this.#cuenta.empezar(this.#herramienta, Date.now());
    this.#hoja = this.#cuenta.hoja = hoja;
    ACTIVIDAD.forEach((e) => window.addEventListener(e, this.#alMoverse, OPCIONES));
    this.#encender();
  }
  #encender() {
    clearInterval(this.#reloj);
    this.#reloj = setInterval(() => { this.#vuelta(); this.#enviar(); }, CADA);
  }
  #detener() {
    this.#vuelta();
    this.#enviar();
    clearInterval(this.#reloj);
    ACTIVIDAD.forEach((e) => window.removeEventListener(e, this.#alMoverse, OPCIONES));
  }
  #vuelta() {
    this.#cuenta.avanzar(Date.now(), Boolean(this.#mientras?.()));
    if (this.#cuenta.pausada) clearInterval(this.#reloj);
  }
  #enviar() {
    const tramos = this.#cuenta.sacar();
    if (!tramos.length) return;
    this.guardado = Promise.resolve(this.#guardar(tramos)).catch(() => this.#cuenta.devolver(tramos));
  }
  // Se llama con cada movimiento del mouse: solo anota la hora.
  #alMoverse = () => {
    const ahora = Date.now();
    if (this.#cuenta.pausada) {
      this.#cuenta.retomar(ahora);
      this.#encender();
    }
    this.#cuenta.ultima = ahora;
  };
  #alVerse = () => {
    if (document.hidden) {
      this.#detener();
      this.#cuenta.herramienta = null;
    } else this.#partir(this.#hoja);
  };
}
