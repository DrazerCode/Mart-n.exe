// geometria.js: cuál es el elemento más cercano en una dirección (para mover el foco con
// las flechas). Lógica pura, sin pantalla: se prueba con node --test (geometria.test.js).
//
// Cada caja es { left, top, right, bottom }, como las que da getBoundingClientRect().

const EJES = {
  derecha: { ini: "left", fin: "right", ini2: "top", fin2: "bottom", signo: 1 },
  izquierda: { ini: "left", fin: "right", ini2: "top", fin2: "bottom", signo: -1 },
  abajo: { ini: "top", fin: "bottom", ini2: "left", fin2: "right", signo: 1 },
  arriba: { ini: "top", fin: "bottom", ini2: "left", fin2: "right", signo: -1 },
};

// Devuelve el índice de la mejor candidata, o -1 si no hay ninguna hacia ese lado.
export function masCercana(desde, cajas, direccion) {
  const { ini, fin, ini2, fin2, signo } = EJES[direccion];
  let mejor = -1, menor = Infinity;
  cajas.forEach((c, i) => {
    // Distancia a lo largo de la dirección. Se tolera que se pisen un poco (menos de la mitad).
    const avance = signo > 0 ? c[ini] - desde[fin] : desde[ini] - c[fin];
    const tolera = Math.min(c[fin] - c[ini], desde[fin] - desde[ini]) / 2;
    if (avance < -tolera) return;
    // Cuánto se desvía hacia el lado: 0 si están enfrentadas.
    const desvio = Math.max(0, c[ini2] - desde[fin2], desde[ini2] - c[fin2]);
    // Entre las que están enfrentadas, gana la más alineada (borde izquierdo o de arriba).
    const alineada = Math.min(Math.abs(c[ini2] - desde[ini2]), Math.abs((c[ini2] + c[fin2]) - (desde[ini2] + desde[fin2])) / 2);
    const puntaje = Math.max(0, avance) + desvio * 3 + alineada * 0.1;
    if (puntaje < menor) { menor = puntaje; mejor = i; }
  });
  return mejor;
}
