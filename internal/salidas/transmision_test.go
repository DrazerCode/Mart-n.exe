package salidas

import "testing"

// El colchón: silencio hasta juntar 0,3 s; luego entrega en orden; si se vacía, vuelve a esperar.
func TestColchon(t *testing.T) {
	tr := &Transmision{fin: make(chan struct{}), llenando: true}
	paquete := make([]int16, CuadrosPorPaquete*2)
	poco := make([]int16, 500)
	for i := range poco {
		poco[i] = 7
	}
	tr.Escribir(poco)
	if n := tr.leer(paquete); n != len(paquete) || paquete[0] != 0 {
		t.Fatalf("con poco debía dar silencio: n=%d v=%d", n, paquete[0])
	}
	mucho := make([]int16, colchonMin*2)
	for i := range mucho {
		mucho[i] = 9
	}
	tr.Escribir(mucho)
	if tr.leer(paquete); paquete[0] != 7 || paquete[len(paquete)-1] != 9 {
		t.Fatalf("debía sacar en orden: %d … %d", paquete[0], paquete[len(paquete)-1])
	}
	// Más de 1 s acumulado: se bota lo viejo y quedan ~0,3 s.
	tr.Escribir(make([]int16, colchonMax*2+10))
	if len(tr.colchon) > colchonMin*2 {
		t.Fatalf("el colchón no se recortó: %d", len(tr.colchon))
	}
}
