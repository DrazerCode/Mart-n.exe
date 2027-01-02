package musica

import (
	"os"
	"path/filepath"
	"testing"
)

func TestAfiche(t *testing.T) {
	png := []byte("\x89PNG\r\n\x1a\nresto")
	if !esPNG(png) || esPNG([]byte("GIF89a")) || esPNG(nil) {
		t.Fatal("no distingue un PNG")
	}
	if _, err := (&Servicio{}).GuardarAfiche("x", []byte("no")); err != errAfiche {
		t.Fatalf("debía rechazarlo antes de preguntar: %v", err)
	}
	dir := t.TempDir()
	for escrita, queda := range map[string]string{"Mi 2026": "Mi 2026.png", "otro.PNG": "otro.PNG"} {
		ruta, err := escribirAfiche(filepath.Join(dir, escrita), png)
		if err != nil || filepath.Base(ruta) != queda {
			t.Errorf("%s: %q %v", escrita, ruta, err)
		}
		if datos, _ := os.ReadFile(ruta); string(datos) != string(png) {
			t.Errorf("%s: no quedó igual", escrita)
		}
	}
}
