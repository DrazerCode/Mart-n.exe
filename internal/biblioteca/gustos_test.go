package biblioteca

import (
	"testing"
	"time"
)

func TestDescubrir(t *testing.T) {
	b := abrir(t)
	if _, err := b.AgregarCarpeta(copiarMusica(t)); err != nil {
		t.Fatal(err)
	}
	if _, err := b.Leer(func(Progreso) {}); err != nil {
		t.Fatal(err)
	}
	ahora := time.Now()
	vacio, err := b.Descubrir(ahora, 1)
	if err != nil || len(vacio.Artistas) != 0 || len(vacio.Redescubre) == 0 {
		t.Fatalf("sin escuchas: %+v %v", vacio, err)
	}
	discos, _ := b.Discos()
	if len(discos) < 3 {
		t.Fatalf("hacen falta 3 discos de prueba, hay %d", len(discos))
	}
	t.Logf("%d discos", len(discos))
	// Disco 0: rock, muy escuchado hace 4 meses (olvidado). Disco 1: rock, nunca. Disco 2: jazz, nunca.
	b.bd.Exec(`UPDATE discos SET genero = 'Rock' WHERE id IN (?, ?)`, discos[0].ID, discos[1].ID)
	b.bd.Exec(`UPDATE discos SET genero = 'Jazz' WHERE id = ?`, discos[2].ID)
	var cancion int64
	b.bd.QueryRow(`SELECT id FROM canciones WHERE disco_id = ? LIMIT 1`, discos[0].ID).Scan(&cancion)
	for i := range 6 {
		b.bd.Exec(`INSERT INTO escuchas (cancion_id, fecha) VALUES (?, ?)`, cancion, ahora.Add(-time.Duration(24*120+i)*time.Hour).Unix())
	}
	r, err := b.Descubrir(ahora, 7)
	if err != nil {
		t.Fatal(err)
	}
	if len(r.Generos) == 0 || r.Generos[0].Nombre != "Rock" || r.Generos[0].Peso != 1 {
		t.Fatalf("géneros: %+v", r.Generos)
	}
	if len(r.Olvidadas) != 1 || r.Olvidadas[0].ID != cancion || r.Olvidadas[0].Veces != 6 {
		t.Fatalf("olvidadas: %+v", r.Olvidadas)
	}
	segura := map[int64]Recomendado{}
	for _, x := range r.Redescubre {
		segura[x.ID] = x
	}
	if x, ok := segura[discos[1].ID]; !ok && discos[1].Artista != discos[0].Artista {
		t.Fatalf("el otro disco de rock debía salir en Redescubre: %+v", r.Redescubre)
	} else if ok && (x.Afinidad < 30 || x.Etiqueta != "Nunca escuchado" || x.Motivo == "") {
		t.Fatalf("recomendado: %+v", x)
	}
	for _, x := range r.Arriesgar {
		if x.Afinidad >= 30 {
			t.Fatalf("arriesgado con afinidad alta: %+v", x)
		}
	}
	// La misma semilla da lo mismo; las escuchas del último mes no se «redescubren».
	otra, _ := b.Descubrir(ahora, 7)
	if len(otra.Redescubre) != len(r.Redescubre) || (len(r.Redescubre) > 0 && otra.Redescubre[0].ID != r.Redescubre[0].ID) {
		t.Fatal("misma semilla, distinto resultado")
	}
	b.bd.Exec(`INSERT INTO escuchas (cancion_id, fecha) VALUES (?, ?)`, cancion, ahora.Add(-time.Hour).Unix())
	r, _ = b.Descubrir(ahora, 7)
	for _, x := range append(r.Redescubre, r.Arriesgar...) {
		if x.ID == discos[0].ID {
			t.Fatal("un disco escuchado hoy no se redescubre")
		}
	}
	if len(r.Olvidadas) != 0 {
		t.Fatalf("ya no está olvidada: %+v", r.Olvidadas)
	}
}
