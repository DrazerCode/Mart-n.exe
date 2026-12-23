package acordes

import (
	"math"
	"math/rand"
	"testing"
)

// cuerdas sintetiza acordes con armónicos, bajo y algo de ruido.
func cuerdas(fs int, la float64, dur float64, acordes [][]int) []float64 {
	r := rand.New(rand.NewSource(1))
	var x []float64
	for _, notas := range acordes {
		n := int(dur * float64(fs))
		for i := 0; i < n; i++ {
			t := float64(i) / float64(fs)
			v := 0.0
			for _, m := range notas {
				f := la * math.Pow(2, float64(m-69)/12)
				for h := 1; h <= 8; h++ {
					v += math.Pow(0.6, float64(h-1)) * math.Sin(2*math.Pi*f*float64(h)*t+float64(m*h))
				}
			}
			x = append(x, (v*math.Exp(-t)+0.3*(r.Float64()-0.5))/12)
		}
	}
	return x
}

func analizar(fs int, x []float64) Resultado {
	a := Nuevo(fs)
	for _, v := range x {
		a.Agregar(v)
	}
	return a.Terminar()
}

var (
	lam = []int{45, 57, 60, 64}
	fa  = []int{41, 57, 60, 65}
	do  = []int{36, 55, 60, 64}
	sol = []int{43, 55, 59, 62}
)

func TestProgresion(t *testing.T) {
	for _, caso := range []struct {
		fs int
		la float64
	}{{44100, 440}, {48000, 432}, {22050, 449}} {
		x := cuerdas(caso.fs, caso.la, 2, [][]int{lam, fa, do, sol, lam, fa, do, sol, lam})
		r := analizar(caso.fs, x)
		espera := []string{"Am", "F", "C", "G", "Am", "F", "C", "G", "Am"}
		if len(r.Tramos) != len(espera) {
			t.Fatalf("%v: tramos %v", caso, r.Tramos)
		}
		for i, e := range espera {
			if r.Tramos[i].Acorde != e || math.Abs(r.Tramos[i].T-float64(i*2)) > 0.4 {
				t.Errorf("%v: tramo %d = %v, esperaba %s en %d", caso, i, r.Tramos[i], e, i*2)
			}
		}
		if r.Tono != "Am" {
			t.Errorf("%v: tono %q", caso, r.Tono)
		}
	}
}

func TestSinAcordes(t *testing.T) {
	r := rand.New(rand.NewSource(2))
	x := make([]float64, 44100*8)
	for i := range x {
		x[i] = r.Float64() - 0.5
	}
	for _, tr := range analizar(44100, x).Tramos {
		if tr.Acorde != "" {
			t.Errorf("en puro ruido apareció %v", tr)
		}
	}
	for _, x := range [][]float64{nil, make([]float64, 100), make([]float64, 44100*3)} {
		if r := analizar(44100, x); r.Tono != "" || len(r.Tramos) > 1 {
			t.Errorf("silencio: %+v", r)
		}
	}
}

func TestNombres(t *testing.T) {
	if n := nombre(10, false, 5, false); n != "B♭" {
		t.Error(n)
	}
	if n := nombre(6, true, 2, false); n != "F♯m" {
		t.Error(n)
	}
}
