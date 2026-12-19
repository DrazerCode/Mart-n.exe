package musica

import (
	"bytes"
	"context"
	"encoding/json"
	"image"
	"image/png"
	"net/http"
	"net/http/httptest"
	"testing"

	"github.com/DrazerCode/Mart-n.exe/internal/biblioteca"
	"github.com/DrazerCode/Mart-n.exe/internal/metadatos"
)

func pngDe(t *testing.T, lado int) []byte {
	t.Helper()
	img := image.NewRGBA(image.Rect(0, 0, lado, lado))
	for i := range img.Pix {
		img.Pix[i] = byte(i * 7)
	}
	var b bytes.Buffer
	if err := png.Encode(&b, img); err != nil {
		t.Fatal(err)
	}
	return b.Bytes()
}

// Un disco con portada chica toma la grande de Apple Music; uno ya grande queda igual.
func TestMejorarPortadaDe(t *testing.T) {
	s, disco, ficha, _ := servicioDePrueba(t)
	artista, titulo := s.bib.NombreDisco(disco)
	var srv *httptest.Server
	srv = httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		switch r.URL.Path {
		case "/ws/2/release":
			json.NewEncoder(w).Encode(map[string]any{"releases": []any{}})
		case "/itunes/search":
			json.NewEncoder(w).Encode(map[string]any{"results": []any{map[string]any{
				"collectionName": titulo, "artistName": artista, "artworkUrl100": srv.URL + "/img/100x100bb.jpg"}}})
		case "/img/1400x1400bb.jpg":
			w.Write(pngDe(t, 1000))
		default:
			http.NotFound(w, r)
		}
	}))
	defer srv.Close()
	viejo := [3]string{metadatos.URLMusicBrainz, metadatos.URLCoverArt, metadatos.URLITunes}
	metadatos.URLMusicBrainz, metadatos.URLCoverArt, metadatos.URLITunes = srv.URL+"/ws/2/", srv.URL+"/caa/", srv.URL+"/itunes/"
	defer func() {
		metadatos.URLMusicBrainz, metadatos.URLCoverArt, metadatos.URLITunes = viejo[0], viejo[1], viejo[2]
	}()

	// Portada chica de partida.
	chica, _, _, _ := metadatos.PrepararPortada(pngDe(t, 200))
	var cambios []biblioteca.CambioEtiquetas
	for _, c := range ficha.Canciones {
		cambios = append(cambios, biblioteca.CambioEtiquetas{ID: c.ID, Etiquetas: c.Etiquetas})
	}
	res, err := s.bib.GuardarMetadatos(disco, cambios, chica)
	if err != nil || res.Guardadas == 0 {
		t.Fatalf("guardar: %+v %v", res, err)
	}
	ok, err := MejorarPortadaDe(context.Background(), s.bib, t.TempDir(), res.Disco, false)
	if err != nil || !ok {
		t.Fatalf("debía mejorarse: %v %v", ok, err)
	}
	lista, _ := s.bib.Mejoras()
	if len(lista) != 1 || lista[0].Fuente != "Apple Music" || lista[0].AntesLado != 200 || lista[0].DespuesLado < 600 || !lista[0].TieneVieja {
		t.Fatalf("mejoras: %+v", lista)
	}
	f, _ := s.bib.FichaDisco(lista[0].Disco)
	if e := f.Canciones[0].Etiquetas; min(e.PortadaAncho, e.PortadaAlto) < 600 {
		t.Errorf("la portada debía quedar grande: %dx%d", e.PortadaAncho, e.PortadaAlto)
	}
	// Ya está grande: la segunda pasada no hace nada.
	if ok, _ := MejorarPortadaDe(context.Background(), s.bib, t.TempDir(), lista[0].Disco, false); ok {
		t.Error("una portada grande no se toca")
	}
	if _, err := s.bib.DeshacerMejora(lista[0].ID); err != nil {
		t.Fatal(err)
	}
	f, _ = s.bib.FichaDisco(lista[0].Disco)
	if e := f.Canciones[0].Etiquetas; min(e.PortadaAncho, e.PortadaAlto) != 200 {
		t.Errorf("deshacer debía volver a la chica: %dx%d", e.PortadaAncho, e.PortadaAlto)
	}
}
