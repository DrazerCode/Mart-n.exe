package metadatos

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
)

func TestBuscarPortadaGrande(t *testing.T) {
	var srv *httptest.Server
	srv = httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		switch {
		case r.URL.Path == "/ws/2/release" && strings.Contains(r.URL.Query().Get("query"), "Cobre"):
			json.NewEncoder(w).Encode(map[string]any{"releases": []any{
				map[string]any{"id": "chica", "score": 100, "title": "Cobre", "artist-credit": []any{map[string]any{"name": "Marea"}}},
				map[string]any{"id": "otro", "score": 100, "title": "Otro disco", "artist-credit": []any{map[string]any{"name": "Marea"}}},
			}})
		case r.URL.Path == "/ws/2/release":
			json.NewEncoder(w).Encode(map[string]any{"releases": []any{}})
		case r.URL.Path == "/caa/release/chica/front-1200":
			w.Write(imagenPrueba(t, 300)) // existe, pero chica
		case r.URL.Path == "/caa/release/otro/front-1200":
			t.Error("no debía bajar la portada de otro disco")
		case r.URL.Path == "/itunes/search":
			json.NewEncoder(w).Encode(map[string]any{"results": []any{
				map[string]any{"collectionName": "Cobre (Deluxe Edition)", "artistName": "Marea", "artworkUrl100": srv.URL + "/img/100x100bb.jpg"},
			}})
		case r.URL.Path == "/img/1400x1400bb.jpg":
			w.Write(imagenPrueba(t, 1000))
		default:
			http.NotFound(w, r)
		}
	}))
	defer srv.Close()
	viejo := [3]string{URLMusicBrainz, URLCoverArt, URLITunes}
	URLMusicBrainz, URLCoverArt, URLITunes = srv.URL+"/ws/2/", srv.URL+"/caa/", srv.URL+"/itunes/"
	defer func() { URLMusicBrainz, URLCoverArt, URLITunes = viejo[0], viejo[1], viejo[2] }()

	p, err := BuscarPortadaGrande(context.Background(), "Marea", "Cobre", 600)
	if err != nil || p == nil || p.Fuente != "Apple Music" || p.Ancho != 1000 {
		t.Fatalf("debía venir de Apple: %+v %v", p, err)
	}
	if p, err := BuscarPortadaGrande(context.Background(), "Marea", "Cobre", 200); err != nil || p.Fuente != "MusicBrainz" {
		t.Errorf("con 200 px basta la de MusicBrainz: %+v %v", p, err)
	}
	if p, err := BuscarPortadaGrande(context.Background(), "Marea", "Nada", 600); err != nil || p != nil {
		t.Errorf("no hay: %+v %v", p, err)
	}
	if !mismoDisco("Cobre - Single", "cobre") || mismoDisco("Cobre en vivo", "Cobre") {
		t.Error("mismoDisco")
	}
}
