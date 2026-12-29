package metadatos

import (
	"bytes"
	"os"
	"testing"

	"github.com/bogem/id3v2/v2"
	"github.com/dhowden/tag"
)

// Un MP3 con todos sus textos en UTF-16 (como los dejan muchos programas) tiene que seguir
// legible para otros lectores después de guardarle la letra o las etiquetas.
func TestGuardarNoRompeUTF16(t *testing.T) {
	img := imagenPrueba(t, 60)
	preparar := func(t *testing.T) string {
		ruta := copia(t, "../biblioteca/testdata/flac/gemela.mp3")
		x, err := id3v2.Open(ruta, id3v2.Options{Parse: false})
		if err != nil {
			t.Fatal(err)
		}
		defer x.Close()
		x.SetVersion(3)
		u := id3v2.EncodingUTF16
		for id, v := range map[string]string{"TIT2": "Pijamas", "TPE1": "Babasónicos", "TALB": "Mucho ✓", "TENC": "Otro programa"} {
			x.AddFrame(id, id3v2.UnknownFrame{Body: append([]byte{1}, utf16LE(v)...)})
		}
		for _, m := range []struct {
			id string
			f  id3v2.Framer
		}{
			{"COMM", id3v2.CommentFrame{Encoding: u, Language: "spa", Description: "", Text: "Un comentario"}},
			{"TXXX", id3v2.UserDefinedTextFrame{Encoding: u, Description: "Origen", Value: "Radio"}},
			{"APIC", id3v2.PictureFrame{Encoding: u, MimeType: "image/jpeg", PictureType: 3, Description: "Tapa", Picture: img}},
		} {
			x.AddFrame(m.id, id3v2.UnknownFrame{Body: enderezar(m.f)})
		}
		if err := x.Save(); err != nil {
			t.Fatal(err)
		}
		return ruta
	}
	leer := func(t *testing.T, ruta, titulo, letra string) {
		t.Helper()
		f, err := os.Open(ruta)
		if err != nil {
			t.Fatal(err)
		}
		defer f.Close()
		m, err := tag.ReadFrom(f)
		if err != nil {
			t.Fatal("otro lector ya no puede leer el archivo:", err)
		}
		if m.Title() != titulo || m.Artist() != "Babasónicos" || m.Album() != "Mucho ✓" || m.Lyrics() != letra {
			t.Errorf("quedó %q / %q / %q / %q", m.Title(), m.Artist(), m.Album(), m.Lyrics())
		}
		if m.Picture() == nil || !bytes.Equal(m.Picture().Data, img) || !bytes.Equal(LeerPortada(ruta), img) {
			t.Error("la portada cambió")
		}
		if c, ok := m.Raw()["COMM"].(*tag.Comm); !ok || c.Text != "Un comentario" {
			t.Errorf("comentario: %v", m.Raw()["COMM"])
		}
		if c, ok := m.Raw()["TXXX"].(*tag.Comm); !ok || c.Description != "Origen" || c.Text != "Radio" {
			t.Errorf("TXXX: %v", m.Raw()["TXXX"])
		}
		if LeerLetra(ruta) != letra {
			t.Errorf("letra: %q", LeerLetra(ruta))
		}
	}
	ruta := preparar(t)
	leer(t, ruta, "Pijamas", "")
	for _, letra := range []string{"Año nuevo", "Con ♪ raros\nsegunda línea"} {
		if err := EscribirLetra(ruta, letra); err != nil {
			t.Fatal(err)
		}
		leer(t, ruta, "Pijamas", letra)
		e, err := Leer(ruta)
		if err != nil {
			t.Fatal(err)
		}
		e.Titulo = "Pijamas ★"
		if err := Escribir(ruta, e, nil); err != nil {
			t.Fatal(err)
		}
		leer(t, ruta, "Pijamas ★", letra)
		e.Titulo = "Pijamas"
		if err := Escribir(ruta, e, nil); err != nil {
			t.Fatal(err)
		}
	}
}
