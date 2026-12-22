package biblioteca

import "testing"

func TestFavoritas(t *testing.T) {
	b := abrir(t)
	b.AgregarCarpeta(copiarMusica(t))
	b.Leer(nil)
	todas, _ := b.TodasLasCanciones()
	ids := idsDe(todas)

	listas, _ := b.Listas()
	fav := listas[0]
	if fav.Tipo != TipoFavoritas || fav.Canciones != 0 {
		t.Fatalf("«Favoritas» debe existir y venir primero: %+v", listas)
	}
	if b.RenombrarLista(fav.ID, "Otra") != ErrListaFija || b.BorrarLista(fav.ID) != ErrListaFija {
		t.Error("Favoritas no se debe poder renombrar ni borrar")
	}

	revisar := func(caso string, esperado ...int64) {
		t.Helper()
		lista, err := b.CancionesDeLista(fav.ID)
		if err != nil || !iguales(idsDe(lista), esperado) {
			t.Errorf("%s: %v, se esperaba %v (%v)", caso, idsDe(lista), esperado, err)
		}
		for _, c := range lista {
			if !c.Favorita {
				t.Errorf("%s: %d debería venir marcada", caso, c.ID)
			}
		}
	}

	b.MarcarFavoritas([]int64{ids[0]}, true)
	b.MarcarFavoritas([]int64{ids[1]}, true)
	revisar("la última marcada va arriba", ids[1], ids[0])

	// Varias juntas (un disco): arriba y en su orden; las repetidas no se mueven.
	if n, _ := b.MarcarFavoritas([]int64{ids[2], ids[0], ids[3], 99999}, true); n != 2 {
		t.Errorf("cambiaron %d, se esperaban 2", n)
	}
	revisar("varias juntas", ids[2], ids[3], ids[1], ids[0])

	// Después de reordenar a mano, la nueva sigue llegando arriba.
	b.OrdenarLista(fav.ID, []int64{ids[0], ids[1], ids[2], ids[3]})
	b.AgregarALista(fav.ID, []int64{ids[4]})
	revisar("tras reordenar", ids[4], ids[0], ids[1], ids[2], ids[3])

	b.MarcarFavoritas([]int64{ids[4], ids[1]}, false)
	revisar("al desmarcar", ids[0], ids[2], ids[3])
	todas, _ = b.TodasLasCanciones()
	for _, c := range todas {
		if c.Favorita != (c.ID == ids[0] || c.ID == ids[2] || c.ID == ids[3]) {
			t.Errorf("favorita de %d = %v", c.ID, c.Favorita)
		}
	}
}
