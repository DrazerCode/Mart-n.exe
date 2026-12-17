package salidas

import "testing"

func TestRelojes(t *testing.T) {
	ntp := ntpAhora()
	c := ntpACuadro(ntp)
	// ida y vuelta: menos de un cuadro de diferencia (≈ 23 µs)
	if d := int64(cuadroANTP(c)>>16) - int64(ntp>>16); d > 2 || d < -2 {
		t.Errorf("diferencia %d", d)
	}
}

func TestCampana(t *testing.T) {
	leer := campana()
	b := make([]int16, CuadrosPorPaquete*2)
	total, maximo := 0, int16(0)
	for {
		n := leer(b)
		if n == 0 {
			break
		}
		for _, v := range b[:n] {
			if v > maximo {
				maximo = v
			}
		}
		total += n / 2
	}
	if total != int(1.2*frecuencia) || maximo < 5000 {
		t.Errorf("%d cuadros, máximo %d", total, maximo)
	}
}
