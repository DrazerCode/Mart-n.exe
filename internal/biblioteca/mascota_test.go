package biblioteca

import (
	"slices"
	"testing"
)

func TestMascotaGuardada(t *testing.T) {
	b := abrir(t)
	if v, err := b.LeerMascota(); v != "" || err != nil {
		t.Fatalf("sin mascota: %q, %v", v, err)
	}
	for _, malo := range []string{"", "null", "3", "{"} {
		if b.GuardarMascota(malo) != ErrMascotaInvalida {
			t.Errorf("se guardó %q", malo)
		}
	}
	for _, estado := range []string{`{"version":1}`, `{"version":1,"apodos":{"bodoca":"Bodo"}}`} {
		if err := b.GuardarMascota(estado); err != nil {
			t.Fatal(err)
		}
		if v, _ := b.LeerMascota(); v != estado {
			t.Errorf("volvió %q", v)
		}
	}
	b.bd.Close()
	if _, err := b.LeerMascota(); err == nil {
		t.Error("con la base cerrada debía dar error, no «sin mascota»")
	}
}

func TestGenerosOidos(t *testing.T) {
	b := abrir(t)
	if _, err := b.AgregarCarpeta(copiarMusica(t)); err != nil {
		t.Fatal(err)
	}
	if _, err := b.Leer(nil); err != nil {
		t.Fatal(err)
	}
	if g, err := b.GenerosOidos(); err != nil || g == nil || len(g) != 0 {
		t.Fatalf("sin escuchas: %v, %v", g, err)
	}
	discos, _ := b.Discos()
	b.bd.Exec(`UPDATE discos SET genero = 'Rap'`)
	b.bd.Exec(`UPDATE discos SET genero = 'Punk' WHERE id = ?`, discos[0].ID)
	b.bd.Exec(`UPDATE discos SET genero = 'Jazz' WHERE id = ?`, discos[1].ID)
	for _, d := range []int64{discos[0].ID, discos[0].ID, discos[1].ID} {
		c, _ := b.Canciones(d)
		if err := b.RegistrarEscucha(c[0].ID); err != nil {
			t.Fatal(err)
		}
	}
	if g, _ := b.GenerosOidos(); !slices.Equal(g, []string{"Jazz", "Punk"}) {
		t.Errorf("géneros: %v", g)
	}
}
