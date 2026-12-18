package musica

import (
	"context"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"testing"

	"github.com/DrazerCode/Mart-n.exe/internal/biblioteca"
	"github.com/DrazerCode/Mart-n.exe/internal/metadatos"
)

// copiar la música de prueba de biblioteca a una carpeta temporal.
func musicaDePrueba(t *testing.T) string {
	t.Helper()
	origen := filepath.Join("..", "biblioteca", "testdata", "musica")
	destino := filepath.Join(t.TempDir(), "musica")
	err := filepath.Walk(origen, func(ruta string, info os.FileInfo, err error) error {
		if err != nil {
			return err
		}
		rel, _ := filepath.Rel(origen, ruta)
		d := filepath.Join(destino, rel)
		if info.IsDir() {
			return os.MkdirAll(d, 0o755)
		}
		a, err := os.Open(ruta)
		if err != nil {
			return err
		}
		defer a.Close()
		b, err := os.Create(d)
		if err != nil {
			return err
		}
		defer b.Close()
		_, err = io.Copy(b, a)
		return err
	})
	if err != nil {
		t.Fatal(err)
	}
	return destino
}

// mbFalso responde con una edición cuyas pistas calzan (o no) con las del disco.
func mbFalso(t *testing.T, ficha biblioteca.FichaDisco, duraciones map[int64]int64, calzan int) {
	t.Helper()
	pistas := []any{}
	for i, c := range ficha.Canciones {
		ms := duraciones[c.ID]
		if i >= calzan {
			ms += 60000 // otra duración y otro número: no calza
		}
		pistas = append(pistas, map[string]any{"position": i + 1 + 10*boolInt(i >= calzan), "title": fmt.Sprintf("Canción buena %d", i+1),
			"length": ms, "recording": map[string]any{"id": fmt.Sprint("rec-", i)}})
	}
	ed := map[string]any{"id": "ed-1", "title": "Disco bueno", "status": "Official", "date": "1986", "country": "CL",
		"artist-credit": []any{map[string]any{"name": "Artista bueno"}},
		"release-group": map[string]any{"id": "gr-1", "primary-type": "Album", "first-release-date": "1986"},
		"genres":        []any{map[string]any{"name": "rock", "count": 3}},
		"media":         []any{map[string]any{"position": 1, "format": "CD", "track-count": len(pistas), "tracks": pistas}}}
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		switch r.URL.Path {
		case "/ws/2/release", "/ws/2/recording":
			json.NewEncoder(w).Encode(map[string]any{"releases": []any{map[string]any{"id": "ed-1", "score": 100, "track-count": len(pistas),
				"status": "Official", "release-group": map[string]any{"primary-type": "Album"}}},
				"recordings": []any{map[string]any{"id": "rec-0", "score": 100, "releases": []any{map[string]any{"id": "ed-1"}}}}})
		case "/ws/2/release/ed-1":
			json.NewEncoder(w).Encode(ed)
		default:
			http.NotFound(w, r)
		}
	}))
	t.Cleanup(srv.Close)
	viejo := [2]string{metadatos.URLMusicBrainz, metadatos.URLCoverArt}
	metadatos.URLMusicBrainz, metadatos.URLCoverArt = srv.URL+"/ws/2/", srv.URL+"/caa/"
	t.Cleanup(func() { metadatos.URLMusicBrainz, metadatos.URLCoverArt = viejo[0], viejo[1] })
}

func boolInt(b bool) int {
	if b {
		return 1
	}
	return 0
}

