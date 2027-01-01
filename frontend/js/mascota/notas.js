// notas.js: lo que la libreta (libreta.js) calcula sin pantalla (con pruebas).

const MESES = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];

// «hoy», «ayer», «30 dic» o, si es de otro año, «30 dic 26».
export function diaNota(unix, ahora = new Date()) {
  const d = new Date(unix * 1000);
  const dias = Math.round((new Date(ahora).setHours(0, 0, 0, 0) - new Date(d).setHours(0, 0, 0, 0)) / 86_400_000);
  if (dias <= 0) return "hoy";
  if (dias === 1) return "ayer";
  return `${d.getDate()} ${MESES[d.getMonth()]}${d.getFullYear() === ahora.getFullYear() ? "" : ` ${String(d.getFullYear()).slice(2)}`}`;
}

// Las pendientes, una por línea y de la más antigua a la más nueva, para pegarlas en otra parte.
export const paraCopiar = (notas) => notas.filter((n) => !n.lista).sort((a, b) => a.creada - b.creada || a.id - b.id)
  .map((n) => `- ${n.texto.replace(/\n/g, "\n  ")}`).join("\n");
