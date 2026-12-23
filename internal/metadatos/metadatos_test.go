package metadatos

import (
	"bytes"
	"image"
	"image/color"
	"image/png"
	"os"
	"path/filepath"
	"testing"

	"github.com/dhowden/tag"
)

func copia(t *testing.T, origen string) string {
	t.Helper()
	datos, err := os.ReadFile(origen)
	if err != nil {
		t.Fatal(err)
	}
	destino := filepath.Join(t.TempDir(), filepath.Base(origen))
	if err := os.WriteFile(destino, datos, 0o644); err != nil {
		t.Fatal(err)
	}
	return destino
}

func imagenPrueba(t *testing.T, lado int) []byte {
	img := image.NewRGBA(image.Rect(0, 0, lado, lado))
	for i := range img.Pix {
		img.Pix[i] = byte(i)
	}
	img.Set(0, 0, color.RGBA{200, 10, 10, 255})
	var b bytes.Buffer
	if err := png.Encode(&b, img); err != nil {
		t.Fatal(err)
	}
	return b.Bytes()
}

var completas = Etiquetas{
	Titulo: "Hilo de cobre", Artista: "Marea Lenta", Disco: "Hilo de cobre", ArtistaDisco: "Marea Lenta",
	Anio: 2023, Genero: "Rock alternativo", Pista: 3, TotalPistas: 10, NumDisco: 1, TotalDiscos: 2,
	Sello: "Discos del Sur", Compositor: "Ana Marea", BPM: 92, Tono: "Am",
}

func probarIdaYVuelta(t *testing.T, origen string) {
	ruta := copia(t, origen)
	portada, ancho, alto, err := PrepararPortada(imagenPrueba(t, 64))
	if err != nil || ancho != 64 || alto != 64 {
		t.Fatalf("PrepararPortada: %v %dx%d", err, ancho, alto)
	}
	if err := Escribir(ruta, completas, portada); err != nil {
		t.Fatal(err)
	}
	e, err := Leer(ruta)
	if err != nil {
		t.Fatal(err)
	}
	esperado := completas
	esperado.Portada, esperado.PortadaAncho, esperado.PortadaAlto = true, 64, 64
	if e != esperado {
		t.Errorf("%s:\nleído    %+v\nesperado %+v", filepath.Base(origen), e, esperado)
	}
	// El resto de la app lee con dhowden/tag: también debe entenderlo.
	// Se cierra al tiro: Windows no deja reemplazar un archivo abierto.
	f, _ := os.Open(ruta)
	m, err := tag.ReadFrom(f)
	f.Close()
	if err != nil {
		t.Fatal(err)
	}
	if m.Title() != "Hilo de cobre" || m.AlbumArtist() != "Marea Lenta" || m.Year() != 2023 || m.Picture() == nil {
		t.Errorf("dhowden/tag no ve lo escrito: %q %q %d", m.Title(), m.AlbumArtist(), m.Year())
	}

	// Escribir otra vez sin portada conserva la que había; vaciar un campo lo borra.
	sinSello := completas
	sinSello.Sello = ""
	if err := Escribir(ruta, sinSello, nil); err != nil {
		t.Fatal(err)
	}
	e, _ = Leer(ruta)
	if e.Sello != "" || !e.Portada {
		t.Errorf("después de quitar el sello: %+v", e)
	}
}

func TestMP3(t *testing.T)  { probarIdaYVuelta(t, "../biblioteca/testdata/flac/gemela.mp3") }
func TestFLAC(t *testing.T) { probarIdaYVuelta(t, "../biblioteca/testdata/flac/gemela.flac") }

// La nivelación de volumen (ReplayGain) que trae el archivo no se pierde al editar.
func TestConservaReplayGain(t *testing.T) {
	for _, n := range []string{"con-rg.mp3", "con-rg.flac"} {
		ruta := copia(t, filepath.Join("../biblioteca/testdata/replaygain", n))
		if err := Escribir(ruta, completas, nil); err != nil {
			t.Fatal(err)
		}
		f, _ := os.Open(ruta)
		m, err := tag.ReadFrom(f)
		f.Close()
		if err != nil {
			t.Fatal(err)
		}
		hay := false
		for k := range m.Raw() {
			if k == "TXXX" || k == "replaygain_track_gain" || k == "REPLAYGAIN_TRACK_GAIN" {
				hay = true
			}
		}
		for k, v := range m.Raw() {
			if s, ok := v.(string); ok && k != "" && len(s) > 0 && (bytes.Contains([]byte(k), []byte("eplay")) || bytes.Contains([]byte(k), []byte("EPLAY"))) {
				hay = true
			}
		}
		if !hay {
			t.Errorf("%s perdió ReplayGain: %v", n, m.Raw())
		}
	}
}

func TestPortadaGrandeSeReduce(t *testing.T) {
	_, ancho, alto, err := PrepararPortada(imagenPrueba(t, 1600))
	if err != nil || ancho != LadoMaximo || alto != LadoMaximo {
		t.Errorf("%v %dx%d", err, ancho, alto)
	}
	if _, _, _, err := PrepararPortada([]byte("no es imagen")); err == nil {
		t.Error("se esperaba error con algo que no es imagen")
	}
}

func TestNumeros(t *testing.T) {
	if n, tot := deTotal("3/10"); n != 3 || tot != 10 {
		t.Error(n, tot)
	}
	if numero("2023-05-01") != 2023 || conTotal(3, 0) != "3" || conTotal(0, 5) != "" {
		t.Error("números")
	}
	if LimpiarGenero("(17)") != "Rock" || LimpiarGenero("(17)Rock alternativo") != "Rock alternativo" || LimpiarGenero("Cumbia") != "Cumbia" {
		t.Error("géneros")
	}
}

// Texto que no cabe en ISO-8859-1 (va en UTF-16) y con tildes (va en ISO-8859-1).
func TestTextoUnicode(t *testing.T) {
	ruta := copia(t, "../biblioteca/testdata/flac/gemela.mp3")
	e := Etiquetas{Titulo: "Canción del 星", Artista: "Ñandú", Disco: "Sin Xīng"}
	if err := Escribir(ruta, e, nil); err != nil {
		t.Fatal(err)
	}
	f, _ := os.Open(ruta)
	defer f.Close()
	m, err := tag.ReadFrom(f)
	if err != nil {
		t.Fatal(err)
	}
	if m.Title() != e.Titulo || m.Artist() != e.Artista || m.Album() != e.Disco {
		t.Errorf("%q %q %q", m.Title(), m.Artist(), m.Album())
	}
	l, _ := Leer(ruta)
	if l.Titulo != e.Titulo || l.Artista != e.Artista {
		t.Errorf("Leer: %+v", l)
	}
}
