package acordes

// tipos de acorde, en el orden del modelo. Los nombres son los de la app (ensayo/acordes.js).
var tipos = [14]struct {
	nombre  string
	familia int     // para calcular el tono: 0 mayor, 1 menor, 2 otra
	empuje  float32 // ver secuencia
}{
	{"m", 1, 0}, {"", 0, 0}, {"dim", 2, .5}, {"aug", 2, .5}, {"m6", 1, .5}, {"6", 0, .5}, {"m7", 1, 1},
	{"m(maj7)", 1, .5}, {"maj7", 0, 1}, {"7", 0, 1}, {"dim7", 2, .5}, {"m7♭5", 2, .5}, {"sus2", 2, 1}, {"sus4", 2, 1},
}

// Estados: nota × 14 + tipo, y después «otro» y «ninguno», que se muestran igual.
const (
	sinAcorde   = 14 * 12
	ninguno     = sinAcorde + 1
	costoCambio = 4 // cuánto más probable debe ser otro acorde para cambiar (en logaritmo, sumado en el tiempo)
)

// callar: donde no suena nada, no hay acorde, diga lo que diga el modelo.
func callar(p [][]float32, nivel []float32) {
	maximo := float32(0)
	for _, n := range nivel {
		maximo = max(maximo, n)
	}
	for t := range p {
		if nivel[t] <= maximo*1e-5 {
			for e := range p[t] {
				p[t][e] = -20
			}
			p[t][ninguno] = 0
		}
	}
}

// secuencia elige la más probable, descontando cada cambio (algoritmo de Viterbi). El modelo es
// cauto y casi siempre elige el acorde simple: `empuje` compensa eso. Con 1 encuentra más
// acordes complejos; más alto, empieza a inventarlos.
func secuencia(p [][]float32) []int {
	var v, antes [clases]float32
	atras := make([][clases]uint8, len(p))
	for t := range p {
		mejor := 0
		for e := range v {
			if v[e] > v[mejor] {
				mejor = e
			}
		}
		antes = v
		for e := range v {
			desde := e
			if t > 0 && antes[mejor]-costoCambio > antes[e] {
				desde = mejor
			}
			atras[t][e] = uint8(desde)
			v[e] = antes[desde] + p[t][e]
			if desde != e {
				v[e] -= costoCambio
			}
			if e < sinAcorde {
				v[e] += tipos[e%len(tipos)].empuje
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

// ---------- El tono ----------

// Acordes de cada tono, contados desde su raíz, con cuánto pesan (12 + n = menor).
var (
	delMayor = map[int]float64{0: 1, 5: .8, 7: .8, 12 + 9: .7, 12 + 2: .5, 12 + 4: .4, 10: .2}
	delMenor = map[int]float64{12: 1, 12 + 5: .7, 12 + 7: .5, 3: .6, 8: .7, 10: .7, 7: .5}
)

// tonoDe busca el tono que mejor explica los acordes, según cuánto dura cada uno. Los que no
// son ni mayores ni menores no cuentan.
func tonoDe(camino []int) (raiz int, menor, ok bool) {
	var dura [24]float64
	total := 0.0
	ultimo := -1
	for _, e := range camino {
		if e >= sinAcorde || tipos[e%len(tipos)].familia > 1 {
			continue
		}
		ultimo = tipos[e%len(tipos)].familia*12 + e/len(tipos)
		dura[ultimo]++
		total++
	}
	if total == 0 {
		return 0, false, false
	}
	mejor := -1.0
	for k := 0; k < 24; k++ {
		grados := delMayor
		if k >= 12 {
			grados = delMenor
		}
		s := 0.0
		for g, p := range grados {
			s += p * dura[g/12*12+(k+g)%12]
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

// nombreNota escribe una nota como se usa en ese tono: B♭ en Fa mayor, A♯ en Si mayor.
func nombreNota(nota, tono int, tonoMenor bool) string {
	if tonoMenor {
		tono = (tono + 3) % 12
	}
	switch tono {
	case 5, 10, 3, 8, 1: // Fa, Si♭, Mi♭, La♭, Re♭
		return conBemoles[nota]
	}
	return conSostenidos[nota]
}
