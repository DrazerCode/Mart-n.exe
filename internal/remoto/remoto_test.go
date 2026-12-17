package remoto

import (
	"bufio"
	"io"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"testing/fstest"
	"time"
)

type sinPortadas struct{}

func (sinPortadas) RutaPortada(string, int) string { return "" }
func (sinPortadas) Discos() (any, error)           { return []map[string]any{{"id": 7}}, nil }
func (sinPortadas) Canciones(d int64) (any, error) { return []map[string]any{{"disco": d}}, nil }
func (sinPortadas) RutaCancion(id int64) (string, error) {
	if id != 3 {
		return "", os.ErrNotExist
	}
	return cancionPrueba, nil
}

var cancionPrueba string

func TestRemoto(t *testing.T) {
	archivos := fstest.MapFS{
		"remoto/index.html": {Data: []byte("<!DOCTYPE html>teléfono")},
		"js/go.js":          {Data: []byte("secreto")},
		"fuentes/a.woff2":   {Data: []byte("fuente")},
	}
	ordenes := make(chan Orden, 8)
	cancionPrueba = filepath.Join(t.TempDir(), "a.mp3")
	os.WriteFile(cancionPrueba, []byte("0123456789"), 0o600)
	s := Nuevo(t.TempDir(), archivos, sinPortadas{}, func(o Orden) { ordenes <- o })
	srv := httptest.NewServer(s)
	defer srv.Close()
	clave := s.ajustes.Clave

	estado := func(url string) int {
		r, err := http.Get(srv.URL + url)
		if err != nil {
			t.Fatal(err)
		}
		r.Body.Close()
		return r.StatusCode
	}
	if c := estado("/otra/"); c != 404 {
		t.Errorf("sin clave: %d, quería 404", c)
	}
	if c := estado("/" + clave + "/"); c != 200 {
		t.Errorf("página: %d", c)
	}
	if c := estado("/" + clave + "/js/go.js"); c != 404 {
		t.Errorf("archivo no permitido: %d, quería 404", c)
	}
	if c := estado("/" + clave + "/remoto/"); c != 200 { // redirige a la página
		t.Errorf("remoto/: %d", c)
	}
	for url, quiero := range map[string]string{"/discos": `[{"id":7}]`, "/disco/7": `[{"disco":7}]`} {
		r, err := http.Get(srv.URL + "/" + clave + url)
		if err != nil {
			t.Fatal(err)
		}
		b, _ := io.ReadAll(r.Body)
		r.Body.Close()
		if strings.TrimSpace(string(b)) != quiero {
			t.Errorf("%s: %s", url, b)
		}
	}
	if c := estado("/" + clave + "/disco/x"); c != 404 {
		t.Errorf("disco inválido: %d", c)
	}
	// Audio: por partes (Range), como lo pide Safari.
	pedido, _ := http.NewRequest("GET", srv.URL+"/"+clave+"/audio/3", nil)
	pedido.Header.Set("Range", "bytes=2-4")
	ra, err := http.DefaultClient.Do(pedido)
	if err != nil {
		t.Fatal(err)
	}
	trozo, _ := io.ReadAll(ra.Body)
	ra.Body.Close()
	if ra.StatusCode != 206 || string(trozo) != "234" {
		t.Errorf("audio por partes: %d %q", ra.StatusCode, trozo)
	}
	if c := estado("/" + clave + "/audio/4"); c != 404 {
		t.Errorf("audio inexistente: %d", c)
	}
	if c := estado("/fuentes/a.woff2"); c != 200 {
		t.Errorf("fuente: %d", c)
	}

	// Estado en vivo: al conectarse llega «hola» y luego lo que se publica.
	r, err := http.Get(srv.URL + "/" + clave + "/estado")
	if err != nil {
		t.Fatal(err)
	}
	defer r.Body.Close()
	if o := <-ordenes; o.Accion != "hola" {
		t.Fatalf("primera orden %q", o.Accion)
	}
	if !s.Escuchando() {
		t.Fatal("no cuenta al teléfono conectado")
	}
	s.Publicar([]byte(`{"sonando":true}`))
	linea := make(chan string, 1)
	go func() {
		l, _ := bufio.NewReader(r.Body).ReadString('\n')
		linea <- l
	}()
	select {
	case l := <-linea:
		if strings.TrimSpace(l) != `data: {"sonando":true}` {
			t.Errorf("evento %q", l)
		}
	case <-time.After(2 * time.Second):
		t.Fatal("no llegó el estado")
	}

	// Órdenes.
	p, _ := http.Post(srv.URL+"/"+clave+"/orden", "application/json", strings.NewReader(`{"accion":"volumen","valor":0.5}`))
	p.Body.Close()
	if p.StatusCode != 204 {
		t.Fatalf("orden: %d", p.StatusCode)
	}
	if o := <-ordenes; o.Accion != "volumen" || string(o.Valor) != "0.5" {
		t.Errorf("orden recibida %+v", o)
	}

	// /ahora: el último estado de una vez, y cuenta como alguien mirando.
	ra2, _ := http.Get(srv.URL + "/" + clave + "/ahora")
	b2, _ := io.ReadAll(ra2.Body)
	ra2.Body.Close()
	if string(b2) != `{"sonando":true}` {
		t.Errorf("ahora: %s", b2)
	}

	// Nueva clave: la dirección vieja deja de servir.
	s.NuevaClave()
	if c := estado("/" + clave + "/"); c != 404 {
		t.Errorf("clave vieja: %d, quería 404", c)
	}
}
