package acordes

import (
	_ "embed"
	"encoding/binary"
	"math"
	"sync"
)

// BTC: un «transformer» de 8 capas. Cada capa mira la canción dos veces, una hacia el pasado y
// otra hacia el futuro, y junta las dos. Los números se guardan en 16 bits (6 MB): en las
// pruebas acierta igual que con 32. btc.bin son todos seguidos, en el orden en que los lee
// cargarModelo; las matrices van como [entrada][salida].
//
//go:embed btc.bin
var btc []byte

const (
	ventana   = 108 // cuadros que mira a la vez (10 s)
	avance    = 72  // las ventanas se pisan, y lo que se pisa se promedia
	ancho     = 128
	cabezas   = 4
	porCabeza = ancho / cabezas
	capas     = 8
	clases    = 170 // 14 tipos × 12 notas, «otro» y «ninguno»

	// Lo que el modelo espera como entrada: el logaritmo del espectro, centrado.
	mediaBTC  = -2.2279878897355596
	desvioBTC = 1.7191329394436938
)

type norma struct{ escala, corrimiento []float32 }

type direccion struct {
	antes, antes2             norma
	pregunta, clave, valor, o []float32
	conv                      [2]struct{ pesos, base []float32 }
	futuro                    bool
}

type red struct {
	entrada []float32
	capas   [capas]struct {
		dir         [2]direccion
		junta, base []float32
	}
	final        norma
	salida, base []float32
	reloj        [ventana * ancho]float32 // le dice al modelo en qué posición va cada cuadro
}

// elModelo se arma la primera vez que hace falta: ocupa 12 MB de memoria.
var elModelo = sync.OnceValue(cargarModelo)

func cargarModelo() *red {
	pos := 0
	leer := func(n int) []float32 {
		r := make([]float32, n)
		for i := range r {
			r[i] = deMedia(binary.LittleEndian.Uint16(btc[pos:]))
			pos += 2
		}
		return r
	}
	leerNorma := func() norma { return norma{leer(ancho), leer(ancho)} }
	m := &red{entrada: leer(casillas * ancho)}
	for c := range m.capas {
		for d := range m.capas[c].dir {
			x := &m.capas[c].dir[d]
			x.futuro = d == 1
			x.antes = leerNorma()
			x.pregunta, x.clave, x.valor, x.o = leer(ancho*ancho), leer(ancho*ancho), leer(ancho*ancho), leer(ancho*ancho)
			x.antes2 = leerNorma()
			for i := range x.conv {
				x.conv[i].pesos, x.conv[i].base = leer(3*ancho*ancho), leer(ancho)
			}
		}
		m.capas[c].junta, m.capas[c].base = leer(2*ancho*ancho), leer(ancho)
	}
	m.final = leerNorma()
	m.salida, m.base = leer(ancho*clases), leer(clases)
	if pos != len(btc) {
		panic("btc.bin no calza con el modelo")
	}
	for t := 0; t < ventana; t++ {
		for i := 0; i < ancho/2; i++ {
			a := float64(t) * math.Exp(-float64(i)*math.Log(1e4)/float64(ancho/2-1))
			m.reloj[t*ancho+i], m.reloj[t*ancho+ancho/2+i] = float32(math.Sin(a)), float32(math.Cos(a))
		}
	}
	return m
}

// deMedia pasa un número de 16 bits a 32.
func deMedia(h uint16) float32 {
	signo, exp, frac := uint32(h>>15)<<31, uint32(h>>10&31), uint32(h&1023)
	if exp == 0 {
		v := float32(frac) / (1 << 24)
		if signo != 0 {
			v = -v
		}
		return v
	}
	return math.Float32frombits(signo | (exp+112)<<23 | frac<<13)
}

