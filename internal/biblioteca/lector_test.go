package biblioteca

import (
	"os"
	"path/filepath"
	"testing"

	"github.com/DrazerCode/Mart-n.exe/internal/metadatos"
	"github.com/bogem/id3v2/v2"
	"github.com/dhowden/tag"
)

// malEscrito deja un MP3 como los dejaba la app hasta la 0.10.12: textos en UTF-16 con un
// byte de más, que dhowden/tag no entiende.
func malEscrito(t *testing.T, ruta string) {
	t.Helper()
	x, err := id3v2.Open(ruta, id3v2.Options{Parse: false})
	if err != nil {
		t.Fatal(err)
	}
	x.SetVersion(3)
	for id, v := range map[string]string{"TIT2": "Pijamas", "TPE1": "Babasónicos", "TALB": "Mucho", "TYER": "2008"} {
		x.AddFrame(id, id3v2.TextFrame{Encoding: id3v2.EncodingUTF16, Text: v})
	}
	if err := x.Save(); err != nil {
		t.Fatal(err)
	}
	x.Close()
	f, _ := os.Open(ruta)
	defer f.Close()
	if _, err := tag.ReadFrom(f); err == nil {
		t.Fatal("la prueba ya no sirve: el lector principal entiende este archivo")
	}
}

func TestEtiquetasMalEscritas(t *testing.T) {
	b := abrir(t)
	carpeta := filepath.Join(t.TempDir(), "musica")
	ruta := filepath.Join(carpeta, "#-G", "Babasonicos - Pijamas.mp3")
	os.MkdirAll(filepath.Dir(ruta), 0o755)
	datos, err := os.ReadFile("testdata/flac/gemela.mp3")
	if err != nil {
		t.Fatal(err)
	}
	os.WriteFile(ruta, datos, 0o644)
	malEscrito(t, ruta)
	if _, err := b.AgregarCarpeta(carpeta); err != nil {
		t.Fatal(err)
	}
	ver := func(titulo, disco string) Cancion {
		t.Helper()
		cs, _ := b.TodasLasCanciones()
		if len(cs) != 1 || cs[0].Titulo != titulo || cs[0].Artista != "Babasónicos" || cs[0].Disco != disco {
			t.Fatalf("quedó %+v", cs)
		}
		return cs[0]
	}
	if _, err := b.Leer(nil); err != nil {
		t.Fatal(err)
	}
	c := ver("Pijamas", "Mucho")

	// Una base de antes: la canción entró con el nombre del archivo y de la carpeta.
	b.RegistrarEscucha(c.ID)
	b.bd.Exec(`UPDATE canciones SET titulo = 'Babasonicos - Pijamas', artista = ''`)
	b.bd.Exec(`UPDATE discos SET titulo = '#-G'`)
	b.bd.Exec(`DELETE FROM ajustes WHERE clave = 'lectura.repaso'`)
	if res, err := b.Leer(nil); err != nil || res.Actualizadas != 1 {
		t.Fatalf("no se volvió a leer: %+v, %v", res, err)
	}
	if d := ver("Pijamas", "Mucho"); d.ID != c.ID || d.Escuchas != 1 {
		t.Errorf("se perdieron las escuchas: %+v", d)
	}
	if res, _ := b.Leer(nil); res.Actualizadas != 0 {
		t.Error("se repasa una sola vez")
	}

	// Sin disco en la etiqueta: «Sin disco», no la carpeta. Una base de antes se pone al día sin
	// que el disco cambie de número ni parezca nuevo, y sin volver a medir el volumen.
	e, _ := metadatos.Leer(ruta)
	e.Disco = ""
	if _, err := b.GuardarMetadatos(c.DiscoID, []CambioEtiquetas{{ID: c.ID, Etiquetas: e}}, nil); err != nil {
		t.Fatal(err)
	}
	c = ver("Pijamas", "Sin disco")
	b.bd.Exec(`UPDATE discos SET titulo = '#-G', agregado = 1000`)
	b.bd.Exec(`UPDATE canciones SET agregada = 1000, analisis = 1, sonoridad = -9.5, ganancia_pista = -5.5`)
	b.bd.Exec(`UPDATE ajustes SET valor = '1' WHERE clave = 'lectura.repaso'`)
	if res, err := b.Leer(nil); err != nil || res.Actualizadas != 1 {
		t.Fatalf("no se repasó: %+v, %v", res, err)
	}
	if d := ver("Pijamas", "Sin disco"); d.DiscoID != c.DiscoID {
		t.Error("el disco cambió de número")
	}
	if n := b.contar(t, `SELECT count(*) FROM canciones c JOIN discos d ON d.id = c.disco_id
		WHERE d.agregado = 1000 AND c.analisis = 1 AND c.sonoridad = -9.5 AND c.ganancia_pista = -5.5`); n != 1 {
		t.Error("se perdió la fecha del disco o el volumen medido")
	}

	// Lo de Martin: editar el disco y que la Colección lo muestre.
	e, _ = metadatos.Leer(ruta)
	e.Disco = "Anoche"
	if _, err := b.GuardarMetadatos(c.DiscoID, []CambioEtiquetas{{ID: c.ID, Etiquetas: e}}, nil); err != nil {
		t.Fatal(err)
	}
	ver("Pijamas", "Anoche")
}
