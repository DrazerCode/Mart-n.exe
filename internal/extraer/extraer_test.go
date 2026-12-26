package extraer

import (
	"archive/zip"
	"bytes"
	"context"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"errors"
	"image"
	"image/jpeg"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"
)

func TestVideo(t *testing.T) {
	const id = "abcDEF_12-3"
	for _, u := range []string{
		"https://www.youtube.com/watch?v=" + id + "&list=PL123&t=3s", "youtu.be/" + id + "?si=x", "https://music.youtube.com/watch?v=" + id,
		"https://m.youtube.com/shorts/" + id, " https://YouTube.com/live/" + id + " ",
	} {
		if r, err := Video(u); err != nil || r != id {
			t.Errorf("%s: %q %v", u, r, err)
		}
	}
	for _, u := range []string{"", "hola", "https://www.youtube.com/", "https://www.youtube.com/watch?v=corto", "https://open.spotify.com/track/" + id,
		"https://youtube.com.malo.cl/watch?v=" + id, "file:///c:/x", "--exec=calc", "https://www.youtube.com/@canal/videos"} {
		if r, err := Video(u); err == nil {
			t.Errorf("%s debía fallar: %q", u, r)
		}
	}
}

func TestDelTitulo(t *testing.T) {
	for _, c := range [][4]string{
		{"Los Uno - Canción Dos (Official Video)", "Canal", "Los Uno", "Canción Dos"},
		{"Los Uno – Canción [Video Oficial HD]", "Canal", "Los Uno", "Canción"},
		{"Canción (en vivo)", "Los Uno - Topic", "Los Uno", "Canción (en vivo)"},
		{"Canción", "LosUnoVEVO", "LosUno", "Canción"},
		{"Bla-bla", "Canal", "Canal", "Bla-bla"},
		{"(Audio)", "Canal", "Canal", "(Audio)"},
	} {
		if a, b := DelTitulo(c[0], c[1]); a != c[2] || b != c[3] {
			t.Errorf("%q: %q / %q", c[0], a, b)
		}
	}
}

func TestLeerInfo(t *testing.T) {
	i, err := leerInfo([]byte(`{"title":"X - Y","track":"Tema","artists":["A","B"],"album":"Disco","release_year":1999,"duration":61.5,"channel":"A - Topic"}`))
	if err != nil || i != (Info{"Tema", "A, B", "Disco", 1999, 61500}) {
		t.Errorf("%+v %v", i, err)
	}
	i, err = leerInfo([]byte(`{"title":"X - Y (Lyrics)","track":null,"release_year":null,"duration":10,"channel":"Canal"}`))
	if err != nil || i != (Info{"Y", "X", "", 0, 10000}) {
		t.Errorf("%+v %v", i, err)
	}
	if _, err := leerInfo([]byte(`{"title":"X","is_live":true}`)); err == nil {
		t.Error("en vivo debía fallar")
	}
}

func TestExplicar(t *testing.T) {
	var v ErrVideo
	if e := explicar(context.Background(), "ERROR: [youtube] x: Private video. Sign in", nil); !errors.As(e, &v) {
		t.Error(e)
	}
	if e := explicar(context.Background(), "algo\nERROR: [youtube] x: nsig extraction failed\n", nil); errors.As(e, &v) || !strings.Contains(e.Error(), "nsig") {
		t.Error(e)
	}
}

// Un GitHub falso con las tres herramientas.
type github struct {
	archivos map[string][]byte
	bajadas  map[string]int
	danar    bool
}

func (g *github) montar(t *testing.T) {
	var s *httptest.Server
	s = httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if n, ok := strings.CutPrefix(r.URL.Path, "/bajar/"); ok {
			g.bajadas[n]++
			w.Write(g.archivos[n])
			return
		}
		var lista []archivo
		for n, d := range g.archivos {
			suma := sha256.Sum256(d)
			if g.danar {
				suma[0]++
			}
			lista = append(lista, archivo{n, int64(len(d)), "sha256:" + hex.EncodeToString(suma[:]), s.URL + "/bajar/" + n})
		}
		json.NewEncoder(w).Encode(map[string]any{"assets": lista})
	}))
	antesURL, antesSistema := URLGitHub, delSistema
	URLGitHub, delSistema = s.URL, false
	t.Cleanup(func() { s.Close(); URLGitHub, delSistema = antesURL, antesSistema })
}

