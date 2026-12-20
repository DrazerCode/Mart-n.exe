package musica

import (
	"sync/atomic"
	"testing"
	"time"

	"github.com/DrazerCode/Mart-n.exe/internal/biblioteca"
)

// Muchos avisos seguidos (un disco arreglado tras otro) deben llegar a la interfaz
// como uno al tiro y uno al final, no uno por disco.
func TestAvisosSeJuntan(t *testing.T) {
	bib, err := biblioteca.Abrir(t.TempDir())
	if err != nil {
		t.Fatal(err)
	}
	defer bib.Cerrar()
	var enviados atomic.Int32
	antes, esperaAntes := emitirAviso, EsperaAviso
	emitirAviso, EsperaAviso = func(any) { enviados.Add(1) }, 150*time.Millisecond
	defer func() { emitirAviso, EsperaAviso = antes, esperaAntes }()

	s := &Servicio{bib: bib}
	for range 20 {
		s.emitirCambio()
	}
	if n := enviados.Load(); n != 1 {
		t.Fatalf("al tiro: %d avisos, quería 1", n)
	}
	time.Sleep(300 * time.Millisecond)
	if n := enviados.Load(); n != 2 {
		t.Fatalf("al final: %d avisos, quería 2", n)
	}
}
