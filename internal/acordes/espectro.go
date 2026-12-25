package acordes

import "math"

const (
	frecuencia = 22050.0 // a la que trabaja el modelo
	salto      = 2048    // muestras entre un cuadro y otro (0,093 s)
	octavas    = 6
	porOctava  = 24
	casillas   = octavas * porOctava
	masGrave   = 32.703195662574829 // Do1
	margen     = 12288 + 1024       // lo que un cuadro necesita ver a cada lado
	bloque     = 32                 // cuadros que se calculan de una vez
)

// ---------- Cambiar la frecuencia de muestreo ----------

// remuestreo lleva el audio a 22 050 Hz, de a poco. Cada muestra que sale es un promedio de las
// de entrada que la rodean (un filtro que además quita los agudos que no se usan).
type remuestreo struct {
	salida   func([]float32)
	filtros  [][]float32 // uno por cada posición posible entre dos muestras de entrada
	num, den int         // cada salida avanza num/den muestras de entrada
	lado     int
	buf      []float32
	pos, fas int // próxima salida: buf[pos] + fas/den
	listas   []float32
}

func nuevoRemuestreo(fs int, salida func([]float32)) *remuestreo {
	g := mcd(fs, int(frecuencia))
	r := &remuestreo{salida: salida, num: fs / g, den: int(frecuencia) / g}
	paso := math.Max(1, float64(fs)/frecuencia)
	r.lado = int(math.Ceil(10 * paso))
	corte := 0.4 / paso
	for f := 0; f < r.den; f++ {
		h := make([]float32, 2*r.lado+1)
		suma := 0.0
		v := make([]float64, len(h))
		for i := range h {
			t := float64(i-r.lado) - float64(f)/float64(r.den)
			x := 2 * corte
			if t != 0 {
				x = math.Sin(2*math.Pi*corte*t) / (math.Pi * t)
			}
			v[i] = x * (0.5 + 0.5*math.Cos(math.Pi*t/float64(r.lado+1)))
			suma += v[i]
		}
		for i := range h {
			h[i] = float32(v[i] / suma)
		}
		r.filtros = append(r.filtros, h)
	}
	r.buf = make([]float32, r.lado) // silencio antes de empezar
	r.pos = r.lado
	return r
}

func mcd(a, b int) int {
	for b != 0 {
		a, b = b, a%b
	}
	return a
}

func (r *remuestreo) agregar(v float32) {
	r.buf = append(r.buf, v)
	if len(r.buf) >= 1<<15 {
		r.avanzar()
	}
}

func (r *remuestreo) avanzar() {
	r.listas = r.listas[:0]
	for r.pos+r.lado < len(r.buf) {
		s := float32(0)
		x := r.buf[r.pos-r.lado : r.pos+r.lado+1]
		for i, h := range r.filtros[r.fas] {
			s += h * x[i]
		}
		r.listas = append(r.listas, s)
		r.fas += r.num
		r.pos += r.fas / r.den
		r.fas %= r.den
	}
	if sobra := min(r.pos-r.lado, len(r.buf)); sobra > 0 {
		r.buf = r.buf[:copy(r.buf, r.buf[sobra:])]
		r.pos -= sobra
	}
	r.salida(r.listas)
}

func (r *remuestreo) vaciar() {
	r.buf = append(r.buf, make([]float32, r.lado)...)
	r.avanzar()
}

// ---------- La escala musical ----------

// nucleo: la onda de una nota (partes real e imaginaria) contra la que se compara el audio.
type nucleo struct {
	lado   int
	re, im []float32
}

// espectro calcula, para cada cuadro, cuánto suena cada cuarto de tono («Q constante»): los
// graves se miran en un tramo largo y los agudos en uno corto. Cada octava hacia abajo se
// calcula con la mitad de las muestras, así todas cuestan lo mismo.
type espectro struct {
	nucleos  [casillas]nucleo
	buf      []float32 // buf[0] está `margen` antes del centro del próximo cuadro
	empezado bool
	total    int // muestras recibidas
	cuadros  [][]float32
	nivel    []float32
}

