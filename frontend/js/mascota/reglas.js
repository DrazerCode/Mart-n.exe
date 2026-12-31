// reglas.js: la vida de la mascota. Huevo, días, cuidados, comida, formas y logros.
//
// Cada función recibe el estado y devuelve { estado, sucesos }: el estado nuevo (el de antes no se
// toca) y lo que pasó, para que la pantalla lo muestre. Sin pantalla, relojes ni Go: la hora entra
// desde afuera y se prueba con node --test. Lo guarda vida.js.
//
// Los números de las reglas están todos en REGLAS: se cambian ahí.
import { ADORNOS } from "./adornos.js";
import { baileDe } from "./animaciones.js";
import { ACCESORIOS, COMIDAS, FORMAS, HABITOS, LOGROS, MASCOTAS, PREDILECTA, SECRETAS, esUltimo, metaDe } from "./catalogo.js";

export const REGLAS = {
  cantos: 5,                 // canciones para que el huevo eclosione
  ensayo: 10 * 60,           // segundos de ensayo que valen un canto, o una ración si ya nació
  volanton: 5, adulto: 10,   // el día en que crece
  vida: 21,                  // días en que se abre la app
  baja: { barriga: 2, animo: 1, limpieza: 1 }, // por día
  alNacer: { barriga: 2, animo: 3, limpieza: 3 },
  comida: 1, predilecta: 2,  // cuánta barriga llena una ración
  lleno: 5, bien: 3,         // un día está bien cuidado con las tres barras en 3 de 5
  baile: 7, estrella: 14,    // días bien cuidados
  canciones: 3,              // para una ración
  premios: [3, 6],           // raciones por el primer y el segundo nivel de un logro; el último da la medalla dorada
  tope: { gusto: 2, descubridor: 3, aviso: 2, tarea: 3 }, // raciones de cada tipo por día
  arbustos: 3,
  precios: { colgado: 20, suelo: 30, ambiente: 40, fondo: 80 }, // raciones que cuesta un adorno, por sitio
  ausencia: 182,             // días de calendario sin abrir la app: se fue al bosque
  habito: 0.6,               // desde aquí, algo se hizo «más que de costumbre» (0,5 = igual que siempre)
};
export const CUIDADOS = {
  juega: { animo: 2, limpieza: -1 },
  bano: { limpieza: REGLAS.lleno },
  carino: { animo: 1 },
};
const BARRAS = Object.keys(REGLAS.baja);
const VERSION = 1;

const HOY = { arbustos: [], gusto: 0, descubridor: 0, aviso: 0, tarea: 0 };
const huevo = (quien) => ({ quien, dia: 0, cantos: 0, forma: "", bien: [], desde: "", nacio: 0, habitos: null, ...REGLAS.alNacer });

export const estadoNuevo = (azar = Math.random) => ({
  version: VERSION, dia: "", vida: huevo(sortear([], azar)), vidas: [], hoy: { ...HOY },
  despensa: Object.fromEntries(Object.keys(COMIDAS).map((c) => [c, 0])), raciones: 0, canciones: 0, ensayo: 0,
  apodos: {}, logros: {}, medallas: {}, ropa: {}, cuidados: {}, nota: "",
  adornos: {}, puestos: {},
});
// Un estado guardado por una versión anterior puede no traer todos los campos.
export const completar = (e) => ({ ...estadoNuevo(() => 0), ...e });

// Azar con memoria: nunca repite la última, y pesa más la que lleva más vidas sin salir. Una secreta
// solo entra si ya se ganó (logros), y la primera vez sale seguro.
export function sortear(ultimas, azar = Math.random, logros = {}) {
  const recien = Object.keys(SECRETAS).find((q) => logros[q] && !ultimas.includes(q));
  if (recien) return recien;
  const peso = (q) => { const i = [...ultimas].reverse().indexOf(q); return i < 0 ? ultimas.length + 1 : i; };
  const bolsa = MASCOTAS.filter((q) => !SECRETAS[q] || logros[q]).flatMap((q) => Array(peso(q)).fill(q));
  return bolsa[Math.floor(azar() * bolsa.length)];
}

export const etapaDe = (dia) => (dia < 1 ? "huevo" : dia < REGLAS.volanton ? "polluelo" : dia < REGLAS.adulto ? "volanton" : "adulto");
// La forma que se ve ahora: su etapa o, si es adulta, la que le tocó.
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

// ---------- Adornos del rincón ----------

// La comida que sobra se canjea por adornos, que quedan para siempre: cambian las mascotas, no el rincón.
// adornos[id] es la fecha en que se ganó, y puestos dice cuál va en cada lugar.
export const enDespensa = (e) => Object.values(e.despensa).reduce((a, b) => a + b, 0);
export const precioDe = (id) => REGLAS.precios[ADORNOS[id].sitio];
export const lugarDe = (e, id) => Object.keys(e.puestos).find((l) => e.puestos[l] === id) || "";

