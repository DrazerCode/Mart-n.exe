package metadatos

import (
	"context"
	"encoding/json"
	"errors"
	"net/http"
	"net/http/httptest"
	"os"
	"testing"

	"github.com/dhowden/tag"
)

func TestLetraIdaYVuelta(t *testing.T) {
	letras := []string{
		"[00:01.00] Corazón de tiza\n[00:05.50] y otra línea",
		"[00:02.00] 漢字もある\n[00:04.00] Ñandú",
	}
	for _, n := range []string{"gemela.mp3", "gemela.flac"} {
		for _, l := range letras {
			ruta := copia(t, "../biblioteca/testdata/flac/"+n)
			antes, _ := Leer(ruta)
			if err := EscribirLetra(ruta, l); err != nil {
				t.Fatalf("%s: %v", n, err)
			}
			if got := LeerLetra(ruta); got != l {
				t.Errorf("%s: leída %q, quería %q", n, got, l)
			}
			// El escáner lee con dhowden/tag: también debe ver la letra.
			f, _ := os.Open(ruta)
			m, err := tag.ReadFrom(f)
			f.Close()
			if err != nil || m.Lyrics() == "" {
				t.Errorf("%s: dhowden no ve la letra (%v)", n, err)
			}
			// El resto de las etiquetas no cambia, y editar metadatos conserva la letra.
			despues, _ := Leer(ruta)
			if despues.Titulo != antes.Titulo || despues.Artista != antes.Artista {
				t.Errorf("%s: cambió otra etiqueta: %+v", n, despues)
			}
			despues.Genero = "Otro"
			if err := Escribir(ruta, despues, nil); err != nil {
				t.Fatal(err)
			}
			if LeerLetra(ruta) != l {
				t.Errorf("%s: editar metadatos borró la letra", n)
			}
			if err := EscribirLetra(ruta, ""); err != nil || LeerLetra(ruta) != "" {
				t.Errorf("%s: no se borró la letra", n)
			}
		}
	}
}

func TestBuscarLetra(t *testing.T) {
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		q := r.URL.Query()
		switch {
		case r.URL.Path == "/api/get" && q.Get("track_name") == "Luz de calle":
			json.NewEncoder(w).Encode(map[string]any{"trackName": "Luz de calle", "duration": 200, "syncedLyrics": "[00:01.00] hola", "plainLyrics": "hola"})
		case r.URL.Path == "/api/get":
			w.WriteHeader(404)
		case r.URL.Path == "/api/search" && q.Get("track_name") == "Volver a Valdivia":
			json.NewEncoder(w).Encode([]map[string]any{
				{"trackName": "Volver a Valdivia (en vivo)", "duration": 181, "syncedLyrics": "[00:01.00] en vivo"},
				{"trackName": "Volver a Valdivia", "duration": 300, "syncedLyrics": "[00:01.00] otra duración"},
				{"trackName": "Volver a Valdivia", "duration": 181, "plainLyrics": "simple"},
				{"trackName": "Volver a Valdivia", "duration": 179, "syncedLyrics": "[00:01.00] buena", "plainLyrics": "buena"},
			})
		default:
			json.NewEncoder(w).Encode([]any{})
		}
	}))
	defer srv.Close()
	viejo := URLLRCLIB
	URLLRCLIB = srv.URL + "/api/"
	defer func() { URLLRCLIB = viejo }()
	ctx := context.Background()
	if l, err := BuscarLetra(ctx, "Marea Lenta", "Luz de calle", "Hilo de cobre", 200); err != nil || l.Sincronizada != "[00:01.00] hola" {
		t.Errorf("exacta: %+v %v", l, err)
	}
	if l, err := BuscarLetra(ctx, "Marea Lenta", "Volver a Valdivia", "", 180); err != nil || l.Sincronizada != "[00:01.00] buena" {
		t.Errorf("búsqueda: %+v %v", l, err)
	}
	if l, err := BuscarLetra(ctx, "Marea Lenta", "No existe", "", 180); err != nil || l.Encontrada() {
		t.Errorf("no existe: %+v %v", l, err)
	}
	URLLRCLIB = "http://127.0.0.1:1/api/"
	if _, err := BuscarLetra(ctx, "A", "B", "", 0); !errors.Is(err, ErrSinRed) {
		t.Errorf("sin red: %v", err)
	}
}
