// Package acordes escucha una canción y dice qué acordes suenan y cuándo (v0.10).
//
// Es un cálculo propio, sin modelos ni descargas, y no depende del resto de la app.
// Reconoce los 24 acordes mayores y menores, y los tramos sin acorde. Los pasos:
//
//  1. Se baja el audio a mono y a unos 11 kHz: los acordes viven bajo los 4 kHz.
//  2. Espectro (FFT) cada 0,1 s, pasado a una escala musical: 3 casillas por semitono.
//  3. Afinación: si la grabación no está en La 440, se corrige.
//  4. Se blanquea (cada casilla contra sus vecinas), para que no manden los graves.
//  5. Notas: se busca qué notas, con sus armónicos, explican ese espectro (mínimos
//     cuadrados sin negativos). Así un La grave no cuenta como La + Mi + Do♯.
//  6. Las notas se juntan en 12 (Do, Do♯… sin octava): una suma para el acompañamiento y
//     otra para el bajo.
//  7. Cada acorde recibe un puntaje en cada instante, y se elige la secuencia más probable
//     (Viterbi): cambiar de acorde cuesta, así que una nota de paso no cambia nada.
//  8. Con el tono de la canción ya conocido se repite el paso 7, y los acordes de ese tono
//     parten con una pequeña ventaja.
//
// Uso:
//
//	a := acordes.Nuevo(44100)
//	for … { a.Agregar(muestra) } // mono, entre −1 y 1
//	r := a.Terminar()
package acordes

import (
	"math"
	"math/cmplx"
)

// Tramo: desde el segundo T suena Acorde («Am», «F♯», "" = ninguno), hasta el tramo siguiente.
type Tramo struct {
	T      float64 `json:"t"`
	Acorde string  `json:"a"`
}

// Resultado de una canción.
type Resultado struct {
	Tramos []Tramo `json:"tramos"`
	Tono   string  `json:"tono"` // «Am», "" si no se pudo
}

const (
	ventanaFFT = 8192
	salto      = 1024
	porNota    = 3  // casillas por semitono
	notas      = 84 // desde el La más grave del piano
	primera    = 21 // MIDI
	casillas   = notas * porNota
	armonicos  = 16
	caida      = 0.7 // cada armónico es más débil que el anterior
)

// Analizador recibe el audio de a poco: no guarda la canción entera, solo su espectro musical.
type Analizador struct {
	fs float64 // después de bajar la frecuencia

	// Bajar la frecuencia: filtro pasabajos y una muestra de cada `factor`.
	factor int
	fir    []float64
	cola   []float64
	pos, n int

	buf      []float64 // ventana en curso
	ventana  []float64
	fft      *fft
	x        []complex128
	mag      []float64
	nucleos  []nucleo
	espectro [][]float32 // un cuadro por salto
	nivel    []float64   // energía de cada cuadro
}

// nucleo: qué partes del espectro lineal caen en una casilla musical.
type nucleo struct {
	desde int
	pesos []float64
}

// Nuevo prepara el análisis de un audio con esa frecuencia de muestreo.
func Nuevo(frecuencia int) *Analizador {
	a := &Analizador{factor: max(1, frecuencia/11025), fft: nuevaFFT(ventanaFFT)}
	a.fs = float64(frecuencia) / float64(a.factor)

	largo := 16*a.factor + 1
	corte := 0.42 / float64(a.factor) // fracción de la frecuencia original
	a.fir = make([]float64, largo)
	suma := 0.0
	for i := range a.fir {
		t := float64(i - largo/2)
		v := 2 * corte
		if t != 0 {
			v = math.Sin(2*math.Pi*corte*t) / (math.Pi * t)
		}
		v *= 0.54 + 0.46*math.Cos(2*math.Pi*t/float64(largo))
		a.fir[i] = v
		suma += v
	}
	for i := range a.fir {
		a.fir[i] /= suma
	}
	a.cola = make([]float64, largo)

	a.ventana = make([]float64, ventanaFFT)
	for i := range a.ventana {
		a.ventana[i] = 0.5 - 0.5*math.Cos(2*math.Pi*float64(i)/ventanaFFT)
	}
	a.x = make([]complex128, ventanaFFT)
	a.mag = make([]float64, ventanaFFT/2)

	paso := a.fs / ventanaFFT
	for c := 0; c < casillas; c++ {
		f := 440 * math.Pow(2, (float64(primera)+float64(c)/porNota-69)/12)
		ancho := math.Max(f*(math.Pow(2, 1.0/(12*porNota))-1), paso)
		k := nucleo{desde: int(math.Ceil((f - ancho) / paso))}
		total := 0.0
		for i := k.desde; float64(i)*paso < f+ancho && i < ventanaFFT/2; i++ {
			p := 1 - math.Abs(float64(i)*paso-f)/ancho
			k.pesos = append(k.pesos, p)
			total += p
		}
		for i := range k.pesos {
			if total > 0 {
				k.pesos[i] /= total
			}
		}
		a.nucleos = append(a.nucleos, k)
	}
	return a
}

