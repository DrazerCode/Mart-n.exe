// metronomo.js: el Metrónomo (v0.9, etapa 2). No depende de Go ni de la pantalla.
//
// Cómo suena sin atrasarse: los pulsos NO se lanzan uno por uno con un temporizador
// (setTimeout se atrasa varios milisegundos, y más con la app ocupada). Se arma un audio
// con los pulsos ya puestos en su muestra exacta y se deja correr: el tiempo lo lleva la
// tarjeta de sonido.
//
// Ese audio es un WAV en un elemento <audio>, el mismo camino que la nota del Afinador
// (ver cuerda.js: en el Windows de Martin, Web Audio no se oía ahí). Repetir un WAV corto
// con «loop» deja un hueco en cada vuelta, así que dura una hora. No ocupa esa memoria: es
// un Blob hecho de la misma vuelta de unos segundos repetida, y el navegador la guarda una vez.
import { cabeceraWav } from "./cuerda.js";

export const MIN_BPM = 30;
export const MAX_BPM = 300;
export const limitar = (bpm) => Math.min(MAX_BPM, Math.max(MIN_BPM, Math.round(bpm) || 100));

// Niveles de cada pulso.
export const SILENCIO = 0, NORMAL = 1, ACENTO = 2;
export const siguienteNivel = (n) => (n === ACENTO ? NORMAL : n === NORMAL ? SILENCIO : ACENTO);

// Acentos de fábrica de cada compás. El tempo cuenta los pulsos que se ven: en 6/8, corcheas.
export const COMPASES = [
  { id: "2/4", niveles: [2, 1] },
  { id: "3/4", niveles: [2, 1, 1] },
  { id: "4/4", niveles: [2, 1, 1, 1] },
  { id: "5/4", niveles: [2, 1, 1, 2, 1] },
  { id: "6/8", niveles: [2, 1, 1, 2, 1, 1] },
  { id: "7/8", niveles: [2, 1, 2, 1, 2, 1, 1] },
  { id: "6/4", niveles: [2, 1, 1, 2, 1, 1] },
  { id: "7/4", niveles: [2, 1, 1, 1, 2, 1, 1] },
  { id: "5/8", niveles: [2, 1, 1, 2, 1] },
  { id: "9/8", niveles: [2, 1, 1, 2, 1, 1, 2, 1, 1] },
  { id: "12/8", niveles: [2, 1, 1, 2, 1, 1, 2, 1, 1, 2, 1, 1] },
];

export const SONIDOS = [
  { id: "madera", nombre: "Madera" },
  { id: "clic", nombre: "Clic" },
  { id: "campana", nombre: "Campana" },
];

const TEMPOS = [[40, "Grave"], [60, "Largo"], [66, "Larghetto"], [76, "Adagio"], [108, "Andante"], [120, "Moderato"], [156, "Allegro"], [176, "Vivace"], [200, "Presto"]];
export const nombreTempo = (bpm) => TEMPOS.find(([hasta]) => bpm < hasta)?.[1] || "Prestissimo";

