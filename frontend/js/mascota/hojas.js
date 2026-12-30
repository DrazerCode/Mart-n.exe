// hojas.js: qué hojas de dibujos (img/mascota/) lleva una mascota con su forma y su ropa, de abajo hacia
// arriba. Sin pantalla: se prueba con node --test.
import { ACCESORIOS } from "./catalogo.js";

const CRIAS = ["huevo", "polluelo", "volanton"];
const hoja = (nombre) => `/img/mascota/${nombre}.png`;

export function hojasDe({ quien, forma, ropa = {} }) {
  const cria = CRIAS.includes(forma);
  const base = cria || forma === "chucao" ? (quien === "maqui" ? "chucao" : quien) : (quien === "maqui" ? forma : `${quien}-${forma}`);
  if (cria) return [hoja(base)];
  const puestos = Object.keys(ACCESORIOS).filter((a) => ropa[ACCESORIOS[a].sitio] === a);
  const suya = (a) => quien !== "maqui" && (ACCESORIOS[a].propia || (quien === "juanito" && ["cabeza", "cara"].includes(ACCESORIOS[a].sitio)));
  // El gorro verde de Juanito es una capa aparte, para sacárselo si lleva otra cosa en la cabeza.
  const gorro = quien === "juanito" && !ropa.cabeza && ["chucao", "guardian"].includes(forma) ? ["juanito-gorro"] : [];
  return [base, ...gorro, ...puestos.map((a) => (suya(a) ? `${quien}-${a}` : a))].map(hoja);
}
