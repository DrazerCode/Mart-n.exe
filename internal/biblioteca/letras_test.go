package biblioteca

import "testing"

func TestLetras(t *testing.T) {
	b := abrir(t)
	if _, err := b.AgregarCarpeta(copiarMusica(t)); err != nil {
		t.Fatal(err)
	}
	b.Leer(nil)
	todas, err := b.CancionesSinBuscarLetra(false)
	if err != nil || len(todas) == 0 {
		t.Fatalf("sin buscar: %v %v", todas, err)
	}
	if r, _ := b.CancionesSinBuscarLetra(true); len(r) != 0 {
		t.Errorf("sin discos revisados no debería haber: %v", r)
	}
	d := discoDe(t, b, "Los Prisioneros")
	canciones, _ := b.Canciones(d.ID)
	id := canciones[0].ID
	if err := b.GuardarLetra(id, "[00:01.00] Hola"); err != nil {
		t.Fatal(err)
	}
	if l, _ := b.Letra(id); l != "[00:01.00] Hola" {
		t.Errorf("letra: %q", l)
	}
	canciones, _ = b.Canciones(d.ID)
	if !canciones[0].TieneLetra {
		t.Error("debía quedar con letra")
	}
	// Releer no la ve como cambiada (tamaño y fecha al día).
	if r, _ := b.Leer(nil); r.Actualizadas != 0 {
		t.Errorf("releyó %d", r.Actualizadas)
	}
	b.MarcarLetraBuscada(canciones[1].ID, -1)
	despues, _ := b.CancionesSinBuscarLetra(false)
	if len(despues) != len(todas)-2 {
		t.Errorf("quedan %d de %d", len(despues), len(todas))
	}
	// Editar los metadatos vuelve a poner en la fila la que no se encontró.
	ficha, _ := b.FichaDisco(d.ID)
	var cambios []CambioEtiquetas
	for _, c := range ficha.Canciones {
		e := c.Etiquetas
		e.Titulo += " (corregido)"
		cambios = append(cambios, CambioEtiquetas{ID: c.ID, Etiquetas: e})
	}
	if _, err := b.GuardarMetadatos(d.ID, cambios, nil); err != nil {
		t.Fatal(err)
	}
	if otra, _ := b.CancionesSinBuscarLetra(false); len(otra) != len(todas)-1 {
		t.Errorf("tras editar quedan %d", len(otra))
	}
	if l, _ := b.Letra(id); l != "[00:01.00] Hola" {
		t.Errorf("editar borró la letra: %q", l)
	}
}
