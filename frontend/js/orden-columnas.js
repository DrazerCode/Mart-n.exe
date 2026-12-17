// orden-columnas.js: encabezados de columna que ordenan la lista (norma de Martin
// para TODAS las tablas de la app). Ciclo de 3 toques en el mismo encabezado:
//   1º  verde, negrita, ↑  → de menor a mayor
//   2º  rojo, ↓            → de mayor a menor
//   3º  vuelve al orden original (sin color ni flecha)
// Solo una columna activa a la vez. Al cambiar de contexto (otro disco) se dibuja
// de nuevo y queda sin orden.
//
// Uso:
//   const orden = crearOrden(filas, { pista: (c) => c.pista, titulo: (c) => c.titulo });
//   orden.encabezado("titulo", "Canción")   → HTML del botón
//   orden.filas()                           → las filas en el orden actual
//   orden.activar(raiz, alCambiar)          → conecta los clics
//   orden.activa()                          → la columna activa (null = orden original)

const comparar = new Intl.Collator("es", { numeric: true, sensitivity: "base" }).compare;

export function crearOrden(filas, claves) {
  let columna = null;
  let sentido = 0; // 0 = original, 1 = ascendente, -1 = descendente

  return {
    activa: () => columna,
    // Para dibujar la tabla de nuevo (datos nuevos) sin perder la columna elegida.
    estado: () => ({ columna, sentido }),
    ponerEstado(e) { ({ columna, sentido } = e); },
    filas() {
      if (!columna) return filas;
      const valor = claves[columna];
      return filas
        .map((f, i) => ({ f, i }))
        .sort((a, b) => {
          const va = valor(a.f), vb = valor(b.f);
          const r = typeof va === "number" && typeof vb === "number" ? va - vb : comparar(String(va), String(vb));
          return r * sentido || a.i - b.i;
        })
        .map((x) => x.f);
    },
    encabezado(clave, nombre, clase = "") {
      const activo = columna === clave;
      const estado = !activo ? "" : sentido === 1 ? "asc" : "desc";
      const flecha = !activo ? "" : sentido === 1 ? " ↑" : " ↓";
      const aria = !activo ? "none" : sentido === 1 ? "ascending" : "descending";
      return `<button class="col-orden ${estado} ${clase}" data-orden="${clave}" aria-sort="${aria}">${nombre}${flecha}</button>`;
    },
    activar(raiz, alCambiar) {
      raiz.querySelectorAll("[data-orden]").forEach((b) => {
        b.onclick = () => {
          const clave = b.dataset.orden;
          if (columna !== clave) { columna = clave; sentido = 1; }
          else if (sentido === 1) sentido = -1;
          else { columna = null; sentido = 0; }
          alCambiar();
        };
      });
    },
  };
}
