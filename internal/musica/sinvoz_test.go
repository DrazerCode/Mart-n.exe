package musica

import (
	"bytes"
	"net/http"
	"net/http/httptest"
	"strconv"
	"testing"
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
