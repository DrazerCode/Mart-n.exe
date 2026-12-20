package musica

import (
	"bytes"
	"net/http"
	"net/http/httptest"
	"os"
	"strconv"
	"testing"
	"time"
)

// La pista sin voz se guarda por POST, se entrega por GET y TieneSinVoz la ve.
func TestPistaSinVoz(t *testing.T) {
	s, _, ficha, _ := servicioDePrueba(t)
	id := ficha.Canciones[0].ID
	if s.TieneSinVoz(id) {
		t.Fatal("todavía no tiene")
	}
	pcm := make([]byte, 4*5000)
	for i := range pcm {
		pcm[i] = byte(i * 7)
	}
	w := httptest.NewRecorder()
	s.ServeHTTP(w, httptest.NewRequest("POST", "/medios/sinvoz/"+itoa(id), bytes.NewReader(pcm)))
	if w.Code != http.StatusNoContent {
		t.Fatalf("guardar: %d %s", w.Code, w.Body)
	}
	if !s.TieneSinVoz(id) {
		t.Fatal("debía tenerla")
	}
	w = httptest.NewRecorder()
	s.ServeHTTP(w, httptest.NewRequest("GET", "/medios/sinvoz/"+itoa(id), nil))
	if w.Code != 200 || !bytes.HasPrefix(w.Body.Bytes(), []byte("fLaC")) {
		t.Fatalf("entregar: %d", w.Code)
	}
	w = httptest.NewRecorder()
	s.ServeHTTP(w, httptest.NewRequest("GET", "/medios/ia/..%2f..%2fmartin.db", nil))
	if w.Code != 404 {
		t.Errorf("solo los archivos de la IA: %d", w.Code)
	}
}

func itoa(n int64) string { return strconv.FormatInt(n, 10) }

func TestLiberarKaraoke(t *testing.T) {
	s, _, ficha, _ := servicioDePrueba(t)
	pcm := make([]byte, 4*3000)
	for _, c := range ficha.Canciones {
		w := httptest.NewRecorder()
		s.ServeHTTP(w, httptest.NewRequest("POST", "/medios/sinvoz/"+itoa(c.ID), bytes.NewReader(pcm)))
	}
	e := s.EspacioKaraoke()
	if e.Pistas != len(ficha.Canciones) || e.BytesPistas == 0 {
		t.Fatalf("espacio: %+v", e)
	}
	e, err := s.BorrarPistasSinVoz()
	if err != nil || e.Pistas != 0 || s.TieneSinVoz(ficha.Canciones[0].ID) {
		t.Fatalf("tras borrar: %+v %v", e, err)
	}
}

// Las pistas sin usar en 24 horas se borran solas; la recién usada no.
func TestLimpiarSinVoz(t *testing.T) {
	s, _, ficha, _ := servicioDePrueba(t)
	pcm := make([]byte, 4*3000)
	a, b := ficha.Canciones[0].ID, ficha.Canciones[1].ID
	for _, id := range []int64{a, b} {
		s.ServeHTTP(httptest.NewRecorder(), httptest.NewRequest("POST", "/medios/sinvoz/"+itoa(id), bytes.NewReader(pcm)))
	}
	vieja := time.Now().Add(-25 * time.Hour)
	os.Chtimes(s.rutaSinVoz(a), vieja, vieja)
	os.Chtimes(s.rutaSinVoz(b), vieja, vieja)
	if ruta, err := s.bib.RutaCancion(b); err == nil { // la canción es anterior a su pista
		antes := vieja.Add(-time.Hour)
		os.Chtimes(ruta, antes, antes)
	}
	s.ServeHTTP(httptest.NewRecorder(), httptest.NewRequest("GET", "/medios/sinvoz/"+itoa(b), nil)) // usada ahora
	if n := s.limpiarSinVoz(); n != 1 {
		t.Fatalf("borradas: %d", n)
	}
	if _, err := os.Stat(s.rutaSinVoz(a)); err == nil {
		t.Error("la vieja debía borrarse")
	}
	if _, err := os.Stat(s.rutaSinVoz(b)); err != nil {
		t.Error("la recién usada debía quedar")
	}
}
