// Sugerencias al escribir metadatos (pedido de Martin, 0.6.4): al escribir «R» en
// Género se despliegan los ya usados (Rock, Rap, R&B…). Lo mismo con artistas,
// sello, compositor y tono.
//
// Géneros y artistas salen de la colección (musica.Servicio.ValoresUsados); además
// se recuerda todo lo que se guarda en el editor (localStorage metadatos.usados).
import { llamar } from "../go.js";
import { texto } from "../formato.js";

// Campo → lista de sugerencias (artista y artista del disco comparten la suya).
const LISTA = { genero: "genero", artista: "artista", artistaDisco: "artista", sello: "sello", compositor: "compositor", tono: "tono" };
const LISTAS = [...new Set(Object.values(LISTA))];
const CLAVE = "metadatos.usados";

// listaDe: el atributo list="…" para el <input> de ese campo ("" si no tiene).
export const listaDe = (clave) => (LISTA[clave] ? ` list="md-sug-${LISTA[clave]}"` : "");

function guardados() {
  try {
    return JSON.parse(localStorage.getItem(CLAVE) || "{}");
  } catch {
    return {};
  }
}

// unir: sin repetidos (sin importar mayúsculas), ordenados.
export function unir(...listas) {
  const vistos = new Map();
  for (const l of listas) for (const v of l || []) {
    const s = String(v ?? "").trim();
    if (s && !vistos.has(s.toLowerCase())) vistos.set(s.toLowerCase(), s);
  }
  return [...vistos.values()].sort((a, b) => a.localeCompare(b, "es", { sensitivity: "base" }));
}

// pintarSugerencias llena los <datalist> dentro de la caja.
export async function pintarSugerencias(caja) {
  const coleccion = await llamar("musica.Servicio.ValoresUsados").catch(() => ({}));
  const propios = guardados();
  caja.innerHTML = LISTAS.map((l) =>
    `<datalist id="md-sug-${l}">${unir(coleccion?.[l], propios[l]).map((v) => `<option value="${texto(v)}">`).join("")}</datalist>`).join("");
}

// recordarUsados anota los valores guardados (lista de etiquetas) para sugerirlos después.
export function recordarUsados(etiquetas, caja) {
  const propios = guardados();
  for (const [campo, l] of Object.entries(LISTA)) {
    const nuevos = etiquetas.map((e) => e?.[campo]).filter(Boolean);
    if (nuevos.length) propios[l] = unir(propios[l], nuevos).slice(0, 300);
  }
  localStorage.setItem(CLAVE, JSON.stringify(propios));
  if (caja) {
    for (const l of LISTAS) {
      const dl = caja.querySelector(`#md-sug-${l}`);
      if (dl) dl.innerHTML = unir([...dl.options].map((o) => o.value), propios[l]).map((v) => `<option value="${texto(v)}">`).join("");
    }
  }
}
