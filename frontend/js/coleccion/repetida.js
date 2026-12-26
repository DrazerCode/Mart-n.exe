// repetida.js: ¿ya hay una canción con ese título y artista? Sin fijarse en tildes ni mayúsculas.
const plano = (s) => String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();

export const yaEsta = (canciones, a) => canciones.some((c) => plano(c.titulo) === plano(a.titulo) && plano(c.artista) === plano(a.artista));
