// lista-youtube.js: qué se dice y qué viene marcado al elegir los videos de una lista de YouTube
// (paginas/agregar-lista.js). Lógica pura: se prueba con node --test.

// Lo que ya se tiene viene desmarcado. Una que solo se llama igual (otro artista, otra versión) no.
export const vieneElegido = (v) => !v.enCola && !v.agregado && !v.parecida?.misma;

export function notaDe(v) {
  if (v.enCola) return "Ya está en la cola";
  if (v.agregado || v.parecida?.misma) return "Ya está en tu Colección";
  const p = v.parecida;
  return p ? `Ya tienes «${p.titulo}»${p.artista ? ` de ${p.artista}` : ""}` : "";
}

// «Canal · 120 videos · se muestran los primeros 50 · 3 no disponibles»
export function resumenLista(l) {
  const vistos = l.videos.length + l.faltan;
  const total = Math.max(l.total, vistos);
  return [
    l.canal,
    `${total} ${total === 1 ? "video" : "videos"}`,
    total > vistos ? `se muestran los primeros ${vistos}` : "",
    l.faltan ? `${l.faltan} no ${l.faltan === 1 ? "disponible" : "disponibles"}` : "",
  ].filter(Boolean).join(" · ");
}
