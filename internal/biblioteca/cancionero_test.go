package biblioteca

import (
	"os"
	"path/filepath"
	"testing"
)

func TestHojas(t *testing.T) {
	b := abrir(t)
	carpeta := copiarMusica(t)
	b.AgregarCarpeta(carpeta)
	b.Leer(nil)
	todas, _ := b.TodasLasCanciones()
	c := todas[0]

	if _, err := b.GuardarHoja(Hoja{Titulo: "  "}); err == nil {
		t.Error("una hoja sin título no se debe guardar")
	}
	propia, err := b.GuardarHoja(Hoja{Titulo: " Canción   mía ", Texto: "[C]Hola", Acordes: []string{"C"}, Tono: "C", Genero: "Folclor"})
	if err != nil {
		t.Fatal(err)
	}
	id, err := b.GuardarHoja(Hoja{CancionID: c.ID, Titulo: c.Titulo, Artista: c.Artista, Texto: "[Am]La [F]tarde", Acordes: []string{"Am", "F"}, Tono: "Am"})
	if err != nil {
		t.Fatal(err)
	}
	// La misma canción no se duplica: se actualiza su hoja.
	otra, err := b.GuardarHoja(Hoja{CancionID: c.ID, Titulo: c.Titulo, Artista: c.Artista, Texto: "[Am]La [G]tarde", Acordes: []string{"Am", "G"}, Cejilla: 2, Transporte: -1})
	if err != nil || otra != id {
		t.Fatalf("se duplicó la hoja: %d y %d (%v)", id, otra, err)
	}
	r, err := b.Cancionero()
	if err != nil || len(r.Hojas) != 2 {
		t.Fatalf("%+v %v", r, err)
	}
	h, err := b.HojaDeCancion(c.ID)
	if err != nil || h == nil || h.Texto != "[Am]La [G]tarde" || h.Cejilla != 2 || h.Transporte != -1 || h.Acordes[1] != "G" || h.DuracionMs != c.DuracionMs {
		t.Fatalf("%+v %v", h, err)
	}
	if h, err := b.HojaDeCancion(todas[1].ID); h != nil || err != nil {
		t.Errorf("no debía tener hoja: %+v %v", h, err)
	}
	tiene := func() bool {
		var si bool
		b.bd.QueryRow(`SELECT tiene_acordes FROM canciones WHERE id = ?`, c.ID).Scan(&si)
		return si
	}
	if !tiene() {
		t.Error("la canción debía quedar marcada con acordes")
	}

	// Cancioneros propios.
	if _, err := b.CrearCancionero(" "); err == nil {
		t.Error("un cancionero sin nombre no se debe crear")
	}
	g, err := b.CrearCancionero("Música chilena")
	if err != nil {
		t.Fatal(err)
	}
	for range 2 { // repetir no duplica
		if err := b.PonerEnCancionero(g, propia, true); err != nil {
			t.Fatal(err)
		}
	}
	b.PonerEnCancionero(g, id, true)
	b.PonerEnCancionero(g, id, false)
	if err := b.RenombrarCancionero(g, "Fogata"); err != nil {
		t.Fatal(err)
	}
	r, _ = b.Cancionero()
	for _, h := range r.Hojas {
		if quiere := h.ID == propia; (len(h.Cancioneros) == 1) != quiere {
			t.Errorf("%s está en %v", h.Titulo, h.Cancioneros)
		}
	}
	if err := b.BorrarCancionero(g); err != nil {
		t.Fatal(err)
	}
	if r, _ = b.Cancionero(); len(r.Hojas) != 2 || len(r.Cancioneros) != 0 {
		t.Errorf("al borrar el cancionero, sus canciones se quedan: %+v", r)
	}

	if err := b.BorrarHoja(id); err != nil || tiene() {
		t.Errorf("al borrar la hoja la canción queda sin acordes: %v", err)
	}
	if err := b.BorrarHoja(id); err != ErrHojaNoExiste {
		t.Errorf("borrar dos veces: %v", err)
	}
}

// Mover el archivo, o quitarlo y devolverlo, no hace perder los acordes.
func TestHojaSobreviveAlArchivo(t *testing.T) {
	b := abrir(t)
	carpeta := copiarMusica(t)
	b.AgregarCarpeta(carpeta)
	b.Leer(nil)
	todas, _ := b.TodasLasCanciones()
	c := todas[0]
	id, err := b.GuardarHoja(Hoja{CancionID: c.ID, Titulo: c.Titulo, Artista: c.Artista, Texto: "[Am]La", Acordes: []string{"Am"}})
	if err != nil {
		t.Fatal(err)
	}
	ruta, _ := b.RutaCancion(c.ID)
	movida := filepath.Join(carpeta, "movida"+filepath.Ext(ruta))
	if err := os.Rename(ruta, movida); err != nil {
		t.Fatal(err)
	}
	b.Leer(nil)
	nueva := func() int64 {
		todas, _ := b.TodasLasCanciones()
		for _, x := range todas {
			if x.Titulo == c.Titulo && x.Artista == c.Artista {
				return x.ID
			}
		}
		return 0
	}
	if h, err := b.HojaDeCancion(nueva()); err != nil || h == nil || h.ID != id {
		t.Fatalf("al mover el archivo se perdió la hoja: %+v %v", h, err)
	}
	fuera := filepath.Join(t.TempDir(), filepath.Base(movida))
	datos, _ := os.ReadFile(movida)
	os.WriteFile(fuera, datos, 0o644)
	os.Remove(movida)
	b.Leer(nil)
	r, _ := b.Cancionero()
	if len(r.Hojas) != 1 || r.Hojas[0].CancionID != 0 {
		t.Fatalf("sin el archivo la hoja debía quedarse sola: %+v", r.Hojas)
	}
	os.WriteFile(movida, datos, 0o644)
	b.Leer(nil)
	if h, err := b.HojaDeCancion(nueva()); err != nil || h == nil || h.ID != id {
		t.Errorf("al volver el archivo la hoja no se unió: %+v %v", h, err)
	}
}

func TestUbicacion(t *testing.T) {
	b := abrir(t)
	id, _ := b.GuardarHoja(Hoja{Titulo: "Propia", Texto: "[C]Hola"})
	if err := b.GuardarUbicacion(id, `{"clave":"C","tiempos":[1.5]}`); err != nil {
		t.Fatal(err)
	}
	b.GuardarHoja(Hoja{ID: id, Titulo: "Propia", Texto: "[C]Hola", Cejilla: 2}) // guardar la hoja no la borra
	if c, _ := b.Cancionero(); c.Hojas[0].Ubicacion != `{"clave":"C","tiempos":[1.5]}` || c.Hojas[0].Cejilla != 2 {
		t.Errorf("%+v", c.Hojas[0])
	}
}
