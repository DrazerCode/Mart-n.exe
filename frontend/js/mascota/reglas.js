// reglas.js: la vida de la mascota. Huevo, días, cuidados y comida.
//
// Cada función recibe el estado y devuelve { estado, sucesos }: el estado nuevo (el de antes no se
// toca) y lo que pasó, para que la pantalla lo muestre. Sin pantalla, relojes ni Go: la hora entra
// desde afuera y se prueba con node --test. Lo guarda vida.js.
//
// Los números de las reglas están todos en REGLAS: se cambian ahí.
import { COMIDAS, MASCOTAS } from "./catalogo.js";

export const REGLAS = {
  cantos: 5,                 // canciones para que el huevo eclosione
  ensayo: 10 * 60,           // segundos de ensayo que valen un canto, o una ración si ya nació
  volanton: 5, adulto: 10,   // el día en que crece
  vida: 21,                  // días en que se abre la app
  baja: { barriga: 2, animo: 1, limpieza: 1 }, // por día
  alNacer: { barriga: 2, animo: 3, limpieza: 3 },
  lleno: 5, bien: 3,         // un día está bien cuidado con las tres barras en 3 de 5
  baile: 7, estrella: 14,    // días bien cuidados
  canciones: 3,              // para una ración
  tope: { gusto: 2, descubridor: 3, aviso: 2, tarea: 3 }, // raciones de cada tipo por día
  arbustos: 3,
  ausencia: 182,             // días de calendario sin abrir la app: se fue al bosque
};
export const CUIDADOS = {
  juega: { animo: 2, limpieza: -1 },
  bano: { limpieza: REGLAS.lleno },
  carino: { animo: 1 },
};
const BARRAS = Object.keys(REGLAS.baja);
const VERSION = 1;

const HOY = { arbustos: [], gusto: 0, descubridor: 0, aviso: 0, tarea: 0 };
const huevo = (quien) => ({ quien, dia: 0, cantos: 0, forma: "", bien: [], desde: "", nacio: 0, ...REGLAS.alNacer });

export const estadoNuevo = (azar = Math.random) => ({
  version: VERSION, dia: "", vida: huevo(sortear([], azar)), vidas: [], hoy: { ...HOY },
  despensa: Object.fromEntries(Object.keys(COMIDAS).map((c) => [c, 0])), raciones: 0, canciones: 0, ensayo: 0,
  apodos: {}, nota: "",
});
// Un estado guardado por una versión anterior puede no traer todos los campos.
export const completar = (e) => ({ ...estadoNuevo(() => 0), ...e });

// Azar con memoria: nunca repite la última, y pesa más la que lleva más vidas sin salir.
export function sortear(ultimas, azar = Math.random) {
  const peso = (q) => { const i = [...ultimas].reverse().indexOf(q); return i < 0 ? ultimas.length + 1 : i; };
  const bolsa = MASCOTAS.flatMap((q) => Array(peso(q)).fill(q));
  return bolsa[Math.floor(azar() * bolsa.length)];
}

export const etapaDe = (dia) => (dia < 1 ? "huevo" : dia < REGLAS.volanton ? "polluelo" : dia < REGLAS.adulto ? "volanton" : "adulto");
// La forma que se ve ahora: su etapa o, si es adulta, la que le tocó (por ahora, siempre la clásica).
export const formaDe = (v) => (etapaDe(v.dia) === "adulto" ? v.forma : etapaDe(v.dia));

const con = (e, hacer) => {
  const estado = structuredClone(e), sucesos = [];
  hacer(estado, (tipo, datos = {}) => sucesos.push({ tipo, ...datos }));
  return { estado, sucesos };
};
const entre = (n) => Math.max(0, Math.min(REGLAS.lleno, n));

// ---------- Comida ----------

function racion(e, pasa) {
  const tipos = Object.keys(COMIDAS), comida = tipos[e.raciones++ % tipos.length];
  e.despensa[comida]++;
  pasa("racion", { comida });
}
// Algo que da una ración, con tope por día: gusto (favorita o nota), descubridor, aviso y tarea.
export const premiar = (e, tipo) => con(e, (n, pasa) => {
  if (n.hoy[tipo] >= REGLAS.tope[tipo]) return;
  n.hoy[tipo]++;
  racion(n, pasa);
});
export const puedeBuscar = (e, i) => e.vida.dia > 0 && !e.hoy.arbustos.includes(i) && i < REGLAS.arbustos;
export const buscarEn = (e, i) => con(e, (n, pasa) => {
  if (!puedeBuscar(e, i)) return;
  n.hoy.arbustos.push(i);
  racion(n, pasa);
});

