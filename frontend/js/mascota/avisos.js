// avisos.js: cuándo habla la mascota y qué dice. Son reglas con datos que la app ya tiene.
//
// - Habla poco: un aviso cada media hora como mucho, y cada tipo descansa sus días.
// - Aprende: si se ignora un aviso, ese tipo descansa el doble (hasta 16 veces). Al hacerle
//   caso vuelve a lo normal.
// - Se pregunta a Go solo por lo que podría decir ahora, de a uno, partiendo por lo que hace
//   más tiempo que no dice.
// Sin pantalla ni Go: se prueba con node --test. Las fuentes (qué se mira) están en fuentes.js.
export const ENTRE_AVISOS = 30 * 60_000;
const DIA = 24 * 3600_000;
const MAX_DOBLES = 4;

// tipo → días que descansa después de decirlo
export const DESCANSO = { descubridor: 1, favorita: 1, olvidado: 2, revisar: 3, pendientes: 3, letras: 7, traducir: 1, resumen: 1 };

export const MEMORIA_VACIA = { ultimo: 0, callado: false, tipos: {} };
const de = (m, tipo) => m.tipos?.[tipo] || { fecha: 0, ignorados: 0 };

const descansa = (m, tipo) => DESCANSO[tipo] * DIA * 2 ** Math.min(de(m, tipo).ignorados, MAX_DOBLES) * (frecuenciaDe(m, tipo) === "menos" ? MENOS : 1);

// Lo que Martin eligió en su rincón: "normal", "menos" (descansa el cuádruple) o "nunca".
const MENOS = 4;
export const frecuenciaDe = (m, tipo) => m.frecuencia?.[tipo] || "normal";
export const anotarFrecuencia = (m, tipo, cuanto) => ({ ...m, frecuencia: { ...m.frecuencia, [tipo]: cuanto } });

// Los tipos que puede decir ahora, en orden. Vacío = callado.
export function tiposAhora(m, ahora) {
  if (m.callado || Math.abs(ahora - m.ultimo) < ENTRE_AVISOS) return [];
  return Object.keys(DESCANSO)
    .filter((t) => frecuenciaDe(m, t) !== "nunca" && Math.abs(ahora - de(m, t).fecha) >= descansa(m, t)) // abs: por si se cambió la hora del PC
    .sort((a, b) => de(m, a).fecha - de(m, b).fecha);
}

const con = (m, tipo, cambio) => ({ ...m, tipos: { ...m.tipos, [tipo]: { ...de(m, tipo), ...cambio } } });

export const anotarDicho = (m, tipo, ahora) => ({ ...con(m, tipo, { fecha: ahora }), ultimo: ahora });
export const anotarIgnorado = (m, tipo) => con(m, tipo, { ignorados: de(m, tipo).ignorados + 1 });
export const anotarHecho = (m, tipo) => con(m, tipo, { ignorados: 0 });
// Martin ya lo vio por su cuenta (entró al Descubridor): no hace falta decirlo.
export const anotarVisto = (m, tipo, ahora) => con(m, tipo, { fecha: ahora });

// Cuánto ensayo va hoy, para celebrarlo una sola vez al llegar a los 20 minutos.
export const META_ENSAYO = 20 * 60;
export function sumarEnsayo(ensayo, tramos) {
  const dia = tramos.at(-1)?.dia;
  if (!dia) return { ensayo, llego: false };
  const antes = ensayo?.dia === dia ? ensayo : { dia, segundos: 0, dicho: false };
  const segundos = Math.max(0, antes.segundos + tramos.filter((t) => t.dia === dia).reduce((s, t) => s + t.segundos, 0));
  return { ensayo: { ...antes, segundos }, llego: segundos >= META_ENSAYO && !antes.dicho };
}

// DeepL no dice cuándo se renuevan los caracteres del mes: se nota porque lo usado baja. «antes» es lo
// que se anotó la última vez: { usados, renovado }. Se queda en renovado hasta que se diga.
export const cupoDeepL = (antes, usados) => ({ usados, renovado: Boolean(antes?.renovado) || usados < (antes?.usados ?? 0) });

export function haceCuanto(unix, ahora) {
  const dias = Math.floor((ahora / 1000 - unix) / 86400);
  if (dias < 45) return "un mes";
  const meses = Math.round(dias / 30);
  return meses < 12 ? `${meses} meses` : meses < 24 ? "un año" : `${Math.floor(meses / 12)} años`;
}
