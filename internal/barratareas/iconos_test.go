package barratareas

import "testing"

func TestDibujar(t *testing.T) {
	const lado = 16
	alfa := func(pix []byte, x, y int) byte { return pix[(y*lado+x)*4+3] }
	r := dibujar("reproducir", lado, 255)
	if alfa(r, 7, 8) != 255 || alfa(r, 0, 0) != 0 || alfa(r, 15, 2) != 0 {
		t.Fatal("el triángulo de reproducir no quedó en su lugar")
	}
	p := dibujar("pausa", lado, 0)
	if alfa(p, 5, 8) == 0 || alfa(p, 8, 8) != 0 || alfa(p, 10, 8) == 0 || p[0] != 0 {
		t.Fatal("la pausa son dos barras con un espacio al medio")
	}
	for f := range figuras {
		if len(dibujar(f, 20, 0)) != 20*20*4 {
			t.Fatalf("%s: tamaño", f)
		}
	}
}