function colocar(e, id) {
  const { sitio } = ADORNOS[id], p = e.puestos;
  p[sitio !== "suelo" ? sitio : p.izquierda && !p.derecha ? "derecha" : "izquierda"] = id;
}
// Se paga con la comida que más hay, para que quede de todas.
export const canjear = (e, id, hoy) => con(e, (n, pasa) => {
  if (n.adornos[id] || enDespensa(n) < precioDe(id)) return;
  for (let i = precioDe(id); i > 0; i--) n.despensa[Object.keys(n.despensa).reduce((a, b) => (n.despensa[b] > n.despensa[a] ? b : a))]--;
  n.adornos[id] = hoy;
  colocar(n, id);
  pasa("adorno", { id });
});
// Lo pone o lo saca. Los del suelo pasan por los dos lados: izquierda, derecha y afuera.
export const ponerAdorno = (e, id) => con(e, (n) => {
  if (!n.adornos[id]) return;
  const lugar = lugarDe(n, id), p = n.puestos;
  if (!lugar) return colocar(n, id);
  delete p[lugar];
  if (lugar !== "izquierda") return;
  if (p.derecha) p.izquierda = p.derecha; // se cambian de lado
  p.derecha = id;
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
  n.vida.barriga = entre(n.vida.barriga + (PREDILECTA[n.vida.quien] === comida ? REGLAS.predilecta : REGLAS.comida));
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
// ¿Hay que decidir su forma adulta al pasar a hoy? (vida.js pide antes los hábitos a Go)
export const vaACrecer = (e, hoy) => hoy > e.dia && !seFue(e, hoy) && e.vida.dia + 1 === REGLAS.adulto;

function partir(e, hasta, azar) {
  const { quien, forma, desde, bien } = e.vida;
  const vida = { quien, forma: formaDe({ ...e.vida, forma }), desde, hasta, bien: bien.length };
  e.vidas.push(vida);
  e.vida = huevo(sortear(e.vidas.map((v) => v.quien), azar, e.logros));
  return vida;
}

// Se abrió la app (o pasó la medianoche con Martin ahí). crece = { forma, habitos }: solo hace
// falta si vaACrecer. Los días sin abrirla no cuentan ni bajan las barras.
export const pasarDia = (e, { hoy, crece = null, azar = Math.random }) => con(e, (n, pasa) => {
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
    if (v.dia === REGLAS.adulto) Object.assign(v, crece);
    if (formaDe(v) !== era) pasa("crece", { quien: v.quien, antes: era, forma: formaDe(v) });
  }
  racion(n, pasa); // por abrir la app
});

// ---------- Su forma ----------

const RITMOS = { rockero: ["punk", "metal", "rock-chileno", "rocanrol", "rock-indie", "rock-argentino", "grunge"], bailarin: ["rap", "urbano", "funk", "disco"] };
const suma = (lista, de) => lista.reduce((n, x) => n + de(x), 0);

// Cuánto se hizo de cada hábito: parte de las escuchas, o minutos y arreglos por día.
function medir(h, cuidados) {
  const total = suma(h.generos, (g) => g.veces), dias = Math.max(1, h.dias);
  const ritmo = (f) => suma(h.generos, (g) => (RITMOS[f].includes(baileDe(g.genero, g.artista)) ? g.veces : 0));
  return {
    total,
    partes: { rockero: ritmo("rockero"), bailarin: ritmo("bailarin"), explorador: suma(h.generos, (g) => g.nuevas), nocturno: suma(h.generos, (g) => g.noche) },
    porDia: { trovador: h.ensayo / 60 / dias, guardian: cuidados / dias },
  };
}
const POCAS = 15;  // con pocas escuchas no se sacan conclusiones: pesan como si hubiera 15 más, iguales a las de siempre
const BASE = 0.05; // para que pasar de nada a casi nada no parezca un gran cambio
const BASE_DIA = { trovador: 3, guardian: 1 };
const NUEVAS = 0.3; // recién instalada la app todo artista es nuevo: lo de siempre no pasa de aquí

// De 0 a 1 por hábito; 0,5 es lo de siempre. ahora y antes: { generos, ensayo, dias, cuidados }.
export function compararHabitos(ahora, antes) {
  const a = medir(ahora, ahora.cuidados), s = medir(antes, antes.cuidados), r = {};
  for (const f of HABITOS) {
    if (f in BASE_DIA) { r[f] = (a.porDia[f] + BASE_DIA[f]) / (a.porDia[f] + s.porDia[f] + 2 * BASE_DIA[f]); continue; }
    let siempre = s.total ? s.partes[f] / s.total : 0;
    if (f === "explorador") siempre = Math.min(siempre, NUEVAS);
    const parte = (a.partes[f] + POCAS * siempre) / (a.total + POCAS);
    r[f] = (parte + BASE) / (parte + siempre + 2 * BASE);
  }
  return r;
}
// Las formas que ya salieron de una mascota, con la de ahora.
export const obtenidas = (e, quien) => new Set([...e.vidas, e.vida.dia >= REGLAS.adulto ? e.vida : {}].filter((v) => v.quien === quien && FORMAS[v.forma]).map((v) => v.forma));

const masAlto = (habitos, entre) => entre.reduce((a, b) => (habitos[b] > habitos[a] ? b : a));
export const haciaDonde = (habitos, entre = HABITOS) => {
  const mejor = entre.length ? masAlto(habitos, entre) : "";
  return mejor && habitos[mejor] >= REGLAS.habito ? mejor : "chucao";
};
// La más suya entre las que le faltan a esa mascota, para que el álbum avance en cada vida (Martin,
// 31-12-2026). Si ningún hábito que falte subió, sale la clásica; y si ya la tiene, el que más se acerque:
// a quien siempre escucha rock casi no le puede subir, y así igual le sale Rockero.
export function elegirForma(e, habitos) {
  const suyas = obtenidas(e, e.vida.quien);
  const faltan = Object.keys(FORMAS).filter((f) => !suyas.has(f));
  if (!faltan.length) return haciaDonde(habitos);
  if (faltan.length === 1 && faltan[0] === "dorado") return "dorado";
  const porSalir = HABITOS.filter((f) => faltan.includes(f)), hacia = haciaDonde(habitos, porSalir);
  return hacia === "chucao" && suyas.has("chucao") ? masAlto(habitos, porSalir) : hacia;
}

// Los arreglos a la colección, por día (Go no los cuenta). Se guardan los de unos cuatro meses.
export const anotarArreglo = (e, hoy) => con(e, (n) => {
  n.cuidados[hoy] = (n.cuidados[hoy] || 0) + 1;
  const viejo = sumarDias(hoy, -120);
  for (const d of Object.keys(n.cuidados)) if (d < viejo) delete n.cuidados[d];
});
export const arreglosEntre = (e, desde, hasta) => suma(Object.entries(e.cuidados), ([d, n]) => (d >= desde && d < hasta ? n : 0));

// ---------- Logros ----------

// Los accesorios y las mascotas secretas que se alcanzaron con estos totales (Metas de Go) y todavía no
// se tenían. Si todavía hay un huevo, ese ya trae a la secreta: nadie sabía quién venía.
export const revisarLogros = (e, metas, hoy) => con(e, (n, pasa) => {
  const nuevos = Object.keys(ACCESORIOS).filter((a) => !n.logros[a] && ACCESORIOS[a].van(metas) >= ACCESORIOS[a].meta);
  for (const a of nuevos) n.logros[a] = hoy;
  if (nuevos.length) pasa("logro", { nuevos });
  for (const q of Object.keys(SECRETAS)) {
    if (n.logros[q] || SECRETAS[q].van(metas) < SECRETAS[q].meta) continue;
    n.logros[q] = hoy;
    if (n.vida.dia < 1) n.vida.quien = q;
    pasa("secreta", { quien: q });
  }
  // Los logros con niveles: medallas[id] son las fechas de cada nivel ganado.
  const ganados = [];
  let raciones = 0;
  for (const [id, l] of Object.entries(LOGROS)) {
    const suyas = (n.medallas[id] ||= []);
    while (suyas.length < l.metas.length && l.va(metas) >= metaDe(id, suyas.length, metas)) {
      const nivel = suyas.length;
      suyas.push(hoy);
      ganados.push({ id, nivel, meta: metaDe(id, nivel, metas) });
      if (!esUltimo(id, nivel)) raciones += REGLAS.premios[nivel];
    }
  }
  for (let i = 0; i < raciones; i++) racion(n, () => {}); // se cuentan juntas en el aviso
  if (ganados.length) pasa("medallas", { ganados, raciones });
});
export const doradas = (e) => Object.keys(LOGROS).filter((id) => e.medallas[id]?.length === LOGROS[id].metas.length);
export const vestir = (e, accesorio) => con(e, (n) => {
  if (!n.logros[accesorio]) return;
  const { sitio } = ACCESORIOS[accesorio];
  if (n.ropa[sitio] === accesorio) delete n.ropa[sitio]; else n.ropa[sitio] = accesorio;
});
export const bautizar = (e, quien, nombre) => con(e, (n) => {
  const limpio = nombre.trim().slice(0, 14);
  if (limpio) n.apodos[quien] = limpio; else delete n.apodos[quien];
});
export const guardarNota = (e) => con(e, (n) => { n.nota = ""; });
