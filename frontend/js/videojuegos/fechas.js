// fechas.js: fechas que pueden ser solo un año, porque de un juego antiguo a veces no se recuerda más.
// Se guardan como «2026», «2026-12» o «2026-12-31».
import { plano } from "../formato.js";

const MESES = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];
export const hoy = () => new Date().toLocaleDateString("sv"); // la de aquí, no la de Londres

export function mostrarFecha(f) {
  const [anio, mes, dia] = (f || "").split("-");
  return [dia && Number(dia), mes && MESES[mes - 1], anio].filter(Boolean).join(" ");
}

// Entiende «2021», «dic 2021», «diciembre de 2021», «12-2021», «24/12/2021» y «24 dic 2021».
// Devuelve «» si está vacía y null si no se entiende.
export function leerFecha(escrito) {
  const partes = plano(escrito).split(/[\s\-/.]+/).filter((p) => p && p !== "de");
  if (!partes.length) return "";
  if (partes.length > 3) return null;
  const [anio, mes, dia] = partes.reverse();
  if (!/^(19|20)\d\d$/.test(anio)) return null;
  if (!mes) return anio;
  const m = /^\d+$/.test(mes) ? Number(mes) : mes.length > 2 ? MESES.indexOf(mes === "set" || mes.startsWith("sept") || mes === "setiembre" ? "sep" : mes.slice(0, 3)) + 1 : 0;
  if (m < 1 || m > 12) return null;
  const am = `${anio}-${String(m).padStart(2, "0")}`;
  if (!dia) return am;
  const d = /^\d{1,2}$/.test(dia) ? Number(dia) : 0;
  return d >= 1 && d <= new Date(anio, m, 0).getDate() ? `${am}-${String(d).padStart(2, "0")}` : null;
}
