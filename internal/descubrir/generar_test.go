package descubrir

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"net/url"
	"strings"
	"testing"
)

// Servidor falso: ListenBrainz da parecidos pero pide clave para la popularidad
// (como pasa de verdad desde 2025); Apple da canciones y discos.
func servidorFalso(t *testing.T) {
	parecidos := map[string][]Parecido{
		"mbid-soda": {{"mbid-cerati", "Gustavo Cerati", 900}, {"mbid-tacvba", "Café Tacvba", 700}, {"mbid-prisioneros", "Los Prisioneros", 650}},
		"mbid-rh":   {{"mbid-muse", "Muse", 1000}, {"mbid-cold", "Coldplay", 900}},
	}
	for i := 0; i < 25; i++ { // relleno para que haya «arriesgados» (puesto ≥ 20)
		parecidos["mbid-rh"] = append(parecidos["mbid-rh"], Parecido{"mbid-x" + string(rune('a'+i)), "Banda " + string(rune('A'+i)), 300 - i})
	}
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		switch {
		case strings.HasPrefix(r.URL.Path, "/labs/similar-artists/json"):
			json.NewEncoder(w).Encode(parecidos[r.URL.Query().Get("artist_mbids")])
		case strings.HasPrefix(r.URL.Path, "/lb/popularity/"):
			w.WriteHeader(401)
			w.Write([]byte(`{"code":401}`))
		case r.URL.Path == "/apple/search":
			q, _ := url.ParseQuery(r.URL.RawQuery)
			artista := q.Get("term")
			if q.Get("entity") == "album" {
				json.NewEncoder(w).Encode(map[string]any{"results": []map[string]any{
					{"artistName": artista, "collectionName": artista + " Single", "trackCount": 1},
					{"artistName": artista, "collectionName": "Gran Disco", "trackCount": 11, "collectionViewUrl": "https://music.apple.com/cl/album/1", "artworkUrl100": "https://img/100x100bb.jpg", "releaseDate": "1999-01-01T00:00:00Z"},
				}})
				return
			}
			if q.Get("attribute") == "artistTerm" {
				json.NewEncoder(w).Encode(map[string]any{"results": []map[string]any{
					{"artistName": artista, "trackName": "Éxito", "collectionName": "Gran Disco", "previewUrl": "https://audio/1.m4a", "trackViewUrl": "https://music.apple.com/cl/x", "artworkUrl100": "https://img/100x100bb.jpg", "primaryGenreName": "Rock en español"},
				}})
				return
			}
			// muestra de un disco: «artista disco»
			json.NewEncoder(w).Encode(map[string]any{"results": []map[string]any{}})
		default:
			t.Errorf("ruta inesperada %s", r.URL.Path)
		}
	}))
	t.Cleanup(srv.Close)
	URLLabs, URLListenBrainz, URLITunes = srv.URL+"/labs/", srv.URL+"/lb/", srv.URL+"/apple/"
}

func TestGenerar(t *testing.T) {
	servidorFalso(t)
	p := Pedido{
		Gustos:  []Gusto{{"Soda Stereo", "mbid-soda", 1}, {"Radiohead", "mbid-rh", 0.5}},
		Tienes:  map[string]bool{"los prisioneros": true},
		Evitar:  map[string]bool{"coldplay": true},
		Semilla: 3, Canciones: 4, Discos: 3, PeriodoC: "2026-12-20", PeriodoD: "2026-W51",
	}
	canciones, discos, err := Generar(context.Background(), p)
	if err != nil {
		t.Fatal(err)
	}
	if len(canciones) != 4 || len(discos) != 3 {
		t.Fatalf("canciones %d, discos %d", len(canciones), len(discos))
	}
	vistos := map[string]bool{}
	seguras, puentes := 0, map[string]bool{}
	for _, d := range append(canciones, discos...) {
		if d.Artista == "Los Prisioneros" || d.Artista == "Coldplay" {
			t.Fatalf("recomendó algo que ya tienes o que se descartó: %+v", d)
		}
		if vistos[d.Artista] {
			t.Fatalf("artista repetido: %s", d.Artista)
		}
		vistos[d.Artista] = true
		if d.Segura {
			seguras++
		}
		puentes[d.Puente] = true
		if d.Enlaces["youtube"] == "" || d.Enlaces["apple"] == "" || d.Motivo == "" || d.Portada == "" {
			t.Fatalf("faltan datos: %+v", d)
		}
	}
	if canciones[0].Muestra == "" || !strings.Contains(canciones[0].Portada, "300x300bb") || canciones[0].Periodo != "2026-12-20" {
		t.Fatalf("canción: %+v", canciones[0])
	}
	if discos[0].Titulo != "Gran Disco" || discos[0].Anio != 1999 || discos[0].Enlaces["apple"] != "https://music.apple.com/cl/album/1" {
		t.Fatalf("disco: %+v", discos[0])
	}
	if !puentes["Soda Stereo"] || !puentes["Radiohead"] {
		t.Fatalf("debían mezclarse tus artistas: %v", puentes)
	}
	if last := canciones[3]; last.Segura || last.Afinidad >= 70 {
		t.Fatalf("la última canción debía ser arriesgada: %+v", last)
	}
	if seguras != 5 {
		t.Fatalf("seguras: %d (3 canciones + 2 discos)", seguras)
	}
}
