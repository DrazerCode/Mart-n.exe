package biblioteca

import (
	"bytes"
	"image"
	"image/png"
	"testing"
	"time"
)

func TestEnsayo(t *testing.T) {
	b := abrir(t)
	ahora := time.Date(2026, 12, 22, 18, 0, 0, 0, time.Local)
	dia := func(n int) string { return time.Date(2026, 12, 22-n, 12, 0, 0, 0, time.Local).Format(formatoDia) }
	hoja := func(titulo string) int64 {
		id, err := b.GuardarHoja(Hoja{Titulo: titulo})
		if err != nil {
			t.Fatal(err)
		}
		return id
	}
	anotar := func(n int, herramienta string, h, seg int64) {
		t.Helper()
		if err := b.AnotarEnsayo([]TramoEnsayo{{Dia: dia(n), Herramienta: herramienta, Hoja: h, Segundos: seg}}); err != nil {
			t.Fatal(err)
		}
	}
	inicio := func() Inicio {
		t.Helper()
		r, err := b.Inicio(ahora)
		if err != nil {
			t.Fatal(err)
		}
		return r
	}
	if r := inicio(); r.EnsayoSemana != 0 || r.Racha != 0 || len(r.MasEnsayadas) != 0 {
		t.Fatalf("sin ensayo: %+v", r)
	}

	// Racha: hoy aún no llega a 10 minutos, así que se cuenta hasta ayer.
	uno, dos := hoja("Uno"), hoja("Dos")
	anotar(0, "cancionero", uno, 300)
	anotar(1, "metronomo", 0, 400)
	anotar(1, "acordes", 0, 200) // sumadas llegan a 10 minutos
	anotar(2, "cancionero", uno, 600)
	anotar(3, "cancionero", dos, 599) // no alcanza: corta la racha
	anotar(4, "cancionero", dos, 900)
	if r := inicio(); r.Racha != 2 {
		t.Errorf("racha hasta ayer: %d", r.Racha)
	}
	anotar(0, "metronomo", 0, 300)
	if r := inicio(); r.Racha != 3 {
		t.Errorf("racha con hoy: %d", r.Racha)
	}
	// Si ayer tampoco hubo, se perdió.
	if n, _ := b.racha(ahora.AddDate(0, 0, 2)); n != 0 {
		t.Errorf("racha perdida: %d", n)
	}

	// Semana: hoy y los 6 días anteriores. Canciones: 30 días y al menos 5 minutos.
	base := inicio().EnsayoSemana
	anotar(6, "metronomo", 0, 100)
	anotar(7, "metronomo", 0, 5000)
	if s := inicio().EnsayoSemana; s != base+100 {
		t.Errorf("semana: %d, se esperaba %d", s, base+100)
	}
	paso, vieja := hoja("De paso"), hoja("Vieja")
	anotar(0, "cancionero", paso, 299)
	anotar(29, "cancionero", dos, 1000)
	anotar(30, "cancionero", vieja, 9000)
	r := inicio()
	if len(r.MasEnsayadas) != 2 || r.MasEnsayadas[0].Hoja != dos || r.MasEnsayadas[0].Segundos != 2499 || r.MasEnsayadas[1].Hoja != uno {
		t.Fatalf("más ensayadas: %+v", r.MasEnsayadas)
	}

	// Descontar nunca deja un día bajo cero, ni crea filas.
	anotar(0, "acordes", 0, -500)
	anotar(0, "cancionero", paso, -900)
	semana := inicio().EnsayoSemana
	if semana != base+100 {
		t.Errorf("tras descontar: %d", semana)
	}
	// Al borrar la canción, su tiempo sigue en la semana, y lo que llegue tarde también suma.
	if err := b.BorrarHoja(dos); err != nil {
		t.Fatal(err)
	}
	anotar(0, "cancionero", dos, 60)
	if r := inicio(); r.EnsayoSemana != semana+60 || len(r.MasEnsayadas) != 1 {
		t.Errorf("tras borrar: %+v", r)
	}
	if b.AnotarEnsayo([]TramoEnsayo{{Dia: "ayer", Herramienta: "acordes", Segundos: 5}}) == nil {
		t.Error("un día inválido se debe rechazar")
	}
}

func TestPortadaDeHoja(t *testing.T) {
	b := abrir(t)
	id, _ := b.GuardarHoja(Hoja{Titulo: "Propia"})
	var img bytes.Buffer
	png.Encode(&img, image.NewRGBA(image.Rect(0, 0, 40, 30)))
	huella, err := b.PonerPortadaHoja(id, img.Bytes())
	if err != nil || huella == "" || esDesconexion(b.RutaPortada(huella, 300)) {
		t.Fatalf("%q %v", huella, err)
	}
	// Guardar la canción no borra su portada.
	b.GuardarHoja(Hoja{ID: id, Titulo: "Propia 2"})
	b.AnotarEnsayo([]TramoEnsayo{{Dia: time.Now().Format(formatoDia), Herramienta: "cancionero", Hoja: id, Segundos: 900}})
	if r, _ := b.Inicio(time.Now()); len(r.MasEnsayadas) != 1 || r.MasEnsayadas[0].Portada != huella || r.MasEnsayadas[0].Titulo != "Propia 2" {
		t.Fatalf("%+v", r.MasEnsayadas)
	}
	if _, err := b.PonerPortadaHoja(id, []byte("no es una imagen")); err == nil {
		t.Error("aceptó algo que no es una imagen")
	}
	if c, _ := b.Cancionero(); c.Hojas[0].Portada != huella {
		t.Errorf("%+v", c.Hojas[0])
	}
	b.PonerPortadaHoja(id, nil)
	if c, _ := b.Cancionero(); c.Hojas[0].Portada != "" {
		t.Error("no se quitó")
	}
}
