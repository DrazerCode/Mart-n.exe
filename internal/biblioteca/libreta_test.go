package biblioteca

import (
	"slices"
	"testing"
)

func TestLibreta(t *testing.T) {
	b := abrir(t)
	ver := func() (l []string) {
		t.Helper()
		notas, err := b.NotasLibreta()
		if err != nil || notas == nil {
			t.Fatal(notas, err)
		}
		for _, n := range notas {
			if n.Lista > 0 {
				n.Texto = "✓" + n.Texto
			}
			l = append(l, n.Texto)
		}
		return l
	}
	espera := func(quiero ...string) {
		t.Helper()
		if v := ver(); !slices.Equal(v, quiero) {
			t.Errorf("quedó %q, y debía ser %q", v, quiero)
		}
	}
	espera()
	for _, x := range []string{"uno", "  dos\nlíneas ", "tres"} {
		if err := b.AnotarLibreta(x); err != nil {
			t.Fatal(err)
		}
	}
	espera("tres", "dos\nlíneas", "uno")
	if b.AnotarLibreta(" \n ") != ErrNotaVacia || b.CambiarNotaLibreta(1, "") != ErrNotaVacia {
		t.Error("una nota vacía no se guarda")
	}
	b.MarcarNotaLibreta(3, true)
	espera("dos\nlíneas", "uno", "✓tres")
	b.CambiarNotaLibreta(3, "tres y medio")
	espera("dos\nlíneas", "uno", "✓tres y medio")
	b.MarcarNotaLibreta(3, false)
	b.BorrarNotaLibreta(1)
	espera("tres y medio", "dos\nlíneas")
}
