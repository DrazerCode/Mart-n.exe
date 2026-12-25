// deteccion.js: encuentra la frecuencia fundamental de un trozo de audio (Afinador, v0.9).
// Sin pantalla ni audio: se prueba con tonos sintéticos (deteccion.test.js).
//
// Método McLeod (MPM, «A Smarter Way to Find Pitch», 2005): compara la señal consigo
// misma corrida τ muestras (autocorrelación normalizada, NSDF). Cuando τ coincide con
// un período, la señal se parece mucho a sí misma y la curva da un pico cerca de 1.
// Se elige el primer pico que llega al 90 % del más alto: así no se confunde con los
// armónicos (que darían una octava de más) ni con dos períodos (una octava de menos).
//
// Para que sea liviano se hace en dos pasadas:
//   1. Gruesa: la señal se promedia de a «paso» muestras (48 kHz → 8 kHz o más) y se busca el pico.
//   2. Fina: alrededor de ese pico se recalcula con todas las muestras y se interpola
//      con una parábola, para llegar a décimas de cent.

const UMBRAL_PICO = 0.9; // primer pico ≥ 90 % del mayor
const CLARIDAD_MINIMA = 0.75; // por debajo es ruido o un acorde: no se informa nada
export const VOLUMEN_MINIMO = 0.0005; // RMS: por debajo es silencio

// Cuánto suena la pieza cuando nadie toca. Un micrófono de notebook entrega la guitarra muy
// bajito, y uno externo, fuerte: un límite fijo dejaba sordo al afinador con los primeros
// (0.10.3). Se sigue el volumen más bajo de los últimos segundos: baja rápido y sube lento.
export class Ruido {
  constructor() { this.piso = 0.001; }
  // Recibe el volumen de cada lectura y dice si sobresale del ruido.
  sobresale(v) {
    this.piso = v < this.piso ? this.piso + (v - this.piso) * 0.3 : Math.min(this.piso * 1.003, 0.004);
    return v > Math.max(VOLUMEN_MINIMO, this.piso * 1.6);
  }
}

// Quita el corrimiento constante que agregan algunos micrófonos: engaña a la detección.
export function centrar(x) {
  let s = 0;
  for (let i = 0; i < x.length; i++) s += x[i];
  s /= x.length;
  for (let i = 0; i < x.length; i++) x[i] -= s;
}

// NSDF en un solo τ (x = señal, n = largo de la ventana).
function nsdfEn(x, n, tau) {
  let acf = 0;
  let m = 0;
  for (let i = 0; i + tau < n; i++) {
    acf += x[i] * x[i + tau];
    m += x[i] * x[i] + x[i + tau] * x[i + tau];
  }
  return m > 0 ? (2 * acf) / m : 0;
}

// Pico de una parábola que pasa por (−1,a) (0,b) (1,c): desplazamiento y altura.
function parabola(a, b, c) {
  const den = a - 2 * b + c;
  if (den === 0) return { d: 0, v: b };
  const d = (a - c) / (2 * den);
  return { d, v: b - ((a - c) * d) / 4 };
}

// Promedia de a «paso» muestras (filtro pasa-bajos muy simple + reducir frecuencia).
function reducir(x, paso) {
  if (paso <= 1) return x;
  const n = Math.floor(x.length / paso);
  const y = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    let s = 0;
    for (let j = 0; j < paso; j++) s += x[i * paso + j];
    y[i] = s / paso;
  }
  return y;
}

export function volumen(x) {
  let s = 0;
  for (let i = 0; i < x.length; i++) s += x[i] * x[i];
  return Math.sqrt(s / x.length);
}

// Cuántas muestras hacen falta para escuchar hasta fmin (2,5 períodos).
export const muestrasNecesarias = (fmin, tasa) => Math.ceil((2.5 * tasa) / fmin);

