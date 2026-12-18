package biblioteca

import (
	"testing"

	"github.com/DrazerCode/Mart-n.exe/internal/metadatos"
)

// Un arreglo automático se registra con las etiquetas de antes y se puede deshacer:
// vuelven los datos y, si el disco no tenía portada, se le quita la que se puso.
func TestArregloYDeshacer(t *testing.T) {
	b := abrir(t)
	if _, err := b.AgregarCarpeta(copiarMusica(t)); err != nil {
		t.Fatal(err)
	}
	if _, err := b.Leer(nil); err != nil {
		t.Fatal(err)
	}
	pendientes, _ := b.DiscosSinRevisar()
	d := discoDe(t, b, "Los Prisioneros")
	ficha, _ := b.FichaDisco(d.ID)
	antes := map[int64]metadatos.Etiquetas{}
	var cambios []CambioEtiquetas
	for _, c := range ficha.Canciones {
		antes[c.ID] = c.Etiquetas
		e := c.Etiquetas
		e.Disco, e.Anio, e.Sello = "Arreglado", 1986, "EMI"
		cambios = append(cambios, CambioEtiquetas{ID: c.ID, Etiquetas: e})
	}
	tenia := ficha.Canciones[0].Etiquetas.Portada
	portada, _, _, _ := metadatos.PrepararPortada(portadaRoja(t))
	res, err := b.GuardarMetadatos(d.ID, cambios, portada)
	if err != nil || res.Guardadas != len(cambios) {
		t.Fatalf("guardar: %+v %v", res, err)
	}
	id, err := b.RegistrarArreglo(Arreglo{Disco: res.Disco, Estado: ArregloHecho, Titulo: "Arreglado", Cambios: 3, PortadaCambiada: true}, antes, nil)
	if err != nil {
		t.Fatal(err)
	}
	r, _ := b.Arreglos()
	if len(r.Arreglados) != 1 || r.Arreglados[0].ID != id || r.Revisados != 1 {
		t.Fatalf("resumen: %+v", r)
	}
	if despues, _ := b.DiscosSinRevisar(); len(despues) != len(pendientes)-1 {
		t.Errorf("el disco arreglado no debería quedar sin revisar: %v → %v", pendientes, despues)
	}

	if _, err := b.DeshacerArreglo(id); err != nil {
		t.Fatal(err)
	}
	ficha2, _ := b.FichaDisco(res.Disco)
	for _, c := range ficha2.Canciones {
		if c.Etiquetas.Disco != antes[c.ID].Disco || c.Etiquetas.Anio != antes[c.ID].Anio || c.Etiquetas.Sello != antes[c.ID].Sello {
			t.Errorf("no volvió: %+v (antes %+v)", c.Etiquetas, antes[c.ID])
		}
		if !tenia && c.Etiquetas.Portada {
			t.Errorf("la portada puesta debía quitarse")
		}
	}
	if _, err := b.DeshacerArreglo(id); err != ErrNoSePuedeDeshacer {
		t.Errorf("deshacer dos veces: %v", err)
	}
	r, _ = b.Arreglos()
	if len(r.Arreglados) != 0 {
		t.Errorf("ya no debería estar entre los arreglados: %+v", r.Arreglados)
	}
}

func TestDudososYRevisados(t *testing.T) {
	b := abrir(t)
	if _, err := b.AgregarCarpeta(copiarMusica(t)); err != nil {
		t.Fatal(err)
	}
	b.Leer(nil)
	d := discoDe(t, b, "Los Prisioneros")
	id, _ := b.RegistrarArreglo(Arreglo{Disco: d.ID, Estado: ArregloDudoso}, nil, nil)
	r, _ := b.Arreglos()
	if len(r.Revisar) != 1 {
		t.Fatalf("debería estar para revisar: %+v", r)
	}
	b.MarcarRevisado(d.ID)
	if r, _ = b.Arreglos(); len(r.Revisar) != 0 {
		t.Errorf("guardado a mano: ya no se revisa")
	}
	// Un disco guardado a mano sin pasar por el arreglo tampoco se revisa después.
	otros, _ := b.DiscosSinRevisar()
	for _, o := range otros {
		b.MarcarRevisado(o)
	}
	if quedan, _ := b.DiscosSinRevisar(); len(quedan) != 0 {
		t.Errorf("quedan %v", quedan)
	}
	if b.IgnorarArreglo(id) != nil || !b.ArregloAutomaticoActivo() {
		t.Error("de fábrica está encendido")
	}
	b.PonerArregloAutomatico(false)
	if b.ArregloAutomaticoActivo() {
		t.Error("debía quedar apagado")
	}
}
