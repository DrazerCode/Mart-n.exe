package biblioteca

import "testing"

func TestCoincidencias(t *testing.T) {
	b := abrir(t)
	b.AgregarCarpeta(copiarMusica(t))
	b.Leer(nil)
	if _, err := b.bd.Exec(`UPDATE canciones SET titulo = 'Corazón de Papel - 2011 Remaster', artista = 'Los Ñandúes' WHERE id = 1`); err != nil {
		t.Fatal(err)
	}
	b.bd.Exec(`UPDATE canciones SET titulo = 'corazon de papel', artista = 'Otra' WHERE id = 2`)
	r, err := b.Coincidencias([]Audio{
		{ID: 1, Titulo: "CORAZON DE PAPEL", Artista: "los nandues"},                 // otra versión, mismo artista
		{ID: 2, Titulo: "Corazón de papel!", Artista: "Otra"},                       // la misma
		{ID: 3, Titulo: "Corazón de papel (En vivo)", Artista: "Tercera"},           // solo el nombre
		{ID: 4, Titulo: "Corazón de papel - 2011 remaster", Artista: "Los Ñandúes"}, // la misma
		{ID: 5, Titulo: "Corazón"}, {ID: 6},
	})
	if err != nil || len(r) != 4 {
		t.Fatalf("%+v %v", r, err)
	}
	for id, misma := range map[int64]bool{1: false, 2: true, 3: false, 4: true} {
		if r[id].Misma != misma {
			t.Errorf("%d: %+v", id, r[id])
		}
	}
	if r[1].Artista != "Los Ñandúes" {
		t.Errorf("debía preferir al mismo artista: %+v", r[1])
	}
}
