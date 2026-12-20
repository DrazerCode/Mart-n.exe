package musica

import (
	"net/http/httptest"
	"net/url"
	"os"
	"testing"
)

func TestMuestraSoloDeApple(t *testing.T) {
	s := &Servicio{}
	for _, u := range []string{"https://evil.example.com/a.m4a", "http://audio-ssl.itunes.apple.com/a.m4a", "file:///etc/passwd"} {
		w := httptest.NewRecorder()
		s.ServeHTTP(w, httptest.NewRequest("GET", "/medios/muestra?u="+url.QueryEscape(u), nil))
		if w.Code != 400 {
			t.Fatalf("%s: %d, quería 400", u, w.Code)
		}
	}
}

// Con MUESTRA_VIVO=<url de Apple> se prueba la descarga real.
func TestMuestraVivo(t *testing.T) {
	u := os.Getenv("MUESTRA_VIVO")
	if u == "" {
		t.Skip("MUESTRA_VIVO=<url>")
	}
	s := &Servicio{}
	for i := 0; i < 2; i++ { // la segunda sale de lo guardado
		w := httptest.NewRecorder()
		s.ServeHTTP(w, httptest.NewRequest("GET", "/medios/muestra?u="+url.QueryEscape(u), nil))
		if w.Code != 200 || w.Body.Len() < 100000 || w.Header().Get("Content-Type") != "audio/mp4" {
			t.Fatalf("vuelta %d: %d, %d bytes, %s", i, w.Code, w.Body.Len(), w.Header().Get("Content-Type"))
		}
	}
	w := httptest.NewRecorder()
	r := httptest.NewRequest("GET", "/medios/muestra?u="+url.QueryEscape(u), nil)
	r.Header.Set("Range", "bytes=0-99")
	s.ServeHTTP(w, r)
	if w.Code != 206 || w.Body.Len() != 100 {
		t.Fatalf("rango: %d %d", w.Code, w.Body.Len())
	}
}
