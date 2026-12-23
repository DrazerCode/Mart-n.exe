package biblioteca

import (
	"math"
	"os"
	"path/filepath"
	"testing"
)

// Un seno de 1 kHz con amplitud 0,1 en ambos canales mide −20 LUFS (BS.1770).
func TestSonoridadSeno(t *testing.T) {
	for _, fs := range []int{44100, 48000} {
		m := nuevoMedidor(fs, 2)
		cuadro := make([]float64, 2)
		for i := 0; i < fs*10; i++ {
			v := 0.1 * math.Sin(2*math.Pi*1000*float64(i)/float64(fs))
			cuadro[0], cuadro[1] = v, v
			m.agregar(cuadro)
		}
		r := m.resultado()
		if math.Abs(r.lufs-(-20)) > 0.15 {
			t.Errorf("%d Hz: %.2f LUFS, se esperaba −20", fs, r.lufs)
		}
		if math.Abs(r.pico-0.1) > 0.001 {
			t.Errorf("pico %.4f", r.pico)
		}
	}
}

// El silencio no cuenta: una canción con un minuto de silencio mide igual.
func TestSonoridadIgnoraSilencio(t *testing.T) {
	fs := 44100
	m := nuevoMedidor(fs, 2)
	cuadro := make([]float64, 2)
	for i := 0; i < fs*20; i++ {
		v := 0.0
		if i < fs*5 {
			v = 0.1 * math.Sin(2*math.Pi*1000*float64(i)/float64(fs))
		}
		cuadro[0], cuadro[1] = v, v
		m.agregar(cuadro)
	}
	if r := m.resultado(); math.Abs(r.lufs-(-20)) > 0.2 {
		t.Errorf("%.2f LUFS", r.lufs)
	}
}

// Valores de referencia medidos con FFmpeg (filtro ebur128). 01.mp3 es mono.
func TestMedirArchivos(t *testing.T) {
	for rel, esperado := range map[string]float64{"Banda B/Sin Xing/01.mp3": -22.3, "Banda B/Sin Xing/02.flac": -22.0} {
		m, err := medirArchivo(filepath.Join("testdata", "musica", rel))
		if err != nil {
			t.Fatalf("%s: %v", rel, err)
		}
		if math.Abs(m.lufs-esperado) > 0.2 {
			t.Errorf("%s: %.2f LUFS, FFmpeg dice %.1f", rel, m.lufs, esperado)
		}
	}
	if _, err := medirArchivo("x.m4a"); err != errFormato {
		t.Errorf("m4a: %v", err)
	}
}

// Medir no puede dejar el archivo abierto: en Windows impediría reemplazarlo
// (guardar metadatos) o borrarlo.
func TestMedirCierraElArchivo(t *testing.T) {
	for _, n := range []string{"gemela.mp3", "gemela.flac"} {
		datos, err := os.ReadFile(filepath.Join("testdata", "flac", n))
		if err != nil {
			t.Fatal(err)
		}
		ruta := filepath.Join(t.TempDir(), n)
		if err := os.WriteFile(ruta, datos, 0o644); err != nil {
			t.Fatal(err)
		}
		if _, err := medirArchivo(ruta); err != nil {
			t.Fatal(err)
		}
		if err := os.Remove(ruta); err != nil {
			t.Errorf("%s quedó abierto después de medirlo: %v", n, err)
		}
	}
}
