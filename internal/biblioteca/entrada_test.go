package biblioteca

import (
	"context"
	"os"
	"path/filepath"
	"testing"
	"time"
)

func copiarA(t *testing.T, origen, destino string, viejo bool) {
	t.Helper()
	datos, err := os.ReadFile(origen)
	if err != nil {
		t.Fatal(err)
	}
	os.MkdirAll(filepath.Dir(destino), 0o755)
	if err := os.WriteFile(destino, datos, 0o644); err != nil {
		t.Fatal(err)
	}
	if viejo { // como si se hubiera terminado de copiar hace rato
		hace := time.Now().Add(-time.Minute)
		os.Chtimes(destino, hace, hace)
	}
}

func TestCarpetaDeEntrada(t *testing.T) {
	b := abrir(t)
	musica := copiarMusica(t)
	id, _ := b.AgregarCarpeta(musica)
	b.Leer(nil)
	entrada := filepath.Join(t.TempDir(), "Entrada")
	os.MkdirAll(entrada, 0o755)

	if err := b.PonerEntrada(Entrada{Ruta: filepath.Join(musica, "nueva"), Destino: id}); err != ErrEntradaDentro {
		t.Errorf("entrada dentro de la Colección: %v", err)
	}
	if err := b.PonerEntrada(Entrada{Ruta: entrada, Destino: 999}); err != nil {
		t.Fatal(err)
	}
	if e, _ := b.LeerEntrada(); e.Ruta != entrada || e.Destino != id {
		t.Errorf("entrada guardada: %+v (destino inexistente → primera carpeta)", e)
	}

	prisioneros := filepath.Join("testdata", "musica", "Los Prisioneros", "La Voz de los 80", "01.mp3")
	copiarA(t, prisioneros, filepath.Join(entrada, "descargas", "x.mp3"), true)
	copiarA(t, filepath.Join("testdata", "musica", "Sueltas", "sin etiquetas.mp3"), filepath.Join(entrada, "suelta.mp3"), true)
	copiarA(t, prisioneros, filepath.Join(entrada, "copiando.mp3"), false) // recién escrita
	os.WriteFile(filepath.Join(entrada, "nota.txt"), []byte("hola"), 0o644)

	res, err := b.ImportarAhora()
	if err != nil {
		t.Fatal(err)
	}
	if res.Movidas != 2 || res.Fallidas != 1 {
		t.Errorf("importación: %+v", res)
	}
	ordenada := filepath.Join(musica, "Los Prisioneros", "La Voz de los 80", "01 Canción 1.mp3")
	if _, err := os.Stat(ordenada); err != nil {
		t.Errorf("no quedó ordenada: %v", err)
	}
	if _, err := os.Stat(filepath.Join(musica, "Artista desconocido", "Sin disco", "suelta.mp3")); err != nil {
		t.Errorf("la suelta sin etiquetas: %v", err)
	}
	if _, err := os.Stat(filepath.Join(entrada, "descargas")); !os.IsNotExist(err) {
		t.Error("la subcarpeta vacía debería borrarse")
	}
	if _, err := os.Stat(filepath.Join(entrada, "nota.txt")); err != nil {
		t.Error("lo que no es audio se queda en la entrada")
	}

	// La que se estaba copiando entra en la pasada siguiente… pero ya existe igual: repetida.
	hace := time.Now().Add(-time.Minute)
	os.Chtimes(filepath.Join(entrada, "copiando.mp3"), hace, hace)
	if res, _ = b.ImportarAhora(); res.Repetidas != 1 || res.Movidas != 0 {
		t.Errorf("repetida: %+v", res)
	}
	if r, _ := b.Leer(nil); r.Nuevas != 2 {
		t.Errorf("la Colección debería tener 2 canciones nuevas: %+v", r)
	}

	// Sin carpeta de entrada no hace nada.
	b.PonerEntrada(Entrada{})
	if res, err = b.ImportarAhora(); err != nil || res.Movidas+res.Fallidas+res.Repetidas != 0 {
		t.Errorf("sin entrada: %+v %v", res, err)
	}
}

func TestNombreSeguro(t *testing.T) {
	casos := map[string]string{
		"AC/DC":              "AC_DC",
		"¿Qué? «hola»":       "¿Qué_ «hola»",
		"Fin del disco...  ": "Fin del disco",
		"CON":                "CON_",
		"nul.txt":            "nul.txt_",
		"":                   "Desconocido",
		"  Los   Bunkers ":   "Los Bunkers",
	}
	for entrada, esperado := range casos {
		if got := nombreSeguro(entrada); got != esperado {
			t.Errorf("nombreSeguro(%q) = %q, se esperaba %q", entrada, got, esperado)
		}
	}
	f := ficha{titulo: "Tren al sur", album: "Corazones", artistaDisco: "Los Prisioneros", pista: 3}
	if got := rutaOrdenada(f, ".MP3"); got != filepath.Join("Los Prisioneros", "Corazones", "03 Tren al sur.mp3") {
		t.Errorf("rutaOrdenada = %q", got)
	}
	f.numDisco = 2
	if got := rutaOrdenada(f, ".flac"); got != filepath.Join("Los Prisioneros", "Corazones", "2-03 Tren al sur.flac") {
		t.Errorf("rutaOrdenada con CD 2 = %q", got)
	}
}

func TestVigilarEntrada(t *testing.T) {
	if testing.Short() {
		t.Skip("tarda unos segundos")
	}
	b := abrir(t)
	musica := copiarMusica(t)
	b.AgregarCarpeta(musica)
	b.Leer(nil)
	entrada := t.TempDir()
	b.PonerEntrada(Entrada{Ruta: entrada})

	ctx, cancelar := context.WithCancel(context.Background())
	defer cancelar()
	llego := make(chan Importacion, 1)
	go b.VigilarEntrada(ctx, func(r Importacion) { llego <- r })
	time.Sleep(300 * time.Millisecond)

	copiarA(t, filepath.Join("testdata", "musica", "Los Prisioneros", "La Voz de los 80", "01.mp3"), filepath.Join(entrada, "nueva.mp3"), true)
	select {
	case r := <-llego:
		if r.Movidas != 1 {
			t.Errorf("se esperaba 1 movida: %+v", r)
		}
	case <-time.After(10 * time.Second):
		t.Fatal("el vigilante no importó la canción nueva")
	}
}
