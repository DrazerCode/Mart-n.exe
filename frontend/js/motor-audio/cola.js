// cola.js: la cola de reproducción (qué suena, qué viene, aleatorio y repetir).
//
// No sabe nada de audio ni de pantallas: solo ordena canciones. Por eso se
// puede probar sola con `node --test` (ver cola.test.js).
//
// Guarda dos listas con las mismas entradas:
//   normal: el orden en que se pidieron las canciones (el del disco, por ejemplo).
//   orden:  el orden en que van a sonar (igual a normal, o mezclado si hay aleatorio).
// `pos` dice cuál de `orden` está sonando. Cada entrada envuelve una canción
// ({ cancion }) para que la misma canción pueda estar dos veces en la cola.

export const REPETIR = ["no", "todas", "una"]; // el botón pasa de uno a otro en este orden

export class Cola {
  constructor({ azar = Math.random } = {}) {
    this.azar = azar; // se puede cambiar en las pruebas para que el "azar" sea predecible
    this.normal = [];
    this.orden = [];
    this.pos = -1;
    this.aleatorio = false;
    this.repetir = "no";
  }

  get vacia() { return this.orden.length === 0; }

  // La canción que suena ahora (o null).
  actual() { return this.orden[this.pos]?.cancion ?? null; }

  // Las canciones en el orden en que van a sonar, para mostrar la cola.
  lista() { return this.orden.map((e) => e.cancion); }

  // Cambia la cola completa (por ejemplo, "reproducir este disco desde la pista 3").
  reemplazar(canciones, inicio = 0) {
    this.normal = canciones.map((cancion) => ({ cancion }));
    const primera = this.normal[inicio];
    this.orden = this.normal.slice();
    this.pos = primera ? inicio : -1;
    if (this.aleatorio && primera) this.#mezclar(primera);
    return this.actual();
  }

  // Avanza. `automatico` = la canción terminó sola (ahí "repetir una" la repite;
  // si Martin aprieta "siguiente", sí pasa a la otra).
  // Devuelve la nueva canción, o null si la cola se acabó.
  siguiente({ automatico = false } = {}) {
    const p = this.#posSiguiente(automatico);
    if (p === null) return null;
    if (p === 0 && this.pos === this.orden.length - 1 && this.aleatorio && this.orden.length > 2) {
      // Vuelta completa con aleatorio: se mezcla de nuevo para no repetir el mismo orden,
      // cuidando que la que acaba de sonar no quede primera.
      const ultima = this.orden[this.pos];
      this.#mezclar(null);
      if (this.orden[0] === ultima) [this.orden[0], this.orden[this.orden.length - 1]] = [this.orden[this.orden.length - 1], this.orden[0]];
    }
    this.pos = p;
    return this.actual();
  }

  // Lo que sonaría después si la canción actual termina sola (sirve para precargarla).
  verSiguiente() {
    const p = this.#posSiguiente(true);
    return p === null ? null : this.orden[p].cancion;
  }

  anterior() {
    if (this.vacia) return null;
    if (this.pos > 0) this.pos--;
    else if (this.repetir === "todas") this.pos = this.orden.length - 1;
    return this.actual();
  }

  // Salta a una posición de la cola (clic en la lista de "a continuación").
  irA(posicion) {
    if (posicion < 0 || posicion >= this.orden.length) return null;
    this.pos = posicion;
    return this.actual();
  }

  agregarAlFinal(canciones) {
    const nuevas = canciones.map((cancion) => ({ cancion }));
    this.normal.push(...nuevas);
    this.orden.push(...nuevas);
    if (this.pos === -1 && nuevas.length) this.pos = 0;
    return nuevas.length;
  }

  // Pone las canciones justo después de la que suena.
  reproducirAContinuacion(canciones) {
    if (this.vacia) return this.agregarAlFinal(canciones);
    const nuevas = canciones.map((cancion) => ({ cancion }));
    const actual = this.orden[this.pos];
    this.normal.splice(this.normal.indexOf(actual) + 1, 0, ...nuevas);
    this.orden.splice(this.pos + 1, 0, ...nuevas);
    return nuevas.length;
  }

  // Quita una canción de la cola (no la que está sonando).
  quitar(posicion) {
    if (posicion === this.pos || posicion < 0 || posicion >= this.orden.length) return false;
    const [entrada] = this.orden.splice(posicion, 1);
    this.normal.splice(this.normal.indexOf(entrada), 1);
    if (posicion < this.pos) this.pos--;
    return true;
  }

  // Saca de la cola una canción que ya no existe, todas las veces que esté, aunque sea la
  // que suena (ahí pasa a la que venía después). Devuelve { quitada, sonaba, acabo };
  // acabo = era la última y no hay repetir: queda puesta la anterior.
  quitarCancion(id) {
    const queda = (e) => e.cancion.id !== id;
    if (this.orden.every(queda)) return { quitada: false, sonaba: false, acabo: false };
    const sonaba = !queda(this.orden[this.pos]);
    const antes = this.orden.slice(0, this.pos).filter(queda).length;
    this.orden = this.orden.filter(queda);
    this.normal = this.normal.filter(queda);
    const alFinal = antes >= this.orden.length;
    const vuelta = alFinal && this.repetir === "todas";
    this.pos = alFinal && !(vuelta && !this.vacia) ? this.orden.length - 1 : vuelta ? 0 : antes;
    return { quitada: true, sonaba, acabo: sonaba && alFinal && !vuelta };
  }

  // Aleatorio: la canción que suena queda primera y el resto se mezcla.
  // Al apagarlo se vuelve al orden normal, sin cortar la canción actual.
  ponerAleatorio(encendido) {
    this.aleatorio = Boolean(encendido);
    if (this.vacia) return;
    const actual = this.orden[this.pos];
    if (this.aleatorio) this.#mezclar(actual);
    else {
      this.orden = this.normal.slice();
      this.pos = this.orden.indexOf(actual);
    }
  }

  ponerRepetir(modo) {
    if (!REPETIR.includes(modo)) throw new Error(`repetir desconocido: ${modo}`);
    this.repetir = modo;
  }

  // Pasa al siguiente modo de repetir: no → todas → una → no.
  cambiarRepetir() {
    this.repetir = REPETIR[(REPETIR.indexOf(this.repetir) + 1) % REPETIR.length];
    return this.repetir;
  }

  #posSiguiente(automatico) {
    if (this.vacia) return null;
    if (automatico && this.repetir === "una") return this.pos;
    if (this.pos < this.orden.length - 1) return this.pos + 1;
    return this.repetir === "no" ? null : 0; // con "una" + botón siguiente, también da la vuelta
  }

  // Mezcla de Fisher-Yates (cada orden posible tiene la misma probabilidad).
  // `primera` (si viene) queda en el lugar 0.
  #mezclar(primera) {
    const resto = this.normal.filter((e) => e !== primera);
    for (let i = resto.length - 1; i > 0; i--) {
      const j = Math.floor(this.azar() * (i + 1));
      [resto[i], resto[j]] = [resto[j], resto[i]];
    }
    this.orden = primera ? [primera, ...resto] : resto;
    this.pos = 0;
  }
}
