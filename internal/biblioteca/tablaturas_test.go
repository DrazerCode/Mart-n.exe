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
