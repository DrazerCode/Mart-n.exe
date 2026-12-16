//go:build !windows

package biblioteca

import (
	"os"
	"path/filepath"
)

// En Linux (y otros) se guarda la ruta completa; los USB suelen montarse
// siempre en la misma ruta (/media/usuario/NOMBRE).
func ubicar(rutaCompleta string) (ubicacion, error) {
	return ubicacion{ruta: filepath.Clean(rutaCompleta)}, nil
}

func localizar(u ubicacion) string {
	if _, err := os.Stat(u.ruta); err != nil {
		return ""
	}
	return u.ruta
}
