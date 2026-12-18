package metadatos

import (
	"archive/zip"
	"bytes"
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
)

// Una edición de MusicBrainz de mentira: 4 pistas, con sello y género.
var edicionFalsa = map[string]any{
	"id": "ed-1", "title": "Hilo de cobre", "status": "Official", "date": "2023-05-02", "country": "CL",
	"artist-credit": []any{map[string]any{"name": "Marea Lenta", "artist": map[string]any{"id": "art-1", "name": "Marea Lenta"}}},
	"release-group": map[string]any{"id": "gr-1", "primary-type": "Album", "first-release-date": "2023-05-02"},
	"genres":        []any{map[string]any{"name": "alternative rock", "count": 3}},
	"label-info":    []any{map[string]any{"label": map[string]any{"name": "Discos del Sur"}}},
	"media": []any{map[string]any{"position": 1, "format": "Digital Media", "track-count": 4, "tracks": []any{
		map[string]any{"position": 1, "title": "Luz de calle", "length": 200000, "recording": map[string]any{"id": "rec-1"}},
		map[string]any{"position": 2, "title": "Volver a Valdivia", "length": 180000, "recording": map[string]any{"id": "rec-2"}},
		map[string]any{"position": 3, "title": "Hilo de cobre", "length": 240000, "recording": map[string]any{"id": "rec-3"}},
		map[string]any{"position": 4, "title": "Corta distancia (feat. Ana)", "length": 150000, "recording": map[string]any{"id": "rec-4"},
			"artist-credit": []any{map[string]any{"name": "Marea Lenta", "joinphrase": " feat. "}, map[string]any{"name": "Ana"}}},
	}}},
}

func servidorFalso(t *testing.T) {
	t.Helper()
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.Header.Get("User-Agent") == "" {
			t.Error("falta el agente de usuario")
		}
		switch {
		case r.URL.Path == "/ws/2/release" && strings.Contains(r.URL.Query().Get("query"), "Hilo de cobre"):
			json.NewEncoder(w).Encode(map[string]any{"releases": []any{
				map[string]any{"id": "ed-1", "score": 100, "title": "Hilo de cobre", "status": "Official", "track-count": 4,
					"release-group": map[string]any{"primary-type": "Album"}},
				map[string]any{"id": "ed-2", "score": 90, "title": "Hilo de cobre (en vivo)", "status": "Official", "track-count": 12,
					"release-group": map[string]any{"primary-type": "Album", "secondary-types": []string{"Live"}}},
			}})
		case r.URL.Path == "/ws/2/release/ed-1":
			json.NewEncoder(w).Encode(edicionFalsa)
		case r.URL.Path == "/caa/release/ed-1/front-1200":
			w.Write(imagenPrueba(t, 32))
		default:
			http.NotFound(w, r)
		}
	}))
	t.Cleanup(srv.Close)
	viejo := [3]string{URLMusicBrainz, URLCoverArt, URLAcoustID}
	URLMusicBrainz, URLCoverArt = srv.URL+"/ws/2/", srv.URL+"/caa/"
	t.Cleanup(func() { URLMusicBrainz, URLCoverArt, URLAcoustID = viejo[0], viejo[1], viejo[2] })
}

func TestBuscarDiscoPorTexto(t *testing.T) {
	servidorFalso(t)
	// Archivos «descargados»: sin títulos buenos y con el orden revuelto.
	pistas := []Pista{
		{ID: 10, Ruta: "/m/track03.mp3", DuracionMs: 240500, Etiquetas: Etiquetas{Titulo: "track03", Disco: "Hilo de cobre", Artista: "Marea Lenta", Pista: 3}},
		{ID: 11, Ruta: "/m/02 - Volver a valdivia.mp3", DuracionMs: 179000, Etiquetas: Etiquetas{Disco: "Hilo de cobre", Artista: "Marea Lenta", Compositor: "Ana Marea"}},
		{ID: 12, Ruta: "/m/x.mp3", DuracionMs: 201000, Etiquetas: Etiquetas{Titulo: "Luz de Calle", Disco: "Hilo de cobre"}},
	}
	b := &Buscador{} // sin clave: solo texto
	props, notas, err := b.BuscarDisco(context.Background(), pistas)
	if err != nil {
		t.Fatal(err)
	}
	if len(props) != 1 {
		t.Fatalf("se esperaba 1 propuesta (la en vivo no se pide completa o no calza): %+v %v", props, notas)
	}
	p := props[0]
	if p.EdicionID != "ed-1" || p.Anio != 2023 || p.Pais != "CL" || p.Coincidencia != 75 || p.PorHuella {
		t.Errorf("propuesta: %+v", p)
	}
	porID := map[int64]Etiquetas{}
	for _, s := range p.Canciones {
		if !s.Encontrada {
			t.Errorf("canción %d sin emparejar", s.ID)
		}
		porID[s.ID] = s.Etiquetas
	}
	if e := porID[10]; e.Titulo != "Hilo de cobre" || e.Pista != 3 || e.TotalPistas != 4 || e.Genero != "Alternative Rock" || e.Sello != "Discos del Sur" {
		t.Errorf("pista 10: %+v", e)
	}
	if e := porID[11]; e.Titulo != "Volver a Valdivia" || e.Pista != 2 || e.Compositor != "Ana Marea" {
		t.Errorf("pista 11 (por nombre de archivo y duración; conserva el compositor): %+v", e)
	}
	if e := porID[12]; e.Titulo != "Luz de calle" || e.Pista != 1 || e.ArtistaDisco != "Marea Lenta" || e.NumDisco != 0 {
		t.Errorf("pista 12: %+v", e)
	}
	if len(notas) == 0 || !strings.Contains(notas[0], "AcoustID") {
		t.Errorf("debería avisar que falta la clave: %v", notas)
	}

	datos, err := DescargarPortada(context.Background(), "ed-1", "gr-1")
	if err != nil || len(datos) == 0 {
		t.Errorf("portada: %v", err)
	}
	if _, err := DescargarPortada(context.Background(), "otra", ""); err == nil {
		t.Error("se esperaba error sin portada")
	}
}

