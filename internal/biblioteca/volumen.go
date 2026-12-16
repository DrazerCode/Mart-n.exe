package biblioteca

// Unidades (discos, USB, tarjetas).
//
// Una carpeta se guarda como "número de serie de la unidad + ruta dentro de ella".
// Si el USB era E: y vuelve como F:, se reconoce por su número de serie.
// En Linux el número de serie queda vacío y se usa la ruta completa.

// ubicacion describe dónde está una carpeta.
type ubicacion struct {
	volumen string // número de serie ("" si no aplica)
	ruta    string // ruta dentro de la unidad (o completa si volumen = "")
}
