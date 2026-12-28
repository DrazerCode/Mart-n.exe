package app

import (
	"os"
	"path/filepath"
	"testing"
)

func TestNovedades(t *testing.T) {
	desde := func(carpeta string) string {
		s := &Servicio{}
		s.prepararNovedades(carpeta)
		return s.NovedadesDesde()
	}
	// Instalación nueva: nada que mostrar, tampoco la segunda vez (cuando ya hay base).
	nueva := t.TempDir()
	if v := desde(nueva); v != versionNum {
		t.Errorf("instalación nueva: %s", v)
	}
	os.WriteFile(filepath.Join(nueva, "martin.db"), nil, 0o644)
	if v := desde(nueva); v != versionNum {
		t.Errorf("segunda vez: %s", v)
	}
	// Quien ya usaba la app antes de que existiera la ventana.
	antigua := t.TempDir()
	os.WriteFile(filepath.Join(antigua, "martin.db"), nil, 0o644)
	if v := desde(antigua); v != sinVentana {
		t.Errorf("al actualizar: %s", v)
	}
	if v := desde(antigua); v != sinVentana {
		t.Errorf("si no se cerró la ventana, tiene que volver a salir: %s", v)
	}
	s := &Servicio{}
	s.prepararNovedades(antigua)
	if err := s.NovedadesVistas(); err != nil {
		t.Fatal(err)
	}
	if v := desde(antigua); v != versionNum {
		t.Errorf("ya vistas: %s", v)
	}
}