// Devuelve { hz, claridad } o null (silencio, ruido o fuera de rango).
// fmin/fmax acotan la búsqueda (vienen de las cuerdas del instrumento).
export function detectarTono(senal, tasa, { fmin = 30, fmax = 1500 } = {}) {
  if (volumen(senal) < VOLUMEN_MINIMO) return null;

  // ---- 1. Pasada gruesa ----
  const paso = Math.max(1, Math.floor(tasa / Math.max(8 * fmax, 8000)));
  const x = reducir(senal, paso);
  const t = tasa / paso;
  const n = x.length;
  const tauMin = Math.max(2, Math.floor(t / fmax));
  const tauMax = Math.min(Math.floor(n / 2), Math.ceil(t / fmin));
  if (tauMax <= tauMin + 2) return null;

  const curva = new Float32Array(tauMax + 2);
  for (let tau = 1; tau <= tauMax + 1; tau++) curva[tau] = nsdfEn(x, n, tau);

  // Máximos de cada tramo positivo (después del primer cruce por cero), desde tauMin.
  const picos = [];
  let tau = 1;
  while (tau <= tauMax && curva[tau] > 0) tau++; // saltar el lóbulo de τ≈0
  let mejor = -1;
  let enTramo = false;
  for (; tau <= tauMax; tau++) {
    if (curva[tau] > 0) {
      enTramo = true;
      if (mejor < 0 || curva[tau] > curva[mejor]) mejor = tau;
    } else if (enTramo) {
      if (mejor >= tauMin) picos.push(mejor);
      mejor = -1;
      enTramo = false;
    }
  }
  if (enTramo && mejor >= tauMin && mejor < tauMax) picos.push(mejor);
  if (!picos.length) return null;

  // Altura real de cada pico (interpolada: el pico casi nunca cae justo en una muestra).
  const altura = (p) => parabola(curva[p - 1], curva[p], curva[p + 1]).v;
  const alto = Math.max(...picos.map(altura));
  const elegido = picos.find((p) => altura(p) >= UMBRAL_PICO * alto);
  if (altura(elegido) < CLARIDAD_MINIMA) return null;

  // ---- 2. Pasada fina con la señal completa ----
  // Aquí se usa la «diferencia» de YIN, Σ(x[i] − x[i+τ])², con una ventana de largo fijo:
  // en una señal periódica vale casi 0 justo en el período, sin el pequeño corrimiento
  // que tiene la NSDF cuando la ventana no abarca períodos completos (se nota en el bajo).
  const claridad = altura(elegido);
  const largo = senal.length - Math.ceil((elegido + 2) * paso * 1.1) - 2;
  if (largo < senal.length / 4) return null;
  const dif = (k) => {
    let d = 0;
    for (let i = 0; i < largo; i++) { const e = senal[i] - senal[i + k]; d += e * e; }
    return d;
  };
  let periodo = elegido * paso;
  if (paso > 1) {
    let menor = Infinity;
    for (let k = periodo - paso; k <= periodo + paso; k++) {
      const d = dif(k);
      if (d < menor) { menor = d; periodo = k; }
    }
  }
  // La parábola se apoya en puntos separados h muestras y se repite centrando en el
  // resultado anterior con h cada vez menor (1/16, 1/32 y 1/64 de período). No se
  // baja de ahí: con puntos pegados el ruido del micrófono pesaría más que la curva
  // (sobre todo en el bajo, donde el valle es muy ancho).
  for (const parte of [16, 32, 64]) {
    const h = Math.max(1, Math.floor(periodo / parte));
    const c = Math.round(periodo);
    const p = parabola(-dif(c - h), -dif(c), -dif(c + h));
    periodo = c + Math.max(-1, Math.min(1, p.d)) * h;
  }
  const hz = tasa / periodo;
  if (hz < fmin || hz > fmax) return null;
  return { hz, claridad: Math.min(1, claridad) };
}

// Suaviza las lecturas: mediana de las últimas para quitar saltos sueltos.
export class Suavizador {
  constructor(largo = 5) { this.largo = largo; this.lecturas = []; }
  agregar(hz) {
    // Si cambia de nota (más de un semitono), se empieza de cero para responder al tiro.
    const ultima = this.lecturas[this.lecturas.length - 1];
    if (ultima && Math.abs(12 * Math.log2(hz / ultima)) > 1) this.lecturas = [];
    this.lecturas.push(hz);
    if (this.lecturas.length > this.largo) this.lecturas.shift();
    const orden = [...this.lecturas].sort((a, b) => a - b);
    return orden[Math.floor(orden.length / 2)];
  }
  vaciar() { this.lecturas = []; }
}
