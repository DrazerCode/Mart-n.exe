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
  arbusto: "....MM.....\n..MMMMMm...\n.MMVMMMMMM.\nMMMMMMPMMMM\nMPMMMMMMMVM\nVMMMVMMPMMV\n.VVMMVVMVV.".replaceAll("m", "M"),
};
DIBUJOS.come = DIBUJOS.maqui;

export function pixeles(cual, lado = 4) {
  const filas = DIBUJOS[cual].split("\n"), ancho = Math.max(...filas.map((f) => f.length));
  const puntos = filas.flatMap((f, y) => [...f].map((c, x) => (COLOR[c] ? `<path d="M${x} ${y}h1v1h-1z" fill="${COLOR[c]}"/>` : "")));
  return `<svg aria-hidden="true" viewBox="0 0 ${ancho} ${filas.length}" width="${ancho * lado}" height="${filas.length * lado}" shape-rendering="crispEdges">${puntos.join("")}</svg>`;
}
