package acordes

import "math"

// Ubicar (0.10.4): los acordes ya se saben, por ejemplo los que Martin pegó de una página, y
// falta saber cuándo suena cada uno. Es más fácil que adivinarlos: el modelo solo tiene que
// decidir en qué momento se pasa de uno al siguiente.
//
// Las hojas de internet no son perfectas. Por eso se puede saltar un acorde que no suena, y
// «esperar» mientras suena algo que la hoja no trae (una introducción, un solo).

// Buscado es un acorde de la hoja. Desde y Hasta son los segundos entre los que tiene que
// empezar, si se sabe por la letra (Hasta 0 = no se sabe).
type Buscado struct {
	Raiz    int     `json:"raiz"`    // 0 = Do … 11 = Si
	Familia string  `json:"familia"` // "M", "m", "sus", "dim", "aug", o "5" si no dice mayor ni menor
	Desde   float64 `json:"desde"`
	Hasta   float64 `json:"hasta"`
}

const (
	costoSalto  = 6.0  // saltarse un acorde de la hoja
	costoEspera = 5.0  // empezar a esperar
	pisoEspera  = -3.5 // lo que cuesta cada cuadro de espera
	pisoAcorde  = -7.0 // lo peor que le puede ir a un acorde en un cuadro
)

// deFamilia: qué tipos del modelo cuentan como cada familia.
var deFamilia = map[string][]int{
	"M": {1, 5, 8, 9}, "m": {0, 4, 6, 7}, "dim": {2, 10, 11}, "aug": {3},
	"sus": {12, 13, 1, 0}, // el modelo suele oír un suspendido como mayor o menor
	"5":   {1, 0},
}

// Escuchada es una canción que ya pasó por el modelo: sirve para detectar sus acordes y para
// ubicar otros, sin volver a escucharla.
type Escuchada struct {
	p     [][]float32
	nivel []float32
}

// puntajes de cada acorde buscado (columnas) en cada cuadro (filas), subiendo `tono` semitonos.
func (e *Escuchada) puntajes(b []Buscado, tono, paso int) [][]float32 {
	// Primero cada raíz y familia una vez: una canción repite pocas.
	type clave struct {
		raiz    int
		familia string
	}
	columnas := map[clave][]float32{}
	n := (len(e.p) + paso - 1) / paso
	for _, x := range b {
		k := clave{((x.Raiz+tono)%12 + 12) % 12, x.Familia}
		if columnas[k] != nil {
			continue
		}
		ts := deFamilia[x.Familia]
		if ts == nil {
			ts = deFamilia["5"]
		}
		c := make([]float32, n)
		for t := range c {
			suma := 0.0
			for _, tp := range ts {
				suma += math.Exp(float64(e.p[t*paso][k.raiz*len(tipos)+tp]))
			}
			c[t] = float32(math.Max(math.Log(suma+1e-12), pisoAcorde))
		}
		columnas[k] = c
	}
	r := make([][]float32, len(b))
	for i, x := range b {
		r[i] = columnas[clave{((x.Raiz+tono)%12 + 12) % 12, x.Familia}]
	}
	return r
}

// Ubicar devuelve el segundo en que empieza cada acorde (−1 si no se encontró) y qué tan bien
// calza la hoja con la canción (0 = perfecto; mientras más negativo, peor).
func (e *Escuchada) Ubicar(b []Buscado) ([]float64, float64) {
	camino, puntaje := e.recorrer(b, 0, 1)
	r := make([]float64, len(b))
	for i := range r {
		r[i] = -1
	}
	for t, i := range camino {
		if i >= 0 && r[i] < 0 {
			r[i] = math.Round(float64(t*salto)/frecuencia*100) / 100
		}
	}
	return r, puntaje
}

// Tono dice cuántos semitonos (0 a 11) hay que subir la hoja para que calce con la canción, y
// qué tan bien calza así.
func (e *Escuchada) Tono(b []Buscado) (int, float64) {
	mejor, puntaje := 0, math.Inf(-1)
	for k := 0; k < 12; k++ {
		if _, p := e.recorrer(b, k, 3); p > puntaje { // con uno de cada tres cuadros basta
			mejor, puntaje = k, p
		}
	}
	return mejor, puntaje
}

// recorrer busca el mejor camino por la hoja (Viterbi). En cada cuadro se está en un acorde i, o
// esperando antes del acorde i. Devuelve el acorde de cada cuadro (−1 = esperando).
func (e *Escuchada) recorrer(b []Buscado, tono, paso int) ([]int, float64) {
	n := len(b)
	if n == 0 || len(e.p) == 0 {
		return nil, math.Inf(-1)
	}
	x := e.puntajes(b, tono, paso)
	cuadros := len(x[0])
	const nunca = -1e9
	v, f := make([]float64, n), make([]float64, n+1) // en el acorde i; esperando antes del i
	nv, nf := make([]float64, n), make([]float64, n+1)
	for i := range v {
		v[i], f[i+1] = -costoSalto*float64(i), nunca
	}
	deAcorde := make([]uint8, cuadros*n) // cuántos acordes se avanzó (0 a 3), o 4 = venía esperando
	deEspera := make([]bool, cuadros*(n+1))
	for t := 0; t < cuadros; t++ {
		seg := float64(t*paso*salto) / frecuencia
		for i := range nv {
			mejor, de := v[i], uint8(0)
			for k := 1; k <= 3 && k <= i; k++ {
				if y := v[i-k] - costoSalto*float64(k-1); y > mejor {
					mejor, de = y, uint8(k)
				}
			}
			if f[i] > mejor {
				mejor, de = f[i], 4
			}
			y := float64(x[i][t])
			if b[i].Hasta > 0 && (seg < b[i].Desde || seg > b[i].Hasta) {
				y -= 10
			}
			nv[i], deAcorde[t*n+i] = mejor+y, de
		}
		espera := math.Max(float64(e.p[t*paso][ninguno]), pisoEspera)
		for i := range nf {
			nf[i] = f[i]
			if i > 0 && v[i-1]-costoEspera > f[i] {
				nf[i], deEspera[t*(n+1)+i] = v[i-1]-costoEspera, true
			}
			nf[i] += espera
		}
		v, nv, f, nf = nv, v, nf, f
	}
	i, esperando, mejor := 0, false, math.Inf(-1)
	for k := range f { // terminar antes del último acorde también cuesta
		if k < n {
			if y := v[k] - costoSalto*float64(n-1-k); y > mejor {
				i, esperando, mejor = k, false, y
			}
		}
		if y := f[k] - costoSalto*float64(n-k); y > mejor {
			i, esperando, mejor = k, true, y
		}
	}
	camino := make([]int, cuadros)
	for t := cuadros - 1; t >= 0; t-- {
		if esperando {
			camino[t] = -1
			if deEspera[t*(n+1)+i] {
				i, esperando = i-1, false
			}
			continue
		}
		camino[t] = i
		if de := deAcorde[t*n+i]; de == 4 {
			esperando = true
		} else {
			i -= int(de)
		}
	}
	return camino, mejor / float64(cuadros)
}
