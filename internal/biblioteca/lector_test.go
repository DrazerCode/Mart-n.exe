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

// Una carpeta con nombre propio que juntaba a varios artistas queda como lista; «#-G» no.
func TestCarpetaPasaALista(t *testing.T) {
	b := abrir(t)
	raiz := filepath.Join(t.TempDir(), "musica")
	datos, err := os.ReadFile("testdata/flac/gemela.mp3")
	if err != nil {
		t.Fatal(err)
	}
	for _, x := range [][3]string{{"Anime", "a.mp3", "Uno"}, {"Anime", "b.mp3", "Dos"}, {"#-G", "c.mp3", "Tres"}, {"#-G", "d.mp3", "Cuatro"}, {"Solista", "e.mp3", "Cinco"}} {
		ruta := filepath.Join(raiz, x[0], x[1])
		os.MkdirAll(filepath.Dir(ruta), 0o755)
		os.WriteFile(ruta, datos, 0o644)
		if err := metadatos.Escribir(ruta, metadatos.Etiquetas{Titulo: x[1], Artista: x[2]}, nil); err != nil {
			t.Fatal(err)
		}
	}
	if _, err := b.AgregarCarpeta(raiz); err != nil {
		t.Fatal(err)
	}
	b.Leer(nil)
	listas := func() int { return b.contar(t, `SELECT count(*) FROM listas WHERE tipo = 'manual'`) }
	if listas() != 0 {
		t.Fatal("una colección nueva no crea listas")
	}
	// Como estaba en la 0.10.12: el disco se llamaba como la carpeta.
	b.bd.Exec(`UPDATE discos SET titulo = (SELECT substr(ruta, 1, instr(ruta, '/') - 1) FROM canciones WHERE disco_id = discos.id)`)
	b.bd.Exec(`DELETE FROM ajustes WHERE clave = 'lectura.repaso'`)
	for range 2 {
		if _, err := b.Leer(nil); err != nil {
			t.Fatal(err)
		}
		if n := b.contar(t, `SELECT count(*) FROM lista_canciones x JOIN listas l ON l.id = x.lista_id WHERE l.nombre = 'Anime'`); n != 2 || listas() != 1 {
			t.Fatalf("«Anime» con %d canciones, %d listas", n, listas())
		}
	}
	if n := b.contar(t, `SELECT count(*) FROM discos WHERE titulo = 'Sin disco'`); n != 5 {
		t.Errorf("%d discos «Sin disco»", n)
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
