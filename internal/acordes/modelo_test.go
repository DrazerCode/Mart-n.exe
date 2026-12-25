package acordes

import (
	"math"
	"math/rand"
	"testing"
)

// La versión en ensamblador tiene que dar lo mismo que la cuenta escrita en Go.
func TestSumar4(t *testing.T) {
	r := rand.New(rand.NewSource(1))
	azar := func(n int) []float32 {
		x := make([]float32, n)
		for i := range x {
			x[i] = r.Float32()*2 - 1
		}
		return x
	}
	for n := 0; n < 40; n++ {
		y, p, q, s, u := azar(n+1), azar(n+3), azar(n+3), azar(n+3), azar(n+3)
		espera := append([]float32{}, y...)
		for i := 0; i < n; i++ {
			espera[i] += 0.5*p[i] - 2*q[i] + 3*s[i] + 0.25*u[i]
		}
		sumar4(y[:n], 0.5, -2, 3, 0.25, p, q, s, u)
		for i := range y { // y[n] no se debe tocar
			if math.Abs(float64(y[i]-espera[i])) > 1e-5 {
				t.Fatalf("n=%d, i=%d: %v, se esperaba %v", n, i, y[i], espera[i])
			}
		}
	}
}

func TestDeMedia(t *testing.T) {
	for h, v := range map[uint16]float32{0: 0, 0x3C00: 1, 0xC000: -2, 0x3555: 0.33325195, 1: 1.0 / (1 << 24)} {
		if x := deMedia(h); x != v {
			t.Errorf("%#x: %v, se esperaba %v", h, x, v)
		}
	}
}

// El espectro marca la nota que suena, a cualquier frecuencia de muestreo.
func TestEspectro(t *testing.T) {
	for _, fs := range []int{8000, 22050, 44100, 48000, 96000} {
		a := Nuevo(fs)
		for i := 0; i < 3*fs; i++ {
			a.Agregar(math.Sin(2 * math.Pi * 440 * float64(i) / float64(fs)))
		}
		a.entrada.vaciar()
		c, _ := a.esp.terminar()
		if n := 33; len(c) != n { // 3 s
			t.Errorf("%d Hz: %d cuadros, se esperaban %d", fs, len(c), n)
		}
		mejor := 0
		for i, v := range c[len(c)/2] {
			if v > c[len(c)/2][mejor] {
				mejor = i
			}
		}
		if mejor != 90 { // La4 está 45 semitonos sobre Do1
			t.Errorf("%d Hz: suena la casilla %d", fs, mejor)
		}
	}
}