func TestNadaQueBuscar(t *testing.T) {
	servidorFalso(t)
	props, _, err := (&Buscador{}).BuscarDisco(context.Background(), []Pista{{ID: 1, Ruta: "/m/zzz.mp3", Etiquetas: Etiquetas{Disco: "Inexistente"}}})
	if err != nil || len(props) != 0 {
		t.Errorf("%+v %v", props, err)
	}
}

func TestTextos(t *testing.T) {
	if a, ti := AdivinarDeNombre("/x/03 - Los Bunkers - Bailando solo (Official Video).mp3"); a != "Los Bunkers" || ti != "Bailando solo" {
		t.Errorf("%q %q", a, ti)
	}
	if normal("Corta Distancia (feat. Ana)") != "corta distancia" || normal("Canción ¡Ñandú!") != "cancion nandu" {
		t.Errorf("%q %q", normal("Corta Distancia (feat. Ana)"), normal("Canción ¡Ñandú!"))
	}
	if got := repartidas(10, 3); len(got) != 3 || got[0] != 0 || got[2] != 9 {
		t.Error(got)
	}
}

func TestExtraerDeZip(t *testing.T) {
	var buf bytes.Buffer
	zw := zip.NewWriter(&buf)
	w, _ := zw.Create("chromaprint/fpcalc.exe")
	w.Write([]byte("binario"))
	zw.Close()
	b, err := extraer(buf.Bytes(), "fpcalc.exe")
	if err != nil || string(b) != "binario" {
		t.Errorf("%q %v", b, err)
	}
}

func TestSeguraYAplicar(t *testing.T) {
	if !Segura(Propuesta{PorHuella: true, Coincidencia: 90}) || Segura(Propuesta{PorHuella: true, Coincidencia: 80}) {
		t.Fatal("por huella: desde 90 %")
	}
	if Segura(Propuesta{Coincidencia: 95}) || !Segura(Propuesta{Coincidencia: 100}) {
		t.Fatal("por nombre: solo 100 %")
	}
	actuales := map[int64]Etiquetas{
		1: {Titulo: "pista 1", Genero: "Rock", Compositor: "Jorge"},
		2: {Titulo: "pista 2"},
	}
	p := Propuesta{Canciones: []Sugerida{
		{ID: 1, Encontrada: true, Etiquetas: Etiquetas{Titulo: "Luz", Disco: "Cobre", Anio: 2023, Genero: "Pop"}},
		{ID: 2, Encontrada: false, Etiquetas: Etiquetas{Titulo: "Otra", Disco: "Cobre", Anio: 2023, Genero: "Pop"}},
		{ID: 9, Encontrada: true, Etiquetas: Etiquetas{Titulo: "No está"}},
	}}
	n, cambios := AplicarPropuesta(actuales, p)
	if n[1].Titulo != "Luz" || n[2].Titulo != "pista 2" || n[2].Disco != "Cobre" || n[1].Genero != "Rock" || n[1].Compositor != "Jorge" {
		t.Fatalf("aplicado mal: %+v", n)
	}
	if n[2].Genero != "Pop" {
		t.Fatal("el género vacío se rellena")
	}
	if cambios != 4 || actuales[1].Titulo != "pista 1" || len(n) != 2 {
		t.Fatalf("cambios = %d, actuales tocadas o sobra una: %+v", cambios, n)
	}
}
