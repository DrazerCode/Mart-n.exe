// continuar.js: elige el disco con que seguir cuando se acaba la cola («Seguir sonando»).
//
// Prefiere un disco del mismo género que el último que sonó (para que el cambio no sea
// brusco), pero de otro artista si se puede, y nunca uno que ya esté en la cola o que
// haya sonado hace poco. Si no queda ninguno así, cualquier otro disco.
// desdeDonde: al retomar un disco, en qué canción partir.
// Sin pantalla ni Go: se prueba con node --test (continuar.test.js).

// discos: [{ id, artista, genero, canciones }] · ultima: canción que termina la cola
// evitar: Set de ids de disco a no repetir · azar: función 0..1 (Math.random)
export function elegirDisco(discos, ultima, evitar = new Set(), azar = Math.random) {
  const libres = discos.filter((d) => d.canciones > 0 && !evitar.has(d.id) && d.id !== ultima?.discoId);
  if (!libres.length) return null;
  const mismo = (a, b) => (a || "").trim().toLowerCase() === (b || "").trim().toLowerCase();
  const genero = ultima?.genero;
  const candidatos = [
    libres.filter((d) => genero && mismo(d.genero, genero) && !mismo(d.artista, ultima.artista)),
    libres.filter((d) => genero && mismo(d.genero, genero)),
    libres,
  ].find((l) => l.length);
  return candidatos[Math.floor(azar() * candidatos.length)];
}

// La que venía después de la última escuchada; si esa era la última del disco, ella misma.
export function desdeDonde(canciones, ultima) {
  const i = canciones.findIndex((c) => c.id === ultima);
  return Math.max(0, Math.min(i + 1, canciones.length - 1));
}
