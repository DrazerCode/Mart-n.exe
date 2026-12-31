package biblioteca

import (
	"testing"
	"time"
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

func TestHabitosYMetas(t *testing.T) {
	b := abrir(t)
	if _, err := b.AgregarCarpeta(copiarMusica(t)); err != nil {
		t.Fatal(err)
	}
	if _, err := b.Leer(nil); err != nil {
		t.Fatal(err)
	}
	discos, _ := b.Discos()
	uno, otro := discos[0], discos[1]
	b.bd.Exec(`UPDATE discos SET genero = 'Punk' WHERE id = ?`, uno.ID)
	b.bd.Exec(`UPDATE canciones SET artista = 'Banda A' WHERE disco_id = ?`, uno.ID)
	b.bd.Exec(`UPDATE discos SET genero = 'Jazz' WHERE id = ?`, otro.ID)
	zona := time.FixedZone("Chile", -3*3600)
	oir := func(disco int64, dia, hora int) {
		t.Helper()
		if _, err := b.bd.Exec(`INSERT INTO escuchas (cancion_id, fecha) SELECT id, ? FROM canciones WHERE disco_id = ? LIMIT 1`,
			time.Date(2026, 12, dia, hora, 0, 0, 0, zona).Unix(), disco); err != nil {
			t.Fatal(err)
		}
	}
	oir(uno.ID, 1, 12)  // primera vez de ese artista
	oir(uno.ID, 20, 23) // de noche, y ya no es nuevo
	oir(uno.ID, 21, 4)  // de noche
	oir(otro.ID, 21, 5) // nuevo; a las 5 ya no es de noche
	b.AnotarEnsayo([]TramoEnsayo{{Dia: "2026-12-19", Herramienta: "acordes", Segundos: 50}, {Dia: "2026-12-22", Herramienta: "acordes", Segundos: 600}})

	r, err := b.Habitos(time.Date(2026, 12, 20, 0, 0, 0, 0, zona).Unix(), time.Date(2026, 12, 23, 0, 0, 0, 0, zona).Unix(), zona)
	if err != nil {
		t.Fatal(err)
	}
	es := func(g GeneroOido, genero string, veces, noche, nuevas int) bool {
		return g.Genero == genero && g.Artista != "" && len(g.Marcas) == 0 && g.Veces == veces && g.Noche == noche && g.Nuevas == nuevas
	}
	if len(r.Generos) != 2 || !es(r.Generos[0], "Punk", 2, 2, 0) || !es(r.Generos[1], "Jazz", 1, 0, 1) {
		t.Errorf("géneros: %+v", r.Generos)
	}
	if r.Ensayo != 600 || r.Dias != 3 {
		t.Errorf("ensayo %d, días %d", r.Ensayo, r.Dias)
	}
	m, err := b.Metas(time.Date(2026, 12, 22, 20, 0, 0, 0, time.Local))
	if err != nil {
		t.Fatal(err)
	}
	if m.Canciones != 4 || m.Ensayo != 650 || m.Racha != 1 || m.Discos != 3 || len(m.Generos) != 2 {
		t.Errorf("metas: %+v", m)
	}
	// Lo de los logros: días (en la hora de aquí), décadas, calificadas, completos…
	b.bd.Exec(`UPDATE discos SET anio = 1987, portada = 'x' WHERE id = ?`, uno.ID)
	b.bd.Exec(`UPDATE discos SET anio = 0 WHERE id = ?`, otro.ID)
	todas, _ := b.TodasLasCanciones()
	b.Calificar(todas[0].ID, 4)
	b.MarcarFavoritas([]int64{todas[0].ID, todas[1].ID}, true)
	var oida int64 // la del disco que se escuchó 3 veces
	b.bd.QueryRow(`SELECT cancion_id FROM escuchas GROUP BY cancion_id ORDER BY count(*) DESC LIMIT 1`).Scan(&oida)
	if _, err := b.CrearMarca("anime"); err != nil {
		t.Fatal(err)
	}
	b.bd.Exec(`INSERT INTO lista_canciones (lista_id, cancion_id, posicion, agregada) SELECT id, ?, 0, 0 FROM listas WHERE nombre = 'anime'`, oida)
	l, err := b.Metas(time.Date(2026, 12, 22, 20, 0, 0, 0, zona))
	if err != nil {
		t.Fatal(err)
	}
	if l.Dias != 3 || len(l.Decadas) != 1 || l.Decadas[0] != 1980 || l.Calificadas != 1 || l.Favoritas != 2 || l.Completos != 2 || l.Total != len(todas) || l.Hojas != 0 || l.Anime != 3 {
		t.Errorf("logros: %+v", l)
	}
	// Sin género, van el artista y las marcas para que la interfaz lo deduzca.
	b.bd.Exec(`UPDATE discos SET genero = '' WHERE id = ?`, uno.ID)
	s, err := b.Metas(time.Date(2026, 12, 22, 20, 0, 0, 0, zona))
	if err != nil {
		t.Fatal(err)
	}
	if g := s.Generos[0]; g.Genero != "" || g.Veces != 3 || g.Artista == "" || len(g.Marcas) != 1 || g.Marcas[0] != "anime" {
		t.Errorf("sin género: %+v", s.Generos)
	}
	hs, err := b.Habitos(time.Date(2026, 12, 20, 0, 0, 0, 0, zona).Unix(), time.Date(2026, 12, 23, 0, 0, 0, 0, zona).Unix(), zona)
	if err != nil {
		t.Fatal(err)
	}
	if g := hs.Generos[0]; g.Genero != "" || g.Veces != 2 || len(g.Marcas) != 1 {
		t.Errorf("hábitos sin género: %+v", hs.Generos)
	}
	veces := 0
	for _, a := range m.Artistas {
		veces += a.Veces
		if a.Album == "" {
			t.Errorf("sin título del disco: %+v", a)
		}
	}
	if veces != m.Canciones || len(m.Artistas) < 2 {
		t.Errorf("artistas: %+v", m.Artistas)
	}
}
