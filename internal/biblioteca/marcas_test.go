package biblioteca

import (
	"slices"
	"testing"
)

func TestMarcas(t *testing.T) {
	b := abrir(t)
	b.AgregarCarpeta(copiarMusica(t))
	b.Leer(nil)
	todas, _ := b.TodasLasCanciones()
	ids := idsDe(todas)

	anime, err := b.CrearMarca("  Anime ")
	if err != nil {
		t.Fatal(err)
	}
	if otra, _ := b.CrearMarca("ánime"); otra != anime {
		t.Error("el mismo nombre, con otra tilde o mayúscula, debe usar la marca que ya está")
	}
	vivo, _ := b.CrearMarca("En vivo")
	b.AgregarALista(anime, []int64{ids[0], ids[1]})
	b.AgregarALista(vivo, []int64{ids[0]})

	marcas, err := b.MarcasDe([]int64{ids[0], ids[2]})
	if err != nil || len(marcas) != 2 || marcas[0] != (MarcaDe{anime, "Anime", 2, 1}) || marcas[1] != (MarcaDe{vivo, "En vivo", 1, 1}) {
		t.Errorf("MarcasDe: %+v (%v)", marcas, err)
	}

	if m, err := b.MarcasPorCancion(); err != nil || len(m) != 2 || !slices.Equal(m[ids[0]], []string{"Anime", "En vivo"}) {
		t.Errorf("MarcasPorCancion: %v (%v)", m, err)
	}

	// La canción y su disco dicen sus marcas.
	todas, _ = b.TodasLasCanciones()
	for _, c := range todas {
		var debe []string
		switch c.ID {
		case ids[0]:
			debe = []string{"Anime", "En vivo"}
		case ids[1]:
			debe = []string{"Anime"}
		}
		if !slices.Equal(c.Marcas, debe) {
			t.Errorf("marcas de %d: %v, se esperaba %v", c.ID, c.Marcas, debe)
		}
	}
	discos, err := b.Discos()
	if err != nil {
		t.Fatal(err)
	}
	for _, d := range discos {
		canciones, _ := b.Canciones(d.ID)
		debe := slices.ContainsFunc(canciones, func(c Cancion) bool { return slices.Contains(c.Marcas, "Anime") })
		if slices.Contains(d.Marcas, "Anime") != debe {
			t.Errorf("marcas del disco «%s»: %v", d.Titulo, d.Marcas)
		}
	}

	// Como regla, combinada con otra, y al revés.
	regla := func(op, v string) Reglas { return Reglas{Reglas: []Regla{{Campo: "marca", Op: op, Valor: v}}} }
	contar := func(r Reglas) int {
		t.Helper()
		l, err := b.ProbarReglas(r)
		if err != nil {
			t.Fatal(err)
		}
		return len(l)
	}
	if n := contar(regla("es", "anime")); n != 2 {
		t.Errorf("Marca es Anime: %d", n)
	}
	if n := contar(regla("no es", "Anime")); n != len(ids)-2 {
		t.Errorf("Marca no es Anime: %d", n)
	}
	dos := regla("es", "Anime")
	dos.Reglas = append(dos.Reglas, Regla{Campo: "marca", Op: "es", Valor: "En vivo"})
	if n := contar(dos); n != 1 {
		t.Errorf("Anime y En vivo: %d", n)
	}
	if _, err := b.ProbarReglas(regla("es", " ")); err == nil {
		t.Error("una regla sin marca debe fallar")
	}

	// Al renombrar, las listas que la usan siguen funcionando.
	lista, _ := b.CrearListaInteligente("Lo mejor", dos)
	if err := b.RenombrarLista(anime, "En Vivo"); err != ErrMarcaRepetida {
		t.Errorf("no debe dejar dos marcas iguales: %v", err)
	}
	if err := b.RenombrarLista(anime, "Openings"); err != nil {
		t.Fatal(err)
	}
	if l, _ := b.CancionesDeLista(lista); !iguales(idsDe(l), []int64{ids[0]}) {
		t.Errorf("lista inteligente tras renombrar: %v", idsDe(l))
	}

	// Convertir una lista en marca y de vuelta conserva canciones y orden.
	manual, _ := b.CrearLista("Karaoke")
	b.AgregarALista(manual, []int64{ids[2], ids[1]})
	if err := b.ConvertirLista(manual, true); err != nil {
		t.Fatal(err)
	}
	if l, _ := b.CancionesDeLista(manual); !iguales(idsDe(l), []int64{ids[2], ids[1]}) || !slices.Contains(l[0].Marcas, "Karaoke") {
		t.Errorf("lista convertida: %+v", l)
	}
	if err := b.ConvertirLista(manual, false); err != nil {
		t.Error(err)
	}
	repetida, _ := b.CrearLista("openings")
	if err := b.ConvertirLista(repetida, true); err != ErrMarcaRepetida {
		t.Errorf("convertir con un nombre ya usado: %v", err)
	}
	if err := b.ConvertirLista(lista, true); err == nil {
		t.Error("una lista inteligente no se convierte")
	}

	// Borrar la marca no toca las canciones.
	b.BorrarLista(anime)
	todas, _ = b.TodasLasCanciones()
	if len(todas) != len(ids) || slices.ContainsFunc(todas, func(c Cancion) bool { return slices.Contains(c.Marcas, "Openings") }) {
		t.Error("al borrar la marca las canciones deben quedar, sin ella")
	}
}
