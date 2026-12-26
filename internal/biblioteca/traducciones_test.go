package biblioteca

import (
	"reflect"
	"testing"
)

func TestTraducciones(t *testing.T) {
	b := abrir(t)
	b.AgregarCarpeta(copiarMusica(t))
	b.Leer(nil)
	todas, _ := b.TodasLasCanciones()
	id, letra, tr := todas[0].ID, []string{"One", "Two"}, []string{"Uno", "Dos"}
	if b.Traduccion(id, letra) != nil {
		t.Error("no debía haber")
	}
	if err := b.GuardarTraduccion(id, letra, tr); err != nil {
		t.Fatal(err)
	}
	if r := b.Traduccion(id, letra); !reflect.DeepEqual(r, tr) {
		t.Errorf("%q", r)
	}
	if b.Traduccion(id, []string{"One", "Two!"}) != nil {
		t.Error("la letra cambió: esa traducción no sirve")
	}
	b.PonerClaveDeepL(" abc:fx \n")
	if b.ClaveDeepL() != "abc:fx" {
		t.Errorf("%q", b.ClaveDeepL())
	}
}
