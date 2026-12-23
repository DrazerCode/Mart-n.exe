package biblioteca

// Sonoridad de una canción (para nivelar el volumen), según la norma EBU R128 /
// ITU-R BS.1770, que es la que usa ReplayGain 2.0:
//
//  1. El audio pasa por el filtro «K» (dos filtros: realza los agudos como el oído
//     y quita los graves muy profundos, que casi no se oyen).
//  2. Se mide la energía en bloques de 400 ms que se pisan un 75 % (uno cada 100 ms).
//  3. Se descartan los bloques casi en silencio (bajo −70 LUFS) y luego los que están
//     10 LU por debajo del promedio: así un final en fade out no baja la medida.
//  4. El promedio de lo que queda es la sonoridad en LUFS.
//
// ReplayGain 2.0 lleva todo a −18 LUFS: ganancia = −18 − sonoridad.
//
// Se decodifica el archivo entero en Go (MP3 con hajimehoshi/go-mp3, FLAC con
// mewkiz/flac), sin depender de la ventana. Otros formatos quedan sin analizar
// (suenan sin nivelar, salvo que traigan la etiqueta).

import (
	"errors"
	"io"
	"math"
	"os"
	"path/filepath"
	"strings"

	"github.com/hajimehoshi/go-mp3"
	"github.com/mewkiz/flac"
)

// ReferenciaLUFS es el nivel al que ReplayGain 2.0 lleva todas las canciones.
const ReferenciaLUFS = -18.0

var errFormato = errors.New("formato sin análisis")

// medida es el resultado de analizar un archivo.
type medida struct {
	lufs    float64 // sonoridad integrada
	pico    float64 // muestra más alta (0..1)
	bloques int     // bloques de 400 ms que pasaron las puertas (peso para el disco)
}

// medidor acumula muestras estéreo (o mono) y calcula la sonoridad.
type medidor struct {
	canales  int
	filtros  []kFiltro // uno por canal
	suma     float64   // energía del sub-bloque de 100 ms en curso
	n, largo int       // muestras en el sub-bloque / largo de un sub-bloque
	sub      []float64 // energía media de cada sub-bloque de 100 ms
	pico     float64
}

func nuevoMedidor(frecuencia, canales int) *medidor {
	m := &medidor{canales: canales, largo: frecuencia / 10}
	for i := 0; i < canales; i++ {
		m.filtros = append(m.filtros, nuevoKFiltro(float64(frecuencia)))
	}
	return m
}

// agregar recibe un cuadro: una muestra por canal, entre −1 y 1.
func (m *medidor) agregar(cuadro []float64) {
	for c, v := range cuadro {
		if a := math.Abs(v); a > m.pico {
			m.pico = a
		}
		if c < 2 { // BS.1770: izquierda y derecha pesan 1 (los canales envolventes no aplican aquí)
			y := m.filtros[c].paso(v)
			m.suma += y * y
		}
	}
	m.n++
	if m.n == m.largo {
		m.sub = append(m.sub, m.suma/float64(m.largo))
		m.suma, m.n = 0, 0
	}
}

func (m *medidor) resultado() medida {
	// Bloques de 400 ms = 4 sub-bloques seguidos.
	var bloques []float64
	for i := 0; i+4 <= len(m.sub); i++ {
		bloques = append(bloques, (m.sub[i]+m.sub[i+1]+m.sub[i+2]+m.sub[i+3])/4)
	}
	lufs := func(z float64) float64 { return -0.691 + 10*math.Log10(z) }
	promedio := func(umbral float64) (float64, int) {
		var s float64
		n := 0
		for _, z := range bloques {
			if z > 0 && lufs(z) > umbral {
				s += z
				n++
			}
		}
		if n == 0 {
			return 0, 0
		}
		return s / float64(n), n
	}
	z, n := promedio(-70) // puerta absoluta
	if n == 0 {
		return medida{lufs: -70, pico: m.pico}
	}
	z, n = promedio(lufs(z) - 10) // puerta relativa
	return medida{lufs: lufs(z), pico: m.pico, bloques: n}
}

// kFiltro: los dos filtros de BS.1770 en cascada (fórmulas de libebur128, válidas
// para cualquier frecuencia de muestreo).
type kFiltro struct {
	b1, a1, b2, a2 [3]float64
	x1, y1, x2, y2 [2]float64 // memoria de cada etapa
}