func nuevoEspectro() *espectro {
	e := &espectro{}
	q := 1 / (math.Pow(2, 1.0/porOctava) - 1)
	for c := range e.nucleos {
		f := masGrave * math.Pow(2, float64(c)/porOctava)
		largo := q * frecuencia / f
		paso := float64(int(1) << (octavas - 1 - c/porOctava))
		n := nucleo{lado: int(largo / 2 / paso)}
		for i := -n.lado; i <= n.lado; i++ {
			t := float64(i) * paso
			v := (1 + math.Cos(2*math.Pi*t/largo)) / math.Sqrt(largo) * paso
			n.re = append(n.re, float32(v*math.Cos(2*math.Pi*f/frecuencia*t)))
			n.im = append(n.im, float32(v*math.Sin(2*math.Pi*f/frecuencia*t)))
		}
		e.nucleos[c] = n
	}
	return e
}

func (e *espectro) agregar(x []float32) {
	e.total += len(x)
	e.buf = append(e.buf, x...)
	if !e.empezado {
		if len(e.buf) <= margen {
			return
		}
		e.reflejarInicio()
	}
	for len(e.buf) >= 2*margen+bloque*salto {
		e.calcular(bloque)
	}
}

// Antes del comienzo y después del final se usa el audio en espejo, como al entrenar el modelo.
func (e *espectro) reflejarInicio() {
	n := make([]float32, margen, margen+len(e.buf))
	for i := 1; i <= margen && i < len(e.buf); i++ {
		n[margen-i] = e.buf[i]
	}
	e.buf = append(n, e.buf...)
	e.empezado = true
}

func (e *espectro) terminar() ([][]float32, []float32) {
	if e.total == 0 {
		return nil, nil
	}
	if !e.empezado {
		e.reflejarInicio()
	}
	fin := len(e.buf)
	for i := 0; i < margen+salto; i++ {
		v := float32(0)
		if i < margen && fin-2-i >= 0 {
			v = e.buf[fin-2-i]
		}
		e.buf = append(e.buf, v)
	}
	for faltan := 1 + e.total/salto - len(e.cuadros); faltan > 0; faltan -= bloque {
		e.calcular(min(bloque, faltan))
	}
	return e.cuadros, e.nivel
}

// mediaBanda deja una de cada dos muestras, sin que los agudos se cuelen como graves.
var mediaBanda = func() (h [8]float32) {
	suma := 0.0
	var v [8]float64
	for i := range v { // simétrico: el del centro y 7 a cada lado
		x := 0.5
		if i > 0 {
			x = math.Sin(math.Pi*float64(i)/2) / (math.Pi * float64(i))
		}
		v[i] = x * (0.54 + 0.46*math.Cos(math.Pi*float64(i)/8))
		suma += v[i]
		if i > 0 {
			suma += v[i]
		}
	}
	for i := range v {
		h[i] = float32(v[i] / suma)
	}
	return
}()

func mitad(x []float32) []float32 {
	r := make([]float32, len(x)/2)
	h := &mediaBanda
	for i := range r {
		c := 2 * i
		if c < 7 || c+7 >= len(x) { // las orillas caen dentro del margen: no se usan
			r[i] = x[c]
			continue
		}
		v := x[c-7 : c+8]
		// Las posiciones pares del filtro valen 0.
		r[i] = h[0]*v[7] + h[1]*(v[6]+v[8]) + h[3]*(v[4]+v[10]) + h[5]*(v[2]+v[12]) + h[7]*(v[0]+v[14])
	}
	return r
}

func (e *espectro) calcular(n int) {
	x := e.buf[:min(len(e.buf), 2*margen+n*salto)]
	desde := len(e.cuadros)
	for i := 0; i < n; i++ {
		e.cuadros = append(e.cuadros, make([]float32, casillas))
		energia := float32(0)
		for _, v := range x[margen+i*salto-salto/2 : margen+i*salto+salto/2] {
			energia += v * v
		}
		e.nivel = append(e.nivel, energia)
	}
	for o := octavas - 1; o >= 0; o-- {
		paso := 1 << (octavas - 1 - o)
		if paso > 1 {
			x = mitad(x)
		}
		for i := 0; i < n; i++ {
			centro := (margen + i*salto) / paso
			for c := o * porOctava; c < (o+1)*porOctava; c++ {
				k := &e.nucleos[c]
				re, im := producto(x[centro-k.lado:centro+k.lado+1], k.re, k.im)
				a := math.Sqrt(float64(re*re + im*im))
				e.cuadros[desde+i][c] = float32((math.Log(a+1e-6) - mediaBTC) / desvioBTC)
			}
		}
	}
	e.buf = e.buf[:copy(e.buf, e.buf[n*salto:])]
}

func producto(x, a, b []float32) (re, im float32) {
	a, b = a[:len(x)], b[:len(x)]
	for i, v := range x {
		re += v * a[i]
		im += v * b[i]
	}
	return
}