func servicioDePrueba(t *testing.T) (*Servicio, int64, biblioteca.FichaDisco, map[int64]int64) {
	t.Helper()
	t.Setenv("APPDATA", t.TempDir()) // que no tome una clave de AcoustID real
	t.Setenv("XDG_CONFIG_HOME", t.TempDir())
	datos := t.TempDir()
	bib, err := biblioteca.Abrir(datos)
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { bib.Cerrar() })
	if _, err := bib.AgregarCarpeta(musicaDePrueba(t)); err != nil {
		t.Fatal(err)
	}
	bib.Leer(nil)
	s := &Servicio{carpetaDatos: datos, bib: bib, ctx: context.Background()}
	discos, _ := bib.Discos()
	for _, d := range discos {
		if d.Artista == "Los Prisioneros" {
			f, _ := bib.FichaDisco(d.ID)
			dur := map[int64]int64{}
			for _, c := range f.Canciones {
				_, ms, _ := bib.ArchivoYDuracion(c.ID)
				dur[c.ID] = ms
			}
			return s, d.ID, f, dur
		}
	}
	t.Fatal("no está el disco de prueba")
	return nil, 0, biblioteca.FichaDisco{}, nil
}

func TestArreglarDiscoSeguro(t *testing.T) {
	s, disco, ficha, dur := servicioDePrueba(t)
	mbFalso(t, ficha, dur, len(ficha.Canciones))
	cambio, err := s.arreglarDisco(context.Background(), disco)
	if err != nil || !cambio {
		t.Fatalf("debía arreglarse: %v %v", cambio, err)
	}
	r, _ := s.bib.Arreglos()
	if len(r.Arreglados) != 1 || r.Arreglados[0].Titulo != "Disco bueno" || r.Arreglados[0].AntesArtista != "Los Prisioneros" {
		t.Fatalf("arreglados: %+v", r)
	}
	f, _ := s.bib.FichaDisco(r.Arreglados[0].Disco)
	if f.Canciones[0].Etiquetas.Titulo != "Canción buena 1" || f.Canciones[0].Etiquetas.Anio != 1986 {
		t.Errorf("no se escribió: %+v", f.Canciones[0].Etiquetas)
	}
	if _, err := s.bib.DeshacerArreglo(r.Arreglados[0].ID); err != nil {
		t.Fatal(err)
	}
	f, _ = s.bib.FichaDisco(r.Arreglados[0].Disco)
	if f.Canciones[0].Etiquetas.Titulo != ficha.Canciones[0].Etiquetas.Titulo {
		t.Errorf("no se deshizo: %+v", f.Canciones[0].Etiquetas)
	}
}

func TestArreglarDiscoDudoso(t *testing.T) {
	s, disco, ficha, dur := servicioDePrueba(t)
	if len(ficha.Canciones) < 2 {
		t.Skip("hace falta un disco de 2 canciones")
	}
	// Dejarlo incompleto (sin género) para que vaya a «Para revisar».
	var sinGenero []biblioteca.CambioEtiquetas
	for _, c := range ficha.Canciones {
		e := c.Etiquetas
		e.Genero = ""
		sinGenero = append(sinGenero, biblioteca.CambioEtiquetas{ID: c.ID, Etiquetas: e})
	}
	if _, err := s.bib.GuardarMetadatos(disco, sinGenero, nil); err != nil {
		t.Fatal(err)
	}
	ficha, _ = s.bib.FichaDisco(disco)
	mbFalso(t, ficha, dur, 1) // calza solo una: por nombre no es seguro
	cambio, err := s.arreglarDisco(context.Background(), disco)
	if err != nil {
		t.Fatal(err)
	}
	r, _ := s.bib.Arreglos()
	if len(r.Arreglados) != 0 {
		t.Fatalf("no debía escribir nada: %+v", r.Arreglados)
	}
	if !cambio || len(r.Revisar) != 1 || r.Revisar[0].Estado != biblioteca.ArregloDudoso {
		t.Fatalf("debía quedar para revisar: %v %+v", cambio, r.Revisar)
	}
	f, _ := s.bib.FichaDisco(disco)
	if f.Canciones[0].Etiquetas.Titulo != ficha.Canciones[0].Etiquetas.Titulo {
		t.Error("tocó el disco")
	}
	if pend, _ := s.bib.DiscosSinRevisar(); contiene(pend, disco) {
		t.Error("el disco debía quedar registrado")
	}
}

func contiene(l []int64, x int64) bool {
	for _, v := range l {
		if v == x {
			return true
		}
	}
	return false
}