func comprimir(t *testing.T, archivos ...string) []byte {
	var b bytes.Buffer
	z := zip.NewWriter(&b)
	for _, n := range archivos {
		w, err := z.Create(n)
		if err != nil {
			t.Fatal(err)
		}
		w.Write([]byte("programa " + n))
	}
	z.Close()
	return b.Bytes()
}

func TestPreparar(t *testing.T) {
	g := &github{bajadas: map[string]int{}, archivos: map[string][]byte{
		"yt-dlp.exe":              []byte("uno"),
		herramientas[1].archivo:   comprimir(t, "deno.exe"),
		herramientas[2].archivo:   comprimir(t, "ff/bin/ffmpeg.exe", "ff/bin/avcodec.dll", "ff/bin/ffplay.exe", "../../fuera.dll", "ff/LICENSE.txt"),
		"otro archivo cualquiera": []byte("x"),
	}}
	g.montar(t)
	raiz := t.TempDir()
	c := filepath.Join(raiz, "a", "extractor")
	g.danar = true
	if err := Preparar(context.Background(), c, nil); err == nil || Listo(c) {
		t.Fatalf("con la suma mala no debe quedar nada: %v", err)
	}
	g.danar = false
	g.bajadas = map[string]int{}
	var hecho, total int64
	if err := Preparar(context.Background(), c, func(h, x int64) { hecho, total = h, x }); err != nil || !Listo(c) {
		t.Fatal(err)
	}
	if hecho != total || total == 0 {
		t.Errorf("avance %d de %d", hecho, total)
	}
	for n, debe := range map[string]bool{"ffmpeg/avcodec.dll": true, "ffmpeg/fuera.dll": true, "ffmpeg/ffplay.exe": false, "ffmpeg.nueva": false, "../../fuera.dll": false} {
		if _, err := os.Stat(filepath.Join(c, n)); (err == nil) != debe {
			t.Errorf("%s: %v", n, err)
		}
	}
	// Recién revisado: no vuelve a bajar. Renovar sin versión nueva, tampoco.
	Preparar(context.Background(), c, nil)
	if Renovar(context.Background(), c, nil) || g.bajadas["yt-dlp.exe"] != 1 {
		t.Errorf("bajadas: %v", g.bajadas)
	}
	// Sale un yt-dlp nuevo.
	g.archivos["yt-dlp.exe"] = []byte("dos")
	if !Renovar(context.Background(), c, nil) {
		t.Error("debía renovarse")
	}
	if d, _ := os.ReadFile(filepath.Join(c, "yt-dlp", "yt-dlp.exe")); string(d) != "dos" {
		t.Errorf("%q", d)
	}
	if g.bajadas[herramientas[2].archivo] != 1 {
		t.Error("FFmpeg no tocaba")
	}
	// Al día siguiente y sin internet: sigue con lo que hay.
	datos, _ := json.Marshal(instalada{"x", time.Now().Add(-48 * time.Hour)})
	os.WriteFile(filepath.Join(c, "yt-dlp", "version.json"), datos, 0o644)
	URLGitHub = "http://127.0.0.1:1"
	if err := Preparar(context.Background(), c, nil); err != nil {
		t.Error(err)
	}
}

func TestPortada(t *testing.T) {
	var b bytes.Buffer
	jpeg.Encode(&b, image.NewRGBA(image.Rect(0, 0, 320, 180)), nil)
	s := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Path != "/vi/abc/mqdefault.jpg" {
			http.NotFound(w, r)
			return
		}
		w.Write(b.Bytes())
	}))
	defer s.Close()
	antes := URLImagenes
	URLImagenes = s.URL
	defer func() { URLImagenes = antes }()
	c, _, err := image.DecodeConfig(bytes.NewReader(Portada(context.Background(), "abc")))
	if err != nil || c.Width != 180 || c.Height != 180 {
		t.Error(c, err)
	}
	if Portada(context.Background(), "nada") != nil {
		t.Error("sin portada")
	}
}