// probabilidades de cada acorde en cada cuadro (en logaritmo).
func (m *red) probabilidades(cuadros [][]float32) [][]float32 {
	n := len(cuadros)
	r := make([][]float32, n)
	todo := make([]float32, n*clases)
	peso := make([]float32, n)
	for t := range r {
		r[t] = todo[t*clases : (t+1)*clases]
	}
	x := make([]float32, ventana*casillas)
	t := nuevoTaller()
	for desde := 0; ; desde += avance {
		clear(x) // si la canción termina antes, el resto va en 0
		for i := desde; i < min(n, desde+ventana); i++ {
			copy(x[(i-desde)*casillas:], cuadros[i])
		}
		y := m.pasar(x, t)
		for i := desde; i < min(n, desde+ventana); i++ {
			w := float32(min(i-desde+1, ventana-(i-desde))) // el centro de la ventana sabe más
			peso[i] += w
			for c, v := range y[(i-desde)*clases : (i-desde+1)*clases] {
				r[i][c] += w * v
			}
		}
		if desde+ventana >= n {
			break
		}
	}
	for i := range r {
		for c := range r[i] {
			r[i][c] /= peso[i]
		}
	}
	return r
}

// taller: la memoria de trabajo de una pasada, para no pedirla cada vez.
type taller struct {
	x, suma, norm, q, k, v, junto, a, b [ventana * ancho]float32
	kt                                  [porCabeza * ventana]float32
	atencion                            [ventana]float32
	par                                 [ventana * 2 * ancho]float32
	fuera                               [ventana * clases]float32
}

func nuevoTaller() *taller { return &taller{} }

func (m *red) pasar(entrada []float32, t *taller) []float32 {
	copy(t.x[:], m.reloj[:])
	multiplicar(t.x[:], entrada, m.entrada, casillas, ancho)
	for c := range m.capas {
		for d := range m.capas[c].dir {
			t.suma = t.x
			m.capas[c].dir[d].pasar(t)
			for f := 0; f < ventana; f++ {
				copy(t.par[f*2*ancho+d*ancho:], t.suma[f*ancho:(f+1)*ancho])
			}
		}
		for f := 0; f < ventana; f++ {
			copy(t.x[f*ancho:], m.capas[c].base)
		}
		multiplicar(t.x[:], t.par[:], m.capas[c].junta, 2*ancho, ancho)
	}
	m.final.aplicar(t.norm[:], t.x[:])
	for f := 0; f < ventana; f++ {
		copy(t.fuera[f*clases:], m.base)
	}
	multiplicar(t.fuera[:], t.norm[:], m.salida, ancho, clases)
	for f := 0; f < ventana; f++ {
		logaritmica(t.fuera[f*clases : (f+1)*clases])
	}
	return t.fuera[:]
}

// pasar suma a t.suma lo que ve esta dirección.
func (d *direccion) pasar(t *taller) {
	d.antes.aplicar(t.norm[:], t.suma[:])
	clear(t.q[:])
	clear(t.k[:])
	clear(t.v[:])
	multiplicar(t.q[:], t.norm[:], d.pregunta, ancho, ancho)
	multiplicar(t.k[:], t.norm[:], d.clave, ancho, ancho)
	multiplicar(t.v[:], t.norm[:], d.valor, ancho, ancho)
	d.atender(t)
	multiplicar(t.suma[:], t.junto[:], d.o, ancho, ancho)

	d.antes2.aplicar(t.a[:], t.suma[:])
	convolucion(t.b[:], t.a[:], d.conv[0].pesos, d.conv[0].base)
	convolucion(t.a[:], t.b[:], d.conv[1].pesos, d.conv[1].base)
	for i, v := range t.a {
		t.suma[i] += v
	}
}

