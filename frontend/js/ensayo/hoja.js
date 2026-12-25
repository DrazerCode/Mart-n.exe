// hoja.js: el dibujo de una canción con sus acordes sobre la letra, como HTML (v0.10).
// Lo usan el Cancionero y el modo escenario. Los estilos están en css/cancionero.css.
//
// Una palabra nunca se corta al final del renglón, aunque lleve un acorde al medio: cada
// palabra es una caja, partida en trozos que empiezan donde hay un acorde.
import { texto } from "../formato.js";

const trozo = (acorde, contenido) => `<span class="cn-trozo">${acorde ? `<b data-acorde="${texto(acorde)}">${texto(acorde)}</b>` : ""}<span>${contenido}</span></span>`;

function htmlLinea(l, i, editar) {
  if (!l.acordes.length && !editar) return `<p class="cn-linea" data-linea="${i}">${texto(l.letra)}</p>`;
  const largo = Math.max(l.letra.length, ...l.acordes.map((a) => a.pos + 1));
  const letra = l.letra.padEnd(largo);
  const en = new Map(l.acordes.map((a) => [a.pos, a.nombre]));
  // Al editar, cada letra sabe su lugar: el acorde cae donde se hizo clic.
  const letras = (desde, hasta) => (editar
    ? [...letra.slice(desde, hasta)].map((c, k) => `<i data-pos="${desde + k}">${texto(c)}</i>`).join("")
    : texto(letra.slice(desde, hasta)));
  let html = "";
  for (const m of letra.matchAll(/\s+|\S+/g)) {
    const fin = m.index + m[0].length;
    const cortes = [m.index, ...[...en.keys()].filter((p) => p > m.index && p < fin).sort((a, b) => a - b), fin];
    const trozos = cortes.slice(0, -1).map((p, k) => trozo(en.get(p), letras(p, cortes[k + 1]))).join("");
    const espacio = !m[0].trim();
    html += espacio && !editar && cortes.length === 2 && !en.has(m.index) ? m[0]
      : `<span class="cn-palabra${espacio ? " cn-espacio" : ""}"${editar && !espacio ? ` tabindex="0"` : ""} data-pos="${m.index}">${trozos}</span>`;
  }
  if (editar) html += `<span class="cn-palabra cn-final" tabindex="0" data-pos="${largo + 1}" aria-label="Acorde al final">+</span>`;
  return `<p class="cn-linea con-acordes${editar || l.letra.trim() ? "" : " solo-acordes"}" data-linea="${i}">${html}</p>`;
}

export function htmlHoja(lineas, { editar = false } = {}) {
  return lineas.map((l, i) => {
    if (l.tipo === "titulo") return `<h4 class="cn-parte" data-linea="${i}">${texto(l.texto)}</h4>`;
    if (l.tipo === "vacia") return `<p class="cn-vacia"></p>`;
    return htmlLinea(l, i, editar);
  }).join("");
}

// Marca el acorde que suena: { linea, k: cuál de esa línea }, o null.
export function marcarAcorde(caja, acorde) {
  const antes = caja.querySelector("b[data-acorde].suena");
  const b = acorde ? caja.querySelectorAll(`.cn-linea[data-linea="${acorde.linea}"] b[data-acorde]`)[acorde.k] : null;
  if (antes === (b || null)) return;
  antes?.classList.remove("suena");
  b?.classList.add("suena");
}

// Marca la línea que se canta. Devuelve el elemento si cambió, o null.
export function marcarLinea(caja, i) {
  const antes = caja.querySelector(".cn-linea.actual");
  const p = i >= 0 ? caja.querySelector(`.cn-linea[data-linea="${i}"]`) : null;
  if (antes === p) return null;
  antes?.classList.remove("actual");
  p?.classList.add("actual");
  return p;
}
