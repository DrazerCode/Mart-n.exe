package biblioteca

import (
	"testing"
	"time"
)

func TestPresentacion(t *testing.T) {
	b := abrir(t)
	if _, err := b.AgregarCarpeta(copiarMusica(t)); err != nil {
		t.Fatal(err)
	}
	if _, err := b.Leer(nil); err != nil {
		t.Fatal(err)
	}
	if r, err := b.Presentacion(0, 1000, time.UTC); err != nil || r.Dias != 0 || r.Segundos != 0 || r.Generos == nil || r.Discos == nil {
		t.Fatalf("sin escuchas: %+v %v", r, err)
	}
	todas, _ := b.TodasLasCanciones()
	a, c := todas[0], todas[len(todas)-1]
	dia := int64(86400)
	// La de las 2 de la mañana UTC es todavía el día anterior en Chile.
	for _, e := range [][2]int64{{a.ID, 10*dia + 50000}, {a.ID, 11*dia + 7200}, {c.ID, 20 * dia}, {c.ID, 40 * dia}} {
		if _, err := b.bd.Exec(`INSERT INTO escuchas (cancion_id, fecha) VALUES (?, ?)`, e[0], e[1]); err != nil {
			t.Fatal(err)
		}
	}
	utc, err := b.Presentacion(0, 40*dia, time.UTC)
	if err != nil || utc.Escuchas != 3 || utc.Distintas != 2 || utc.Dias != 3 {
		t.Fatalf("en UTC: %+v %v", utc, err)
	}
	chile, _ := b.Presentacion(0, 40*dia, time.FixedZone("Chile", -3*3600))
	if chile.Dias != 2 {
		t.Errorf("días en Chile: %d", chile.Dias)
	}
	if want := (2*a.DuracionMs + c.DuracionMs) / 1000; utc.Segundos != want {
		t.Errorf("segundos: %d, se esperaba %d", utc.Segundos, want)
	}
	total := 0
	for _, g := range utc.Generos {
		total += g.Veces
	}
	if total != 3 {
		t.Errorf("géneros: %+v", utc.Generos)
	}
}
