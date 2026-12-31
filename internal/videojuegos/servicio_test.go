package videojuegos

import (
	"os"
	"os/exec"
	"testing"
	"time"

	"net/http"
	"net/http/httptest"
	"path/filepath"
)

// El propio programa de pruebas hace de emulador: así sirve igual en Windows y Linux.
func TestMain(m *testing.M) {
	switch os.Getenv("EMULADOR_FALSO") {
	case "juega":
		time.Sleep(1200 * time.Millisecond)
		os.Exit(0)
	case "falla":
		os.Exit(1)
	}
	os.Exit(m.Run())
}

func preparar(t *testing.T) (*Servicio, int64, chan Partida) {
	t.Helper()
	dir := t.TempDir()
	os.WriteFile(filepath.Join(dir, "Doom (U).smc"), []byte("doom"), 0o644)
	s := NuevoServicio(t.TempDir())
	c, err := s.catalogo()
	if err != nil {
		t.Fatal(err)
	}
	if err := c.AgregarCarpeta(dir); err != nil {
		t.Fatal(err)
	}
	if _, err := c.Leer(); err != nil { // sin buscar portadas
		t.Fatal(err)
	}
	l, _ := s.Juegos()
	fin := make(chan Partida, 1)
	emitir = func(_ string, datos any) { fin <- datos.(Partida) }
	return s, l[0].ID, fin
}

func abrir(t *testing.T, s *Servicio, id int64, modo string) {
	t.Helper()
	orden := exec.Command(os.Args[0])
	orden.Env = append(os.Environ(), "EMULADOR_FALSO="+modo)
	if err := orden.Start(); err != nil {
		t.Fatal(err)
	}
	s.jugando = id
	s.tareas.Go(func() { s.acompanar(s.cat, id, orden) })
}

func TestSeAnotaElTiempo(t *testing.T) {
	s, id, fin := preparar(t)
	abrir(t, s, id, "juega")
	if s.Jugando() != id || s.Jugar(id) == nil {
		t.Fatal("debería estar jugando y no dejar abrir otro")
	}
	p := <-fin
	l, _ := s.Juegos()
	if p.Problema != "" || p.Segundos < 1 || l[0].Segundos < 1 || l[0].Veces != 1 || s.Jugando() != 0 {
		t.Fatalf("%+v %+v", p, l[0])
	}
	if err := s.ServiceShutdown(); err != nil {
		t.Fatal(err)
	}
}

func TestSiNoAbreNoCuenta(t *testing.T) {
	s, id, fin := preparar(t)
	abrir(t, s, id, "falla")
	p := <-fin
	l, _ := s.Juegos()
	if p.Problema == "" || l[0].Veces != 0 || l[0].UltimaVez != 0 {
		t.Fatalf("%+v %+v", p, l[0])
	}
	s.ServiceShutdown()
}

func TestCerrarLaAppGuardaLoJugado(t *testing.T) {
	s, id, _ := preparar(t)
	abrir(t, s, id, "juega")
	time.Sleep(700 * time.Millisecond) // se redondea a 1 segundo
	c := s.cat
	s.tareas.Add(1) // para mirar la base antes de que se cierre
	listo := make(chan error)
	go func() { listo <- s.ServiceShutdown() }()
	time.Sleep(200 * time.Millisecond)
	l, err := c.Juegos()
	s.tareas.Done()
	if err != nil || l[0].Segundos != 1 {
		t.Fatalf("%v %+v", err, l)
	}
	if err := <-listo; err != nil {
		t.Fatal(err)
	}
	time.Sleep(600 * time.Millisecond) // que el emulador falso termine antes de borrar la carpeta
}

func TestSoloEntregaPortadas(t *testing.T) {
	s, _, _ := preparar(t)
	huella := "0123456789abcdef"
	ruta := s.cat.RutaPortada(huella)
	os.MkdirAll(filepath.Dir(ruta), 0o755)
	os.WriteFile(ruta, []byte("imagen"), 0o644)
	pedir := func(direccion string) int {
		w := httptest.NewRecorder()
		s.ServeHTTP(w, &http.Request{Method: "GET", URL: httptest.NewRequest("GET", direccion, nil).URL})
		return w.Code
	}
	if n := pedir("/juegos/portada/" + huella); n != 200 {
		t.Fatal(n)
	}
	for _, mala := range []string{"/juegos/portada/fedcba9876543210", "/juegos/portada/../../juegos.db", "/juegos/"} {
		if n := pedir(mala); n != 404 {
			t.Fatalf("%s: %d", mala, n)
		}
	}
	s.ServiceShutdown()
}
