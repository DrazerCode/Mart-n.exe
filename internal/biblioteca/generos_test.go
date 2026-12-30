package biblioteca

import "testing"

func TestNombrarGeneros(t *testing.T) {
	b := abrir(t)
	if _, err := b.AgregarCarpeta(copiarMusica(t)); err != nil {
		t.Fatal(err)
	}
	if _, err := b.Leer(nil); err != nil {
		t.Fatal(err)
	}
	discos, _ := b.Discos()
	for i, g := range []string{"17", "(6)", "80s"} {
		b.bd.Exec(`UPDATE discos SET genero = ? WHERE id = ?`, g, discos[i].ID)
	}
	if err := b.nombrarGeneros(); err != nil {
		t.Fatal(err)
	}
	quedo := map[int64]string{}
	discos2, _ := b.Discos()
	for _, d := range discos2 {
		quedo[d.ID] = d.Genero
	}
	for i, q := range []string{"Rock", "Grunge", "80s"} {
		if quedo[discos[i].ID] != q {
			t.Errorf("%q, se esperaba %q", quedo[discos[i].ID], q)
		}
	}
}
