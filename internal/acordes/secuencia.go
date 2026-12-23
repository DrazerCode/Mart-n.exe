package acordes

import "math"

// Estados: 0–11 mayores (Do, Do♯…), 12–23 menores, 24 sin acorde.
const (
	sinAcorde = 24
	estados   = 25
)

// Perillas del reconocimiento, ajustadas con canciones reales.
const (
	pesoBajo    = 0.32 // cuánto ayuda que el bajo toque la raíz
	pesoAjeno   = 0.10 // cuánto resta lo que suena fuera del acorde
	pisoSin     = 0.57 // puntaje de «sin acorde»
	costoCambio = 2.6  // cuánto cuesta cambiar de acorde (en puntaje acumulado)
	masDelTono  = 0.05 // ventaja de los acordes del tono
)

// puntuar: qué tan bien calza cada acorde en cada cuadro.
func puntuar(agudas, graves [][12]float64) [][estados]float64 {
	r := make([][estados]float64, len(agudas))
	for t := range agudas {
		c, b := agudas[t], graves[t]
		total := 0.0
		for _, v := range c {
			total += v
		}
		for e := 0; e < sinAcorde; e++ {
			raiz, tercera, quinta := e%12, (e%12+4)%12, (e%12+7)%12
			if e >= 12 {
				tercera = (raiz + 3) % 12
			}
			dentro := c[raiz] + c[tercera] + c[quinta]
			r[t][e] = dentro/math.Sqrt(3) + pesoBajo*(b[raiz]+0.35*b[quinta]+0.25*b[tercera]) - pesoAjeno*(total-dentro)
		}
		r[t][sinAcorde] = pisoSin
	}
	return r
}

// viterbi elige la secuencia con más puntaje, descontando cada cambio.
func viterbi(p [][estados]float64, ventaja *[estados]float64) []int {
	if len(p) == 0 {
		return nil
	}
	var v [estados]float64
	atras := make([][estados]uint8, len(p))
	for t := range p {
		mejor := 0
		for e := range v {
			if v[e] > v[mejor] {
				mejor = e
			}
		}
		antes := v
		for e := range v {
			desde := e
			if antes[mejor]-costoCambio > antes[e] {
				desde = mejor
			}
			atras[t][e] = uint8(desde)
			v[e] = antes[desde] + p[t][e]
			if desde != e {
				v[e] -= costoCambio
			}
			if ventaja != nil {
				v[e] += ventaja[e]
			}
		}
	}
	e := 0
	for k := range v {
		if v[k] > v[e] {
			e = k
		}
	}
	camino := make([]int, len(p))
	for t := len(p) - 1; t >= 0; t-- {
		camino[t] = e
		e = int(atras[t][e])
	}
	return camino
}

// Acordes de cada tono, contados desde su raíz, con cuánto pesan.
var (
	delMayor = map[int]float64{0: 1, 5: .8, 7: .8, 12 + 9: .7, 12 + 2: .5, 12 + 4: .4, 10: .2}
	delMenor = map[int]float64{12: 1, 12 + 5: .7, 12 + 7: .5, 3: .6, 8: .7, 10: .7, 7: .5}
)

func acordesDelTono(raiz int, menor bool) *[estados]float64 {
	var r [estados]float64
	grados := delMayor
	if menor {
		grados = delMenor
	}
	for g, p := range grados {
		e := (raiz + g%12) % 12
		if g >= 12 {
			e += 12
		}
		r[e] = p
	}
	return &r
}

func ventajas(raiz int, menor bool) *[estados]float64 {
	r := acordesDelTono(raiz, menor)
	for e, p := range r {
		if p > 0 {
			r[e] = masDelTono
		}
	}
	return r
}

// tonoDe busca el tono que mejor explica los acordes, según cuánto dura cada uno.
func tonoDe(camino []int) (raiz int, menor, ok bool) {
	var dura [estados]float64
	total := 0.0
	ultimo := -1
	for _, e := range camino {
		if e < sinAcorde {
			dura[e]++
			total++
			ultimo = e
		}
	}
	if total == 0 {
		return 0, false, false
	}
	mejor := -1.0
	for k := 0; k < 24; k++ {
		s := 0.0
		for e, p := range acordesDelTono(k%12, k >= 12) {
			s += p * dura[e]
		}
		s /= total
		if k == ultimo { // muchas canciones terminan en su tono
			s += 0.05
		}
		if s > mejor {
			mejor, raiz, menor = s, k%12, k >= 12
		}
	}
	return raiz, menor, true
}

var (
	conSostenidos = [12]string{"C", "C♯", "D", "D♯", "E", "F", "F♯", "G", "G♯", "A", "A♯", "B"}
	conBemoles    = [12]string{"C", "D♭", "D", "E♭", "E", "F", "G♭", "G", "A♭", "A", "B♭", "B"}
)

// nombre escribe un acorde como se usa en ese tono: B♭ en Fa mayor, A♯ en Si mayor.
func nombre(raiz int, menor bool, tono int, tonoMenor bool) string {
	mayor := tono
	if tonoMenor {
		mayor = (tono + 3) % 12
	}
	nombres := conSostenidos
	switch mayor {
	case 5, 10, 3, 8, 1: // Fa, Si♭, Mi♭, La♭, Re♭
		nombres = conBemoles
	}
	if menor {
		return nombres[raiz] + "m"
	}
	return nombres[raiz]
}
