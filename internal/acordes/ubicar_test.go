package acordes

import (
	"math"
	"testing"
)

func buscados(nombres ...string) (b []Buscado) {
	raices := map[byte]int{'C': 0, 'D': 2, 'E': 4, 'F': 5, 'G': 7, 'A': 9, 'B': 11}
	for _, n := range nombres {
		x := Buscado{Raiz: raices[n[0]], Familia: "M"}
		if len(n) > 1 {
			x.Familia = "m"
		}
		b = append(b, x)
	}
	return b
}

func TestUbicar(t *testing.T) {
	a := Nuevo(22050)
	for _, v := range cuerdas(22050, 440, 3, [][]int{sol, lam, fa, do, sol, lam}) { // el Sol del principio no está en la hoja
		a.Agregar(v)
	}
	e := a.Escuchar()
	cerca := func(nombre string, r []float64, espera ...float64) {
		t.Helper()
		for i, s := range espera {
			if s < 0 != (r[i] < 0) || s >= 0 && math.Abs(r[i]-s) > 0.5 {
				t.Errorf("%s: %v, se esperaba %v", nombre, r, espera)
				return
			}
		}
	}
	r, bien := e.Ubicar(buscados("Am", "F", "C", "G", "Am"))
	cerca("con introducción", r, 3, 6, 9, 12, 15)
	// Un acorde de más se salta.
	r, _ = e.Ubicar(buscados("Am", "F", "E", "C", "G", "Am"))
	cerca("con uno de más", r, 3, 6, -1, 9, 12, 15)
	// En otro tono: la hoja viene dos semitonos abajo.
	otro := buscados("Gm", "D", "B", "F", "Gm") // Gm E♭ B♭ F Gm
	otro[1].Raiz, otro[2].Raiz = 3, 10
	if k, p := e.Tono(otro); k != 2 || p < bien-0.5 {
		t.Errorf("tono: %d (%.2f), se esperaba 2 (cerca de %.2f)", k, p, bien)
	}
	// Los límites que da la letra mandan.
	b := buscados("Am", "F", "C", "G", "Am")
	b[4].Desde, b[4].Hasta = 14, 18
	r, _ = e.Ubicar(b)
	cerca("con la letra", r, 3, 6, 9, 12, 15)
	if r, _ := e.Ubicar(nil); len(r) != 0 {
		t.Error(r)
	}
	if r, _ := (&Escuchada{}).Ubicar(b); len(r) != 5 || r[0] != -1 {
		t.Error(r)
	}
}
