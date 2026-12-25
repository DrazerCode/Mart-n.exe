package musica

import (
	"context"
	"testing"
	"time"

	"github.com/DrazerCode/Mart-n.exe/internal/acordes"
	"github.com/DrazerCode/Mart-n.exe/internal/biblioteca"
)

func TestDetectarAcordesEnSegundoPlano(t *testing.T) {
	bib, err := biblioteca.Abrir(t.TempDir())
	if err != nil {
		t.Fatal(err)
	}
	defer bib.Cerrar()
	if _, err := bib.AgregarCarpeta(musicaDePrueba(t)); err != nil {
		t.Fatal(err)
	}
	if _, err := bib.Leer(nil); err != nil {
		t.Fatal(err)
	}
	antes, pausa := emitirAcordes, pausaAcordes
	defer func() { emitirAcordes, pausaAcordes = antes, pausa }()
	pausaAcordes = 0
	fin := make(chan bool, 10)
	var orden []int64
	emitirAcordes = func(e EstadoAcordes) {
		if e.Andando {
			orden = append(orden, e.Cancion)
		} else {
			fin <- true
		}
	}
	esperar := func() {
		t.Helper()
		select {
		case <-fin:
		case <-time.After(30 * time.Second):
			t.Fatal("no terminó")
		}
	}
	ctx, parar := context.WithCancel(context.Background())
	defer parar()
	s := &Servicio{bib: bib, ctx: ctx}

	todas, err := bib.CancionesSinAcordes()
	if err != nil || len(todas) < 3 {
		t.Fatal(todas, err)
	}
	// Apagado: solo se escucha la que Martin pide.
	bib.PonerAcordesAutomaticos(false)
	if r, _ := s.AcordesDe(todas[0], false); r.Estado != 0 || s.EstadoAcordes().Andando {
		t.Fatal("no debía empezar", r)
	}
	ultima := todas[len(todas)-1]
	s.AcordesDe(ultima, true)
	esperar()
	if r, _ := bib.AcordesDetectados(ultima); r.Estado == 0 {
		t.Fatal("la pedida no quedó lista")
	}
	if quedan, _ := bib.CancionesSinAcordes(); len(quedan) != len(todas)-1 {
		t.Fatalf("quedan %d de %d", len(quedan), len(todas))
	}
	// Encendido: todas, una vez cada una.
	orden = nil
	bib.PonerAcordesAutomaticos(true)
	s.detectarAcordes()
	esperar()
	if quedan, _ := bib.CancionesSinAcordes(); len(quedan) != 0 || len(orden) != len(todas)-1 {
		t.Fatalf("quedan %v; se escucharon %d", quedan, len(orden))
	}
}

func TestUbicarAcordes(t *testing.T) {
	bib, err := biblioteca.Abrir(t.TempDir())
	if err != nil {
		t.Fatal(err)
	}
	defer bib.Cerrar()
	if _, err := bib.AgregarCarpeta(musicaDePrueba(t)); err != nil {
		t.Fatal(err)
	}
	if _, err := bib.Leer(nil); err != nil {
		t.Fatal(err)
	}
	s := &Servicio{bib: bib, ctx: context.Background()}
	todas, _ := bib.TodasLasCanciones()
	hoja := []acordes.Buscado{{Raiz: 0, Familia: "M"}, {Raiz: 7, Familia: "M"}}
	for _, c := range todas {
		u, err := s.UbicarAcordes(c.ID, hoja, true)
		if err != nil {
			continue // formatos que no se pueden escuchar
		}
		if len(u.Tiempos) != 2 || u.Tono < 0 || u.Tono > 11 || hoja[0].Raiz != 0 {
			t.Fatalf("%+v %v", u, hoja)
		}
		if _, err := s.UbicarAcordes(c.ID, nil, false); err == nil {
			t.Error("sin acordes debía avisar")
		}
		return
	}
	t.Fatal("no se pudo escuchar ninguna")
}
