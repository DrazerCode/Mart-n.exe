package biblioteca

import (
	"fmt"
	"strings"
	"testing"
	"time"
)

// coleccionFalsa: 8 artistas (2 discos de 6 canciones cada uno), géneros Rock/Pop/Jazz.
func coleccionFalsa(t *testing.T, b *Biblioteca) map[string][]int64 {
	t.Helper()
	ahora := time.Now().Unix()
	exec := func(q string, a ...any) int64 {
		r, err := b.bd.Exec(q, a...)
		if err != nil {
			t.Fatal(err)
		}
		id, _ := r.LastInsertId()
		return id
	}
	carpeta := exec(`INSERT INTO carpetas (volumen, ruta, ultima_ruta, agregada) VALUES ('', '/m', '/m', ?)`, ahora)
	artistas := map[string]string{
		"Soda Stereo": "Rock", "Los Prisioneros": "Rock", "Virus": "Pop", "Los Bunkers": "Rock",
		"Radiohead": "Alternativo", "Miles Davis": "Jazz", "Mon Laferte": "Pop", "Café Tacvba": "Rock",
	}
	canciones := map[string][]int64{}
	n := 0
	for nombre, genero := range artistas {
		a := exec(`INSERT INTO artistas (nombre, nombre_orden) VALUES (?, ?)`, nombre, nombre)
		for d := range 2 {
			disco := exec(`INSERT INTO discos (artista_id, titulo, genero, portada, agregado) VALUES (?, ?, ?, ?, ?)`,
				a, fmt.Sprintf("Disco %d", d+1), genero, fmt.Sprintf("p%s%d", nombre, d), ahora)
			for p := range 6 {
				n++
				id := exec(`INSERT INTO canciones (carpeta_id, ruta, disco_id, titulo, artista, pista, duracion_ms, tamano, modificada, agregada)
					VALUES (?, ?, ?, ?, ?, ?, 200000, 1, 1, ?)`, carpeta, fmt.Sprintf("%d.mp3", n), disco, fmt.Sprintf("%s %d-%d", nombre, d, p), nombre, p+1, ahora)
				canciones[nombre] = append(canciones[nombre], id)
			}
		}
	}
	return canciones
}

func TestMezclas(t *testing.T) {
	b := abrir(t)
	c := coleccionFalsa(t, b)
	ahora := time.Now()

	// Sin escuchas: solo «Por descubrir» (todo está sin escuchar).
	m, err := b.Mezclas(ahora, 1)
	if err != nil {
		t.Fatal(err)
	}
	if len(m) != 1 || m[0].Tipo != "descubrir" || len(m[0].Canciones) != 8*maxPorArtistaDes {
		t.Fatalf("sin escuchas: %d mezclas", len(m))
	}

	// Escuchas: mucho Soda Stereo, algo de Virus y Miles Davis.
	escuchar := func(id int64, veces int) {
		for i := range veces {
			b.bd.Exec(`INSERT INTO escuchas (cancion_id, fecha) VALUES (?, ?)`, id, ahora.Add(-time.Duration(i+1)*time.Hour).Unix())
			b.bd.Exec(`UPDATE canciones SET escuchas = escuchas + 1 WHERE id = ?`, id)
		}
	}
	for i, id := range c["Soda Stereo"] {
		escuchar(id, 10-i/2)
	}
	for _, id := range c["Virus"][:6] {
		escuchar(id, 3)
	}
	for _, id := range c["Miles Davis"][:4] {
		escuchar(id, 2)
	}
	// ListenBrainz dice que Virus se parece a Soda Stereo (aunque el género sea otro).
	if err := b.GuardarParecidos("Soda Stereo", map[string]float64{"Virus": 0.9, "Artista que no tengo": 0.8}); err != nil {
		t.Fatal(err)
	}

	m, err = b.Mezclas(ahora, 7)
	if err != nil {
		t.Fatal(err)
	}
	tipos := map[string]Mezcla{}
	for _, x := range m {
		tipos[x.Clave] = x
		t.Logf("%s (%d): %s", x.Titulo, len(x.Canciones), x.Descripcion)
		if len(x.Canciones) < minMezcla || len(x.Portadas) == 0 || x.DuracionMs == 0 {
			t.Fatalf("mezcla incompleta: %+v", x)
		}
		vistas := map[int64]bool{}
		for i, s := range x.Canciones {
			if vistas[s.ID] {
				t.Fatalf("%s repite una canción", x.Titulo)
			}
			vistas[s.ID] = true
			if i > 0 && s.Artista == x.Canciones[i-1].Artista && x.Tipo != "artista" {
				t.Fatalf("%s: dos seguidas de %s", x.Titulo, s.Artista)
			}
		}
	}
	fav, ok := tipos["favoritas"]
	if !ok {
		t.Fatal("falta «Tus favoritas»")
	}
	for _, s := range fav.Canciones {
		if s.Escuchas == 0 {
			t.Fatalf("favorita sin escuchas: %+v", s)
		}
	}
	soda, ok := tipos["artista:Soda Stereo"]
	if !ok {
		t.Fatalf("falta «Mezcla de Soda Stereo»: %v", m)
	}
	cuenta := map[string]int{}
	for _, s := range soda.Canciones {
		cuenta[s.Artista]++
	}
	if cuenta["Soda Stereo"] == 0 || cuenta["Soda Stereo"] > maxDelArtista || cuenta["Virus"] == 0 || cuenta["Miles Davis"] > 0 {
		t.Fatalf("Mezcla de Soda Stereo: %v", cuenta)
	}
	for a, n := range cuenta {
		if a != "Soda Stereo" && n > maxPorArtista {
			t.Fatalf("%s aparece %d veces", a, n)
		}
	}
	if !strings.HasPrefix(soda.Descripcion, "Soda Stereo con ") {
		t.Fatalf("descripción: %q", soda.Descripcion)
	}
	if _, ok := tipos["genero:Rock"]; !ok {
		t.Fatal("falta «Mezcla Rock»")
	}
	for _, s := range tipos["descubrir"].Canciones {
		if s.Escuchas > maxEscuchasDes {
			t.Fatalf("por descubrir con escuchas: %+v", s)
		}
	}
	// La misma semilla da lo mismo; otra semilla, otra cosa.
	otra, _ := b.Mezclas(ahora, 7)
	if fmt.Sprint(otra) != fmt.Sprint(m) {
		t.Fatal("misma semilla, distinto resultado")
	}
	otra, _ = b.Mezclas(ahora, 8)
	if fmt.Sprint(otra) == fmt.Sprint(m) {
		t.Fatal("otra semilla, mismo resultado")
	}
}