// Marcar el tempo a golpes: promedia los últimos 8 intervalos. Una pausa larga empieza de nuevo.
export class Tap {
  #golpes = [];
  // Recibe el momento del golpe en milisegundos; devuelve el tempo, o null si aún falta otro golpe.
  golpe(ms) {
    if (ms - this.#golpes.at(-1) > 60000 / MIN_BPM + 200) this.#golpes = [];
    this.#golpes = [...this.#golpes, ms].slice(-9);
    const n = this.#golpes.length - 1;
    return n ? limitar((60000 * n) / (ms - this.#golpes[0])) : null;
  }
}

// ---------- El sonido ----------

// Un golpe (0,12 s o menos). fuerza: ACENTO, NORMAL o "sub" (las subdivisiones, más suaves).
export function muestrasGolpe(sonido, fuerza, tasa) {
  const [volumen, alto] = { [ACENTO]: [0.95, 1.5], [NORMAL]: [0.6, 1], sub: [0.28, 0.8] }[fuerza];
  const [parciales, caida] = {
    madera: [[[880, 1], [2210, 0.35]], 0.018],
    clic: [[[2000, 1], [5300, 0.5]], 0.005],
    campana: [[[562, 0.8], [845, 1], [1690, 0.3]], 0.035],
  }[sonido];
  const n = Math.round(tasa * Math.min(0.12, caida * 7));
  const suma = parciales.reduce((s, [, v]) => s + v, 0);
  const datos = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const t = i / tasa;
    const onda = parciales.reduce((s, [hz, v]) => s + v * Math.sin(2 * Math.PI * hz * alto * t), 0) / suma;
    datos[i] = volumen * onda * Math.min(1, t / 0.0008) * Math.exp(-t / caida) * Math.min(1, (n - i) / (0.005 * tasa));
  }
  return datos;
}

export const segundosPulso = (bpm) => 60 / bpm;

// Una vuelta: los compases enteros que quepan en unos 8 segundos (al menos uno).
// Cada golpe va en su lugar calculado desde el principio, así el redondeo a muestras no se acumula.
export function muestrasVuelta({ bpm, niveles, sub, sonido }, tasa) {
  const compases = Math.max(1, Math.round((8 * bpm) / 60 / niveles.length));
  const pulsos = compases * niveles.length;
  const porPulso = segundosPulso(bpm) * tasa;
  const n = Math.round(pulsos * porPulso);
  const datos = new Float32Array(n);
  const golpes = { [ACENTO]: muestrasGolpe(sonido, ACENTO, tasa), [NORMAL]: muestrasGolpe(sonido, NORMAL, tasa), sub: muestrasGolpe(sonido, "sub", tasa) };
  for (let i = 0; i < pulsos * sub; i++) {
    const nivel = niveles[Math.floor(i / sub) % niveles.length];
    if (nivel === SILENCIO) continue; // un pulso en silencio calla también sus subdivisiones
    const inicio = Math.round((i * porPulso) / sub);
    // Si el último golpe no alcanza a apagarse, su cola sigue al comienzo de la vuelta.
    golpes[i % sub ? "sub" : nivel].forEach((v, k) => { datos[(inicio + k) % n] += v; });
  }
  return datos;
}

const TASA = 44100;
const DURACION = 3600; // segundos (salida.duracion la cambia)

function urlWav(ajustes, duracion = DURACION) {
  const vuelta = muestrasVuelta(ajustes, TASA);
  const enteros = Int16Array.from(vuelta, (v) => Math.max(-1, Math.min(1, v)) * 32767);
  const veces = Math.ceil((duracion * TASA) / enteros.length);
  const parte = new Blob([enteros]);
  return URL.createObjectURL(new Blob([cabeceraWav(enteros.length * veces, TASA), ...new Array(veces).fill(parte)], { type: "audio/wav" }));
}

// ---------- El que suena ----------

// salida: lo mismo que recibe cuerda.js (dispositivo, volumen, porMotor), más
//   alParar(): se llama al detener, cuando sonaba por el motor;
//   pedirElemento(), devolverElemento(audio): de dónde sacar los <audio>. En iOS solo suenan
//     los que se «desbloquearon» dentro de un toque, así que el Remoto presta los suyos;
//   duracion: segundos del WAV (el teléfono usa uno más corto, para no gastar memoria).
// ajustes: { bpm, niveles, sub, sonido, volumen (0 a 1) }
export class Metronomo {
  #salida;
  #ajustes = null;
  #voz = null;    // lo que suena: { ajustes, segundos(), callar(), ponerVolumen() }
  #turno = 0;     // si llega otro pedido mientras uno se prepara, el viejo se descarta
  #reloj = null;

  constructor(salida = {}) { this.#salida = salida; }

  activo = false;

  async iniciar(ajustes) {
    this.activo = true;
    this.#ajustes = ajustes;
    await this.#sonar();
  }

  detener() {
    this.activo = false;
    this.#turno++;
    clearTimeout(this.#reloj);
    const porMotor = this.#voz?.porMotor;
    this.#voz?.callar();
    this.#voz = null;
    if (porMotor) this.#salida.alParar?.();
  }

  // Cambia algo mientras suena, sin perder el pulso. Espera un poco: al arrastrar el
  // deslizador llegan muchos cambios seguidos.
  cambiar(ajustes) {
    this.#ajustes = ajustes;
    if (!this.activo) return;
    clearTimeout(this.#reloj);
    this.#reloj = setTimeout(() => this.#sonar().catch(() => this.detener()), 120);
  }

  // Volumen propio por el de la música. Se llama seguido, porque el de la música puede cambiar.
  ponerVolumen(propio) {
    this.#ajustes = { ...this.#ajustes, volumen: propio };
    this.#voz?.ponerVolumen(propio);
  }

  // En qué pulso del compás va, con decimales (2,5 = a mitad del tercero). null = en silencio.
  get posicion() {
    if (!this.#voz) return null;
    const { bpm, niveles } = this.#voz.ajustes;
    return (this.#voz.segundos() / segundosPulso(bpm)) % niveles.length;
  }

  async #sonar() {
    const turno = ++this.#turno;
    const motor = this.#salida.porMotor?.();
    const nueva = motor ? this.#conMotor(motor, this.#ajustes) : this.#conElemento(this.#ajustes);
    try {
      await nueva.lista;
      if (turno !== this.#turno) return nueva.callar();
      // Entra en el mismo punto del compás en que va lo que está sonando.
      const { bpm, niveles } = nueva.ajustes;
      const mismo = this.#voz?.ajustes.niveles.length === niveles.length;
      await nueva.empezar(() => (mismo ? (this.posicion || 0) * segundosPulso(bpm) : 0));
    } catch (e) {
      nueva.callar();
      if (turno !== this.#turno) return;
      throw e;
    }
    if (turno !== this.#turno) return nueva.callar();
    this.#voz?.callar();
    this.#voz = nueva;
  }

  #conElemento(ajustes) {
    const url = urlWav(ajustes, this.#salida.duracion);
    const audio = this.#salida.pedirElemento?.() || new Audio();
    let callado = false;
    audio.preload = "auto";
    audio.loop = true; // por si pasa la hora
    const ponerVolumen = (propio) => { audio.volume = Math.max(0, Math.min(1, propio * (this.#salida.volumen?.() ?? 1))); };
    ponerVolumen(ajustes.volumen);
    const espera = (evento) => new Promise((ok, mal) => {
      audio.addEventListener(evento, ok, { once: true });
      audio.addEventListener("error", () => mal(new Error(audio.error?.message || "audio ilegible")), { once: true });
    });
    const lista = espera("canplay");
    audio.src = url;
    const id = this.#salida.dispositivo?.() || "";
    return {
      ajustes,
      ponerVolumen,
      lista: Promise.all([lista, id && audio.setSinkId ? audio.setSinkId(id).catch(() => {}) : null]),
      async empezar(desde) {
        if (desde() > 0) {
          const listo = espera("seeked");
          audio.currentTime = desde();
          await listo;
        }
        await audio.play();
      },
      segundos: () => audio.currentTime,
      callar: () => {
        if (callado) return; // el elemento ya puede estar prestado a otra voz
        callado = true;
        audio.pause();
        audio.removeAttribute("src");
        audio.load();
        URL.revokeObjectURL(url);
        this.#salida.devolverElemento?.(audio);
      },
    };
  }

  // Con la música en un parlante de red solo se llega por el motor (Web Audio).
  #conMotor(tocar, ajustes) {
    let fuente = null, inicio = 0, callado = false;
    return {
      ajustes,
      porMotor: true,
      ponerVolumen: (propio) => { if (propio !== ajustes.volumen) this.cambiar({ ...this.#ajustes, volumen: propio }); },
      lista: Promise.resolve(),
      async empezar(desde) {
        fuente = await tocar((ctx) => {
          const datos = muestrasVuelta(ajustes, ctx.sampleRate).map((v) => v * ajustes.volumen);
          // Se gira la vuelta para que empiece en el punto pedido.
          const segundos = desde();
          const corte = Math.round(segundos * ctx.sampleRate) % datos.length;
          const b = ctx.createBuffer(1, datos.length, ctx.sampleRate);
          b.copyToChannel(datos.subarray(corte), 0);
          b.copyToChannel(datos.subarray(0, corte), 0, datos.length - corte);
          inicio = ctx.currentTime - segundos;
          return b;
        });
        fuente.loop = true;
        if (callado) fuente.stop();
      },
      segundos: () => fuente.context.currentTime - inicio,
      callar() { callado = true; fuente?.stop(); },
    };
  }
}
