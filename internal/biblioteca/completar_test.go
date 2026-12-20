package biblioteca

import (
	"testing"

	"github.com/DrazerCode/Mart-n.exe/internal/metadatos"
)

// Si una canción tiene los datos del disco y las otras no, se copian (portada incluida);
// lo que las canciones ya tienen no se toca.
func TestCompletarDisco(t *testing.T) {
	b := abrir(t)
	if _, err := b.AgregarCarpeta(copiarMusica(t)); err != nil {
		t.Fatal(err)
	}
	b.Leer(nil)
	d := discoDe(t, b, "Los Prisioneros")
	ficha, _ := b.FichaDisco(d.ID)
	if len(ficha.Canciones) < 2 {
		t.Skip("el disco de prueba necesita 2 canciones")
	}
	// Todas sin año/género/sello y sin portada…
	var vacias []CambioEtiquetas
	for _, c := range ficha.Canciones {
		e := c.Etiquetas
		e.Anio, e.Genero, e.Sello = 0, "", ""
		vacias = append(vacias, CambioEtiquetas{ID: c.ID, Etiquetas: e})
	}
	if _, err := b.guardarMetadatos(d.ID, vacias, nil, true); err != nil {
		t.Fatal(err)
	}
	// …menos la primera, que los trae.
	primera := vacias[0]
	primera.Etiquetas.Anio, primera.Etiquetas.Genero, primera.Etiquetas.Sello = 1986, "Rock", "EMI"
	portada, _, _, _ := metadatos.PrepararPortada(portadaRoja(t))
	res, err := b.guardarMetadatos(d.ID, []CambioEtiquetas{primera}, portada, false)
	if err != nil || res.Guardadas != 1 {
		t.Fatalf("%+v %v", res, err)
	}
	// La segunda tiene su propio sello: se respeta (y el sello ya no es común).
	segunda := vacias[1]
	segunda.Etiquetas.Sello = "Otro"
	b.guardarMetadatos(res.Disco, []CambioEtiquetas{segunda}, nil, false)

	n, err := b.CompletarDisco(res.Disco)
	if err != nil || n != len(ficha.Canciones)-1 {
		t.Fatalf("completadas %d %v", n, err)
	}
	f, _ := b.FichaDisco(res.Disco)
	for i, c := range f.Canciones {
		e := c.Etiquetas
		if e.Anio != 1986 || e.Genero != "Rock" || !e.Portada {
			t.Errorf("canción %d sin completar: %+v", i, e)
		}
		if c.ID == segunda.ID && e.Sello != "Otro" {
			t.Errorf("el sello propio no debía cambiar: %q", e.Sello)
		}
	}
	if n, _ := b.CompletarDisco(res.Disco); n != 0 {
		t.Errorf("la segunda vez no hay nada que hacer: %d", n)
	}
	ids, hasta, _ := b.DiscosConNovedades()
	if len(ids) == 0 {
		t.Error("la primera vez revisa todos")
	}
	b.DiscosCompletados(hasta + 1)
	if ids, _, _ := b.DiscosConNovedades(); len(ids) != 0 {
		t.Errorf("ya revisados: %v", ids)
	}
	v, err := b.ValoresUsados()
	if err != nil || len(v["genero"]) == 0 || len(v["artista"]) == 0 {
		t.Errorf("valores usados: %v %v", v, err)
	}
}