// atender: cada cuadro junta información de los que le importan, entre los que puede ver
// (hasta él mismo, o desde él mismo en adelante).
func (d *direccion) atender(t *taller) {
	clear(t.junto[:])
	escala := float32(1 / math.Sqrt(porCabeza))
	for c := 0; c < cabezas; c++ {
		for f := 0; f < ventana; f++ {
			for i, v := range t.k[f*ancho+c*porCabeza : f*ancho+(c+1)*porCabeza] {
				t.kt[i*ventana+f] = v
			}
		}
		for f := 0; f < ventana; f++ {
			desde, hasta := 0, f+1
			if d.futuro {
				desde, hasta = f, ventana
			}
			a := t.atencion[desde:hasta]
			clear(a)
			q := t.q[f*ancho+c*porCabeza : f*ancho+(c+1)*porCabeza]
			for i := 0; i < porCabeza; i += 4 {
				sumar4(a, q[i]*escala, q[i+1]*escala, q[i+2]*escala, q[i+3]*escala,
					t.kt[i*ventana+desde:], t.kt[(i+1)*ventana+desde:], t.kt[(i+2)*ventana+desde:], t.kt[(i+3)*ventana+desde:])
			}
			repartir(a)
			y := t.junto[f*ancho+c*porCabeza : f*ancho+(c+1)*porCabeza]
			for i := range a {
				p := a[i]
				if p == 0 {
					continue
				}
				v := t.v[(desde+i)*ancho+c*porCabeza:][:porCabeza]
				for j := range y {
					y[j] += p * v[j]
				}
			}
		}
	}
}

func (n *norma) aplicar(y, x []float32) {
	for f := 0; f+ancho <= len(x); f += ancho {
		v, r := x[f:f+ancho], y[f:f+ancho]
		media, varianza := float32(0), float32(0)
		for _, a := range v {
			media += a
		}
		media /= ancho
		for _, a := range v {
			varianza += (a - media) * (a - media)
		}
		k := 1 / (float32(math.Sqrt(float64(varianza/(ancho-1)))) + 1e-6)
		for i, a := range v {
			r[i] = n.escala[i]*(a-media)*k + n.corrimiento[i]
		}
	}
}

// convolucion mezcla cada cuadro con el anterior y el siguiente, y deja lo negativo en 0.
func convolucion(y, x, pesos, base []float32) {
	for f := 0; f < ventana; f++ {
		copy(y[f*ancho:], base)
	}
	const m = ancho * ancho
	multiplicar(y[ancho:], x[:len(x)-ancho], pesos[:m], ancho, ancho)
	multiplicar(y, x, pesos[m:2*m], ancho, ancho)
	multiplicar(y[:len(y)-ancho], x[ancho:], pesos[2*m:], ancho, ancho)
	for i, v := range y {
		if v < 0 {
			y[i] = 0
		}
	}
}

// multiplicar: y += x · w, con filas de x de largo n y filas de y de largo k. Aquí se va casi
// todo el tiempo, en sumar4 (sumar4.go).
func multiplicar(y, x, w []float32, n, k int) {
	for ; len(x) >= n; x, y = x[n:], y[min(k, len(y)):] {
		fila := y[:k]
		for i := 0; i < n; i += 4 {
			a, b, c, d := x[i], x[i+1], x[i+2], x[i+3]
			if a == 0 && b == 0 && c == 0 && d == 0 {
				continue
			}
			sumar4(fila, a, b, c, d, w[i*k:], w[(i+1)*k:], w[(i+2)*k:], w[(i+3)*k:])
		}
	}
}

// repartir convierte puntajes en pesos que suman 1 (los que casi no pesan quedan en 0).
func repartir(x []float32) {
	mayor := x[0]
	for _, v := range x {
		mayor = max(mayor, v)
	}
	suma := float32(0)
	for i, v := range x {
		x[i] = 0
		if v-mayor > -14 {
			x[i] = float32(math.Exp(float64(v - mayor)))
			suma += x[i]
		}
	}
	for i := range x {
		x[i] /= suma
	}
}

// logaritmica convierte puntajes en probabilidades que suman 1, en logaritmo.
func logaritmica(x []float32) {
	mayor := x[0]
	for _, v := range x {
		mayor = max(mayor, v)
	}
	suma := 0.0
	for _, v := range x {
		if v-mayor > -20 {
			suma += math.Exp(float64(v - mayor))
		}
	}
	resta := mayor + float32(math.Log(suma))
	for i := range x {
		x[i] -= resta
	}
}
