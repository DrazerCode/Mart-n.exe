package biblioteca

import (
	"bytes"
	"testing"

	"github.com/DrazerCode/Mart-n.exe/internal/metadatos"
)

// Una portada mejorada guarda la de antes, aparece en Mejoras y se puede deshacer.
func TestMejoraYDeshacer(t *testing.T) {
	b := abrir(t)
	if _, err := b.AgregarCarpeta(copiarMusica(t)); err != nil {
		t.Fatal(err)
	}
	b.Leer(nil)
	antes, _ := b.DiscosSinRevisarPortada(false)
	d := discoDe(t, b, "Los Prisioneros")
	ficha, _ := b.FichaDisco(d.ID)
	var cambios []CambioEtiquetas
	for _, c := range ficha.Canciones {
		cambios = append(cambios, CambioEtiquetas{ID: c.ID, Etiquetas: c.Etiquetas})
	}
	vieja := []byte("portada vieja de prueba")
	portada, _, _, _ := metadatos.PrepararPortada(portadaRoja(t))
	res, err := b.GuardarMetadatos(d.ID, cambios, portada)
	if err != nil || res.Guardadas == 0 {
		t.Fatalf("guardar: %+v %v", res, err)
	}
	id, err := b.RegistrarMejora(Mejora{Disco: res.Disco, Estado: PortadaMejorada, Fuente: "IA", AntesLado: 300, DespuesLado: 1200}, vieja)
	if err != nil {
		t.Fatal(err)
	}
	if despues, _ := b.DiscosSinRevisarPortada(false); len(despues) != len(antes)-1 {
		t.Errorf("el disco mejorado no debería quedar pendiente: %v → %v", antes, despues)
	}
	lista, _ := b.Mejoras()
	if len(lista) != 1 || lista[0].ID != id || !lista[0].TieneVieja || lista[0].Fuente != "IA" || lista[0].Titulo == "" {
		t.Fatalf("mejoras: %+v", lista)
	}
	if v, _ := b.PortadaVieja(id); !bytes.Equal(v, vieja) {
		t.Errorf("portada vieja: %q", v)
	}
	// Las que no cambiaron no se listan.
	b.RegistrarMejora(Mejora{Disco: d.ID + 999, Estado: PortadaAlDia}, nil)
	if lista, _ := b.Mejoras(); len(lista) != 1 {
		t.Errorf("solo las mejoradas: %+v", lista)
	}
	if _, err := b.DeshacerMejora(id); err != nil {
		t.Fatal(err)
	}
	if lista, _ := b.Mejoras(); len(lista) != 0 {
		t.Errorf("deshecha no debería listarse: %+v", lista)
	}
	if _, err := b.DeshacerMejora(id); err == nil {
		t.Error("deshacer dos veces debería fallar")
	}
}