// Agregar recibe la muestra que sigue (mono).
func (a *Analizador) Agregar(v float64) {
	a.cola[a.pos] = v
	a.pos++
	if a.pos == len(a.cola) {
		a.pos = 0
	}
	a.n++
	if a.n < a.factor {
		return
	}
	a.n = 0
	y := 0.0
	viejas := a.cola[a.pos:]
	for i, x := range viejas {
		y += x * a.fir[i]
	}
	for i, x := range a.cola[:a.pos] {
		y += x * a.fir[len(viejas)+i]
	}
	a.buf = append(a.buf, y)
	if len(a.buf) == ventanaFFT {
		a.cuadro()
		copy(a.buf, a.buf[salto:])
		a.buf = a.buf[:ventanaFFT-salto]
	}
}

func (a *Analizador) cuadro() {
	energia := 0.0
	for i, v := range a.buf {
		a.x[i] = complex(v*a.ventana[i], 0)
		energia += v * v
	}
	a.fft.calcular(a.x)
	for i := range a.mag {
		a.mag[i] = cmplx.Abs(a.x[i])
	}
	fila := make([]float32, casillas)
	for c, k := range a.nucleos {
		s := 0.0
		for i, p := range k.pesos {
			s += p * a.mag[k.desde+i]
		}
		fila[c] = float32(s)
	}
	a.espectro = append(a.espectro, fila)
	a.nivel = append(a.nivel, energia/ventanaFFT)
}

// Terminar hace la cuenta final.
func (a *Analizador) Terminar() Resultado {
	if len(a.espectro) == 0 {
		return Resultado{Tramos: []Tramo{}}
	}
	desvio := a.afinacion()
	d := diccionario()
	agudas := make([][12]float64, len(a.espectro))
	graves := make([][12]float64, len(a.espectro))
	fila := make([]float64, casillas)
	act := make([]float64, notas)
	maximo := 0.0
	for _, n := range a.nivel {
		maximo = math.Max(maximo, n)
	}
	for t, e := range a.espectro {
		if a.nivel[t] < maximo*1e-5 { // silencio
			continue
		}
		correr(e, desvio, fila)
		blanquear(fila)
		d.explicar(fila, act)
		for n, v := range act {
			midi := n + primera
			agudas[t][midi%12] += v * campana(midi, 45, 55, 74, 90)
			graves[t][midi%12] += v * campana(midi, 24, 31, 47, 57)
		}
		normalizar(&agudas[t])
		normalizar(&graves[t])
	}
	agudas, graves = suavizar(agudas), suavizar(graves)

	puntajes := puntuar(agudas, graves)
	camino := viterbi(puntajes, nil)
	raiz, menor, ok := tonoDe(camino)
	r := Resultado{Tramos: []Tramo{}}
	if ok {
		camino = viterbi(puntajes, ventajas(raiz, menor))
		if raiz, menor, ok = tonoDe(camino); ok {
			r.Tono = nombre(raiz, menor, raiz, menor)
		}
	}
	// Un cuadro habla de lo que suena al centro de su ventana.
	mitad := float64(ventanaFFT) / 2 / a.fs
	for t, e := range camino {
		if t > 0 && e == camino[t-1] {
			continue
		}
		seg := 0.0
		if t > 0 {
			seg = math.Round((mitad+float64(t*salto)/a.fs)*100) / 100
		}
		texto := ""
		if e < sinAcorde {
			texto = nombre(e%12, e >= 12, raiz, menor)
		}
		r.Tramos = append(r.Tramos, Tramo{T: seg, Acorde: texto})
	}
	return r
}

// campana: 0 fuera de [a, d], 1 entre b y c.
func campana(x, a, b, c, d int) float64 {
	switch {
	case x <= a || x >= d:
		return 0
	case x < b:
		return float64(x-a) / float64(b-a)
	case x > c:
		return float64(d-x) / float64(d-c)
	}
	return 1
}

func normalizar(v *[12]float64) {
	s := 0.0
	for _, x := range v {
		s += x * x
	}
	if s < 1e-12 {
		return
	}
	s = math.Sqrt(s)
	for i := range v {
		v[i] /= s
	}
}

