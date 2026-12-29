package app

import (
	"os"
	"path/filepath"
	"strings"
)

// Ventana de novedades (0.10.12): Go solo recuerda, en version-vista.txt de la carpeta de
// datos, la última versión cuyas novedades se vieron. Qué cambió en cada una y cómo se
// muestra está en frontend/js/novedades/.

const (
	archivoVersionVista = "version-vista.txt"
	// La última versión sin ventana de novedades: quien ya usaba la app viene de ahí o de antes.
	sinVentana = "0.10.11"
)

// prepararNovedades se llama antes de que se cree la base: si todavía no hay, la app es
// nueva y no hay nada que contar.
func (s *Servicio) prepararNovedades(carpetaDatos string) {
	s.archivoVista = filepath.Join(carpetaDatos, archivoVersionVista)
	if b, err := os.ReadFile(s.archivoVista); err == nil && strings.TrimSpace(string(b)) != "" {
		s.vista = strings.TrimSpace(string(b))
		return
	}
	if _, err := os.Stat(filepath.Join(carpetaDatos, "martin.db")); err == nil {
		s.vista = sinVentana
		return
	}
	s.NovedadesVistas()
}

// NovedadesDesde devuelve la última versión cuyas novedades ya se vieron.
func (s *Servicio) NovedadesDesde() string {
	s.mu.Lock()
	defer s.mu.Unlock()
	return s.vista
}

// NovedadesVistas anota que ya se vieron las de esta versión.
func (s *Servicio) NovedadesVistas() error {
	s.mu.Lock()
	defer s.mu.Unlock()
	s.vista = versionNum
	return os.WriteFile(s.archivoVista, []byte(versionNum+"\n"), 0o644)
}
