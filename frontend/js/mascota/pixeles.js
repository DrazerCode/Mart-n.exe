// pixeles.js: los dibujos chicos del rincón (comida, cuidados, arbusto, estrella), escritos como
// mapas de letras igual que en maquetas/mascota/sprites.py. Una letra, un color.
const COLOR = {
  v: "#A3B77B", V: "#4C5E2B", M: "#6B7D42", P: "#865988", D: "#B583B8", H: "#B98F45", G: "#D9B66B", s: "#E46A54", K: "#14110C",
  u: "#FFFBF0", Z: "#A9C2D2", R: "#C2412F", a: "#DAA339", A: "#B5820A", e: "#FFFFFF",
};
const DIBUJOS = {
  maqui: "...vv.\n..v...\n.PPPP.\nPDPPPP\nPPPPPP\n.PPPP.",
  croqueta: ".HHHH.\nHGGGGH\nHGHGGH\nHGGGHH\n.HHHH.",
  sandia: "sssssss\nsKssKss\n.sssss.\n.usssu.\n..vvv..",
  hueso: "uu...uu\nuuuuuuu\n.uuuuu.\nuuuuuuu\nuu...uu",
  juega: ".RRR.\nRsRaa\nRRaaa\nRaaaA\n.aAA.",
  bano: "..ZZ..\n.ZuuZ.\nZuZZZZ\nZZZZZZ\n.ZZZZ.",
  carino: ".s.s.\nsesss\n.sss.\n..s..",
  estrella: "...a...\n..aaa..\naaaaaaa\n.aaaaa.\n.aa.aa.\n.a...a.",
  medalla: "RR...RR\n.RR.RR.\n..RRR..\n..111..\n.12221.\n1222221\n1223221\n.12321.\n..111..",
  arbusto: "....MM.....\n..MMMMMm...\n.MMVMMMMMM.\nMMMMMMPMMMM\nMPMMMMMMMVM\nVMMMVMMPMMV\n.VVMMVVMVV.".replaceAll("m", "M"),
};
DIBUJOS.come = DIBUJOS.maqui;

// tinta: colores para las cifras del dibujo (la medalla: 1 borde, 2 fondo, 3 brillo).
export function pixeles(cual, lado = 4, tinta = {}) {
  const filas = DIBUJOS[cual].split("\n"), ancho = Math.max(...filas.map((f) => f.length));
  const puntos = filas.flatMap((f, y) => [...f].map((c, x) => ((c = tinta[c] || COLOR[c]) ? `<path d="M${x} ${y}h1v1h-1z" fill="${c}"/>` : "")));
  return `<svg aria-hidden="true" viewBox="0 0 ${ancho} ${filas.length}" width="${ancho * lado}" height="${filas.length * lado}" shape-rendering="crispEdges">${puntos.join("")}</svg>`;
}

const MEDALLAS = {
  gris: { R: "#89867D", 1: "#6B6253", 2: "#89867D", 3: "#A9A598" }, bronce: { 1: "#8E4A25", 2: "#B8683A", 3: "#E3A06B" },
  plata: { 1: "#6E7F96", 2: "#A9B8CC", 3: "#EFF4FA" }, oro: { 1: "#B5820A", 2: "#DAA339", 3: "#F4E5C5" },
};
export const medalla = (color, lado = 4) => pixeles("medalla", lado, MEDALLAS[color]);
