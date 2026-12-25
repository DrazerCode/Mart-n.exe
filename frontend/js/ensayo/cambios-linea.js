// cambios-linea.js: qué pasa con los acordes cuando se cambia la letra (editor del Cancionero).
// Sin pantalla: se prueba solo. Una línea es { letra, acordes: [{ pos, nombre }] }.
//
// La regla: un acorde va pegado a su letra. Si se escribe antes, se corre con ella; si se borra
// justo esa letra, queda donde estaba.

const ordenar = (acordes) => {
  const vistos = new Set();
  return [...acordes].sort((a, b) => a.pos - b.pos).filter((a) => !vistos.has(a.pos) && vistos.add(a.pos));
};

// La misma línea con otra letra. Se busca qué trozo cambió: lo igual al comienzo y al final.
// cursor: dónde quedó al escribir (sirve para «ll» → «lll», donde no se nota cuál se agregó).
export function cambiarLetra(linea, nueva, cursor = nueva.length) {
  const vieja = linea.letra;
  const corto = Math.min(vieja.length, nueva.length);
  const crece = nueva.length - vieja.length;
  let ini = 0;
  const tope = Math.min(corto, Math.max(0, cursor - Math.max(0, crece)));
  while (ini < tope && vieja[ini] === nueva[ini]) ini++;
  let fin = 0;
  while (fin < corto - ini && vieja[vieja.length - 1 - fin] === nueva[nueva.length - 1 - fin]) fin++;
  const hasta = vieja.length - fin; // vieja[ini..hasta] se reemplazó
  return {
    ...linea, letra: nueva,
    acordes: ordenar(linea.acordes.map((a) => {
      // Puesto justo al final: lo que se siga escribiendo va debajo de él. Más allá: no lo alcanza.
      if (a.pos === vieja.length && !fin) return a;
      if (a.pos > vieja.length) return { ...a, pos: Math.max(a.pos, nueva.length + 1) };
      if (a.pos >= hasta) return { ...a, pos: a.pos + crece };
      return a.pos <= ini ? a : { ...a, pos: Math.min(a.pos, Math.max(ini, hasta + crece - 1)) };
    })),
  };
}

// Intro en medio de una línea: la parte de la derecha baja con sus acordes.
export function partir(linea, pos) {
  const resto = linea.letra.slice(pos);
  const sangria = resto.length - resto.trimStart().length; // el espacio del corte no hace falta
  return [
    { ...linea, letra: linea.letra.slice(0, pos).trimEnd(), acordes: linea.acordes.filter((a) => a.pos < pos) },
    { ...linea, letra: resto.trimStart(), acordes: ordenar(linea.acordes.filter((a) => a.pos >= pos).map((a) => ({ ...a, pos: Math.max(0, a.pos - pos - sangria) }))) },
  ];
}

// Borrar al comienzo de una línea: sube al final de la anterior. Devuelve también dónde se unieron.
// pegadas = sin espacio al medio (se acaba de partir una palabra).
export function unir(a, b, pegadas = false) {
  const ultimo = Math.max(-1, ...a.acordes.map((x) => x.pos));
  const largo = Math.max(a.letra.length, b.letra || b.acordes.length ? ultimo + 1 : 0);
  const separa = !pegadas && largo && b.letra && !/\s$/.test(a.letra) ? 1 : 0;
  const desde = largo + separa;
  return {
    linea: { ...a, letra: b.letra ? a.letra.padEnd(desde) + b.letra : a.letra, acordes: ordenar([...a.acordes, ...b.acordes.map((x) => ({ ...x, pos: x.pos + desde }))]) },
    pos: Math.min(desde, (b.letra ? desde : a.letra.length)),
  };
}

export const ponerEn = (linea, pos, nombre) => ({ ...linea, acordes: ordenar([...(nombre ? [{ pos, nombre }] : []), ...linea.acordes.filter((a) => a.pos !== pos)]) });
// Si ahí ya hay uno, el que llega queda justo al lado: arrastrar nunca borra otro acorde.
export function llevar(linea, pos, nombre) {
  let a = pos;
  while (linea.acordes.some((x) => x.pos === a)) a++;
  return ponerEn(linea, a, nombre);
}
export function mover(linea, de, a) {
  const acorde = linea.acordes.find((x) => x.pos === de);
  return !acorde || de === a ? linea : llevar(ponerEn(linea, de, ""), a, acorde.nombre);
}
