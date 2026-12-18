package metadatos

import (
	"context"
	"os"
	"testing"
)

// Descarga el agrandador real (~45 MB) y agranda una imagen: solo con PROBAR_IA=1
// (y una tarjeta de video con Vulkan, o mesa-vulkan-drivers en Linux).
func TestAgrandarDeVerdad(t *testing.T) {
	if os.Getenv("PROBAR_IA") == "" {
		t.Skip("PROBAR_IA=1 para probar con el agrandador real")
	}
	dir := t.TempDir()
	prog, err := PrepararAgrandador(context.Background(), dir)
	if err != nil {
		t.Fatal(err)
	}
	// La segunda vez no descarga.
	if p2, err := PrepararAgrandador(context.Background(), dir); err != nil || p2 != prog {
		t.Fatal(err)
	}
	grande, err := Agrandar(context.Background(), prog, imagenPrueba(t, 64))
	if err != nil {
		t.Fatal(err)
	}
	if an, al, ok := ladoMenor(grande); !ok || an != 256 || al != 256 {
		t.Errorf("salió %dx%d", an, al)
	}
}
