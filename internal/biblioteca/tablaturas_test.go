package biblioteca

import (
	"errors"
	"slices"
	"testing"
)

func TestTablaturas(t *testing.T) {
	b := abrir(t)
	nueva := Tablatura{Titulo: "  Arpegio   uno ", Instrumento: "guitarra", Afinacion: "Estándar",
		Cuerdas: []int{40, 45, 50, 55, 59, 64}, Compas: "4/4", Bpm: 90, Contenido: `[{"pulsos":[]}]`}

	for nombre, mala := range map[string]func(*Tablatura){
		"sin título":    func(x *Tablatura) { x.Titulo = " " },
		"sin cuerdas":   func(x *Tablatura) { x.Cuerdas = nil },
		"JSON inválido": func(x *Tablatura) { x.Contenido = "[{" },
	} {
		x := nueva
		mala(&x)
		if _, err := b.GuardarTablatura(x); err == nil {
			t.Errorf("%s: no se debía guardar", nombre)
		}
	}

	id, err := b.GuardarTablatura(nueva)
	if err != nil {
		t.Fatal(err)
	}
	todas, err := b.Tablaturas()
	if err != nil || len(todas) != 1 || todas[0].Titulo != "Arpegio uno" || !slices.Equal(todas[0].Cuerdas, nueva.Cuerdas) || todas[0].Contenido != nueva.Contenido {
		t.Fatalf("%+v %v", todas, err)
	}

	cambiada := todas[0]
	cambiada.Bpm, cambiada.Contenido = 120, `[]`
	if otra, err := b.GuardarTablatura(cambiada); err != nil || otra != id {
		t.Fatalf("%d %v", otra, err)
	}
	if todas, _ = b.Tablaturas(); len(todas) != 1 || todas[0].Bpm != 120 || todas[0].Contenido != "[]" {
		t.Fatalf("%+v", todas)
	}

	if err := b.BorrarTablatura(id); err != nil {
		t.Fatal(err)
	}
	if todas, _ = b.Tablaturas(); todas == nil || len(todas) != 0 {
		t.Fatalf("debía quedar una lista vacía: %+v", todas)
	}
	// Guardar tarde una que se borró no la revive.
	if _, err := b.GuardarTablatura(cambiada); !errors.Is(err, ErrTablaturaNoExiste) {
		t.Errorf("se esperaba ErrTablaturaNoExiste: %v", err)
	}
}

func TestTablaturaDeUnaCancion(t *testing.T) {
	b := abrir(t)
	hoja, err := b.GuardarHoja(Hoja{Titulo: "Canción"})
	if err != nil {
		t.Fatal(err)
	}
	x := Tablatura{Titulo: "Solo", Instrumento: "bajo", Cuerdas: []int{28, 33, 38, 43}, Compas: "4/4", Bpm: 90, Contenido: "[]", Hoja: hoja}
	if x.ID, err = b.GuardarTablatura(x); err != nil {
		t.Fatal(err)
	}
	deCual := func() int64 {
		todas, err := b.Tablaturas()
		if err != nil || len(todas) != 1 {
			t.Fatalf("%+v %v", todas, err)
		}
		return todas[0].Hoja
	}
	if deCual() != hoja {
		t.Error("no quedó enlazada")
	}
	// Al borrar la canción, la tablatura se queda; y guardarla tarde con ese enlace no falla.
	if err := b.BorrarHoja(hoja); err != nil {
		t.Fatal(err)
	}
	if deCual() != 0 {
		t.Error("el enlace debía quitarse")
	}
	if _, err := b.GuardarTablatura(x); err != nil || deCual() != 0 {
		t.Errorf("enlace a una canción borrada: %v", err)
	}
}