// ---------- Huevo y canciones ----------

function cantar(e, pasa, ahora, hoy) {
  e.vida.cantos++;
  if (e.vida.cantos < REGLAS.cantos) return pasa("grieta", { cantos: e.vida.cantos });
  Object.assign(e.vida, { dia: 1, desde: hoy, nacio: ahora });
  e.nota = "";
  pasa("nace", { quien: e.vida.quien });
}
// Se escuchó una canción. ahora: hora Unix; hoy: «2026-12-30».
export const oir = (e, { ahora, hoy }) => con(e, (n, pasa) => {
  if (n.vida.dia < 1) return cantar(n, pasa, ahora, hoy);
  n.canciones = (n.canciones + 1) % REGLAS.canciones;
  if (!n.canciones) racion(n, pasa);
});
// segundos puede ser negativo: el tiempo de ensayo descuenta lo que se contó de más (ensayo/tiempo.js).
export const ensayar = (e, segundos, { ahora, hoy }) => con(e, (n, pasa) => {
  n.ensayo = Math.max(0, n.ensayo + segundos);
  while (n.ensayo >= REGLAS.ensayo) {
    n.ensayo -= REGLAS.ensayo;
    if (n.vida.dia < 1) cantar(n, pasa, ahora, hoy); else racion(n, pasa);
  }
});

// ---------- Cuidados ----------

function revisarBien(e, pasa) {
  const v = e.vida;
  if (v.bien.includes(v.dia) || BARRAS.some((b) => v[b] < REGLAS.bien)) return;
  v.bien.push(v.dia);
  pasa("bien", { dias: v.bien.length });
}
export const alimentar = (e, comida) => con(e, (n, pasa) => {
  if (n.vida.dia < 1 || !n.despensa[comida]) return;
  n.despensa[comida]--;
  n.vida.barriga = entre(n.vida.barriga + 1);
  pasa("cuidado", { gesto: "come" });
  revisarBien(n, pasa);
});
export const cuidar = (e, cual) => con(e, (n, pasa) => {
  if (n.vida.dia < 1) return;
  for (const [barra, x] of Object.entries(CUIDADOS[cual])) n.vida[barra] = entre(n.vida[barra] + x);
  pasa("cuidado", { gesto: cual });
  revisarBien(n, pasa);
});

// ---------- Los días ----------

const diasEntre = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 86400_000);
export const sumarDias = (dia, n) => new Date(Date.parse(dia) + n * 86400_000).toISOString().slice(0, 10);

const seFue = (e, hoy) => e.vida.dia > 0 && e.dia && diasEntre(e.dia, hoy) >= REGLAS.ausencia;

function partir(e, hasta, azar) {
  const { quien, forma, desde, bien } = e.vida;
  const vida = { quien, forma: formaDe({ ...e.vida, forma }), desde, hasta, bien: bien.length };
  e.vidas.push(vida);
  e.vida = huevo(sortear(e.vidas.map((v) => v.quien), azar));
  return vida;
}

// Se abrió la app (o pasó la medianoche con Martin ahí). Los días sin abrirla no cuentan ni bajan las barras.
export const pasarDia = (e, { hoy, azar = Math.random }) => con(e, (n, pasa) => {
  if (hoy <= n.dia) { // el mismo día, o alguien atrasó el reloj del PC
    if (hoy < n.dia) n.dia = hoy;
    return;
  }
  const v = n.vida, antes = n.dia;
  n.dia = hoy;
  n.hoy = structuredClone(HOY);
  if (seFue(e, hoy)) {
    n.nota = v.quien;
    pasa("ausencia", { vida: partir(n, antes, azar) });
  } else if (v.dia >= REGLAS.vida) {
    pasa("adios", { vida: partir(n, antes, azar) });
  } else if (v.dia > 0) {
    const era = formaDe(v);
    v.dia++;
    for (const b of BARRAS) v[b] = entre(v[b] - REGLAS.baja[b]);
    if (v.dia === REGLAS.adulto) v.forma = "chucao";
    if (formaDe(v) !== era) pasa("crece", { quien: v.quien, antes: era, forma: formaDe(v) });
  }
  racion(n, pasa); // por abrir la app
});

// ---------- Nombre y nota ----------

export const bautizar = (e, quien, nombre) => con(e, (n) => {
  const limpio = nombre.trim().slice(0, 14);
  if (limpio) n.apodos[quien] = limpio; else delete n.apodos[quien];
});
export const guardarNota = (e) => con(e, (n) => { n.nota = ""; });