// suavizar promedia cada cuadro con sus vecinos (unos 0,5 s): borra las notas de paso.
func suavizar(c [][12]float64) [][12]float64 {
	const lado = 2
	r := make([][12]float64, len(c))
	for t := range c {
		for k := max(0, t-lado); k <= min(len(c)-1, t+lado); k++ {
			for i, v := range c[k] {
				r[t][i] += v
			}
		}
		normalizar(&r[t])
	}
	return r
}

// ---------- Del espectro a las notas ----------

// afinacion: cuántas casillas (−1,5 a 1,5) está corrida la grabación respecto de La 440.
func (a *Analizador) afinacion() float64 {
	var suma complex128
	giro := cmplx.Exp(complex(0, 2*math.Pi/porNota))
	for _, e := range a.espectro {
		var s, total complex128
		g := complex(1, 0)
		for c := 0; c < casillas; c++ {
			if c >= 24*porNota { // los graves no tienen precisión
				s += complex(float64(e[c]), 0) * g
				total += complex(float64(e[c]), 0)
			}
			g *= giro
		}
		if total != 0 {
			suma += s
		}
	}
	return cmplx.Phase(suma) / (2 * math.Pi) * porNota
}

// correr mueve el espectro para que cada nota caiga en el centro de su semitono.
func correr(e []float32, desvio float64, r []float64) {
	for c := range r {
		p := float64(c) + desvio
		i := int(math.Floor(p))
		f := p - float64(i)
		v := 0.0
		if i >= 0 && i < len(e) {
			v += (1 - f) * float64(e[i])
		}
		if i+1 >= 0 && i+1 < len(e) {
			v += f * float64(e[i+1])
		}
		r[c] = v
	}
}

// blanquear: cuánto sobresale cada casilla en su octava, medido en desviaciones.
func blanquear(v []float64) {
	const lado = 6 * porNota
	n := len(v)
	s1, s2 := make([]float64, n+1), make([]float64, n+1)
	for i, x := range v {
		s1[i+1], s2[i+1] = s1[i]+x, s2[i]+x*x
	}
	for i := range v {
		d, h := max(0, i-lado), min(n, i+lado+1)
		m := (s1[h] - s1[d]) / float64(h-d)
		varianza := (s2[h]-s2[d])/float64(h-d) - m*m
		if v[i] <= m || varianza <= 1e-18 {
			v[i] = 0
		} else {
			v[i] = (v[i] - m) / math.Sqrt(varianza)
		}
	}
}

// dicc: cómo se ve cada nota, con sus armónicos, en la escala musical.
type dicc struct {
	formas [notas][]peso
	ata    [notas][]peso // formasᵀ·formas, solo lo que no es 0
}
type peso struct {
	i int
	p float64
}

func diccionario() *dicc {
	d := &dicc{}
	var densa [notas][casillas]float64
	for n := range densa {
		p := 1.0
		for h := 1; h <= armonicos; h++ {
			c := (float64(n) + 12*math.Log2(float64(h))) * porNota
			for i := int(math.Ceil(c - 2)); float64(i) < c+2; i++ {
				if i >= 0 && i < casillas {
					densa[n][i] += p * (0.5 + 0.5*math.Cos(math.Pi*(float64(i)-c)/2))
				}
			}
			p *= caida
		}
		s := 0.0
		for _, x := range densa[n] {
			s += x * x
		}
		for i := range densa[n] {
			densa[n][i] /= math.Sqrt(s)
			if densa[n][i] > 0 {
				d.formas[n] = append(d.formas[n], peso{i, densa[n][i]})
			}
		}
	}
	for n := range densa {
		for m := range densa {
			s := 0.0
			for _, f := range d.formas[n] {
				s += f.p * densa[m][f.i]
			}
			if s > 1e-4 {
				d.ata[n] = append(d.ata[n], peso{m, s})
			}
		}
	}
	return d
}

// explicar busca cuánto de cada nota hace falta para formar el espectro (sin negativos).
// Baja una coordenada a la vez: con 84 notas converge en pocas vueltas.
func (d *dicc) explicar(e, act []float64) {
	var b, g [notas]float64
	for n := range act {
		act[n] = 0
		for _, f := range d.formas[n] {
			b[n] += f.p * e[f.i]
		}
		g[n] = -b[n]
	}
	for vuelta := 0; vuelta < 12; vuelta++ {
		movio := 0.0
		for n := range act {
			nuevo := math.Max(0, act[n]-g[n]) // las formas miden 1
			dif := nuevo - act[n]
			if dif == 0 {
				continue
			}
			act[n] = nuevo
			movio = math.Max(movio, math.Abs(dif))
			for _, a := range d.ata[n] {
				g[a.i] += dif * a.p
			}
		}
		if movio < 1e-3 {
			break
		}
	}
}
