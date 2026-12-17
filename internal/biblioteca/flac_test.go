package biblioteca

import (
	"io"
	"os"
	"path/filepath"
	"testing"
)

func TestModoFLAC(t *testing.T) {
	b := abrir(t)
	carpeta := copiarMusica(t)
	// La misma canción en MP3 y en FLAC (en discos distintos, como suele pasar).
	for _, n := range []string{"gemela.mp3", "gemela.flac"} {
		o, _ := os.Open(filepath.Join("testdata", "flac", n))
		d, _ := os.Create(filepath.Join(carpeta, "Sueltas", n))
		io.Copy(d, o)
		o.Close()
		d.Close()
	}
	if _, err := b.AgregarCarpeta(carpeta); err != nil {
		t.Fatal(err)
	}
	if _, err := b.Leer(nil); err != nil {
		t.Fatal(err)
	}
	todas, _ := b.TodasLasCanciones()
	var gemelas []Cancion
	for _, c := range todas {
		if c.Titulo == "Gemela" {
			gemelas = append(gemelas, c)
		}
	}
	if len(gemelas) != 1 || gemelas[0].Flac || gemelas[0].FlacID == nil {
		t.Fatalf("se esperaba una sola «Gemela» (el MP3) con su FLAC: %+v", gemelas)
	}
	// El disco que solo tiene el FLAC oculto no aparece.
	discos, _ := b.Discos()
	for _, d := range discos {
		if d.Titulo == "Disco F [FLAC]" {
			t.Errorf("el disco del FLAC oculto no debería verse")
		}
	}
	// El FLAC oculto se puede reproducir (tiene ruta).
	if ruta, err := b.RutaCancion(*gemelas[0].FlacID); err != nil || filepath.Ext(ruta) != ".flac" {
		t.Errorf("ruta del FLAC: %q %v", ruta, err)
	}
	// Si se borra el MP3, el FLAC vuelve a verse.
	os.Remove(filepath.Join(carpeta, "Sueltas", "gemela.mp3"))
	if _, err := b.Leer(nil); err != nil {
		t.Fatal(err)
	}
	todas, _ = b.TodasLasCanciones()
	n := 0
	for _, c := range todas {
		if c.Titulo == "Gemela" {
			n++
			if !c.Flac || c.FlacID != nil {
				t.Errorf("tras borrar el MP3: %+v", c)
			}
		}
	}
	if n != 1 {
		t.Errorf("tras borrar el MP3 se esperaba 1 «Gemela», hay %d", n)
	}
}

func TestClaveGemela(t *testing.T) {
	if claveGemela("Los Prisioneros", "  La  Voz de los 80 ") != claveGemela("los prisioneros", "la voz de LOS 80") {
		t.Error("la clave debería ignorar mayúsculas y espacios")
	}
}