func nuevoKFiltro(fs float64) kFiltro {
	var k kFiltro
	// Etapa 1: estante de agudos (+4 dB sobre ~1,7 kHz).
	f0, g, q := 1681.974450955533, 3.999843853973347, 0.7071752369554196
	K := math.Tan(math.Pi * f0 / fs)
	vh := math.Pow(10, g/20)
	vb := math.Pow(vh, 0.4996667741545416)
	a0 := 1 + K/q + K*K
	k.b1 = [3]float64{(vh + vb*K/q + K*K) / a0, 2 * (K*K - vh) / a0, (vh - vb*K/q + K*K) / a0}
	k.a1 = [3]float64{1, 2 * (K*K - 1) / a0, (1 - K/q + K*K) / a0}
	// Etapa 2: pasa altos (~38 Hz).
	f0, q = 38.13547087602444, 0.5003270373238773
	K = math.Tan(math.Pi * f0 / fs)
	a0 = 1 + K/q + K*K
	k.b2 = [3]float64{1, -2, 1}
	k.a2 = [3]float64{1, 2 * (K*K - 1) / a0, (1 - K/q + K*K) / a0}
	return k
}

func (k *kFiltro) paso(x float64) float64 {
	y := k.b1[0]*x + k.b1[1]*k.x1[0] + k.b1[2]*k.x1[1] - k.a1[1]*k.y1[0] - k.a1[2]*k.y1[1]
	k.x1 = [2]float64{x, k.x1[0]}
	k.y1 = [2]float64{y, k.y1[0]}
	z := k.b2[0]*y + k.b2[1]*k.x2[0] + k.b2[2]*k.x2[1] - k.a2[1]*k.y2[0] - k.a2[2]*k.y2[1]
	k.x2 = [2]float64{y, k.x2[0]}
	k.y2 = [2]float64{z, k.y2[0]}
	return z
}

// medirArchivo decodifica un MP3 o FLAC y mide su sonoridad.
func medirArchivo(ruta string) (medida, error) {
	var m *medidor
	err := recorrerAudio(ruta, func(frecuencia, canales int) func([]float64) bool {
		m = nuevoMedidor(frecuencia, canales)
		return func(cuadro []float64) bool { m.agregar(cuadro); return true }
	})
	if err != nil && (m == nil || len(m.sub) <= 50) { // un error cerca del final: vale lo leído (más de 5 s)
		return medida{}, err
	}
	return m.resultado(), nil
}

// recorrerAudio decodifica un MP3 o FLAC completo. `preparar` recibe la frecuencia y los
// canales, y devuelve la función que se llama con cada cuadro (una muestra por canal, entre
// −1 y 1; el arreglo se reutiliza). Si esa función devuelve false, se deja de leer.
func recorrerAudio(ruta string, preparar func(frecuencia, canales int) func([]float64) bool) error {
	ext := strings.ToLower(filepath.Ext(ruta))
	if ext != ".mp3" && ext != ".flac" {
		return errFormato
	}
	f, err := os.Open(ruta)
	if err != nil {
		return err
	}
	defer f.Close()
	if ext == ".mp3" {
		return recorrerMP3(f, preparar)
	}
	return recorrerFLAC(f, preparar)
}

func recorrerMP3(f *os.File, preparar func(frecuencia, canales int) func([]float64) bool) error {
	d, err := mp3.NewDecoder(f)
	if err != nil {
		return err
	}
	// go-mp3 entrega siempre estéreo de 16 bits; un MP3 mono llega duplicado y
	// se entrega un solo canal (si no, mediría 3 dB más fuerte de lo que es).
	canales := 2
	if mp3Mono(f) {
		canales = 1
	}
	agregar := preparar(d.SampleRate(), canales)
	buf := make([]byte, 64*1024)
	cuadro := make([]float64, 2)
	for {
		n, err := d.Read(buf)
		for i := 0; i+4 <= n; i += 4 {
			cuadro[0] = float64(int16(uint16(buf[i])|uint16(buf[i+1])<<8)) / 32768
			cuadro[1] = float64(int16(uint16(buf[i+2])|uint16(buf[i+3])<<8)) / 32768
			if !agregar(cuadro[:canales]) {
				return nil
			}
		}
		if err == io.EOF {
			return nil
		}
		if err != nil {
			return err
		}
	}
}

func recorrerFLAC(f *os.File, preparar func(frecuencia, canales int) func([]float64) bool) error {
	// Se le pasa el archivo ya abierto: el Close() de mewkiz/flac no lo cierra, y en
	// Windows eso impide guardar sus metadatos mientras siga abierto.
	s, err := flac.New(f)
	if err != nil {
		return err
	}
	canales := int(s.Info.NChannels)
	escala := math.Pow(2, float64(s.Info.BitsPerSample-1))
	agregar := preparar(int(s.Info.SampleRate), canales)
	cuadro := make([]float64, canales)
	for {
		fr, err := s.ParseNext()
		if err == io.EOF {
			return nil
		}
		if err != nil {
			return err
		}
		for i := 0; i < int(fr.BlockSize); i++ {
			for c := 0; c < canales; c++ {
				cuadro[c] = float64(fr.Subframes[c].Samples[i]) / escala
			}
			if !agregar(cuadro) {
				return nil
			}
		}
	}
}
