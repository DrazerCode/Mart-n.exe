package biblioteca

import (
	"os"
	"path/filepath"
	"testing"
)

func idsDe(canciones []Cancion) []int64 {
	ids := make([]int64, len(canciones))
	for i, c := range canciones {
		ids[i] = c.ID
	}
	return ids
}

func iguales(a, b []int64) bool {
	if len(a) != len(b) {
		return false
	}
	for i := range a {
		if a[i] != b[i] {
			return false
		}
	}
	return true
}

func TestListas(t *testing.T) {
	b := abrir(t)
	b.AgregarCarpeta(copiarMusica(t))
	b.Leer(nil)
	todas, _ := b.TodasLasCanciones()
	ids := idsDe(todas)

	// Favoritas y Pendientes existen desde el comienzo y van primero, en ese orden.
	listas, err := b.Listas()
	if err != nil || len(listas) != 2 || listas[1].Tipo != TipoPendientes {
		t.Fatalf("se esperaban solo las dos fijas: %+v %v", listas, err)
	}
	pendientes := listas[1].ID
	if b.RenombrarLista(pendientes, "Otra") != ErrListaFija || b.BorrarLista(pendientes) != ErrListaFija {
		t.Error("Pendientes no se debe poder renombrar ni borrar")
	}

	if _, err := b.CrearLista("   "); err != ErrNombreVacio {
		t.Errorf("nombre vacío: %v", err)
	}
	id, err := b.CrearLista("  Para   la fogata ")
	if err != nil {
		t.Fatal(err)
	}
	n, _ := b.AgregarALista(id, []int64{ids[2], ids[0], ids[1]})
	if n != 3 {
		t.Errorf("agregadas = %d, se esperaban 3", n)
	}
	// Repetidas e inexistentes no se agregan.
	if n, _ = b.AgregarALista(id, []int64{ids[0], 99999, ids[3]}); n != 1 {
		t.Errorf("agregadas = %d, se esperaba 1", n)
	}
	enLista, _ := b.CancionesDeLista(id)
	if !iguales(idsDe(enLista), []int64{ids[2], ids[0], ids[1], ids[3]}) {
		t.Errorf("orden al agregar: %v", idsDe(enLista))
	}
	if enLista[0].Disco == "" {
		t.Error("las canciones de una lista deben traer su disco")
	}

	// Reordenar (las que no vienen quedan al final) y quitar.
	b.OrdenarLista(id, []int64{ids[3], ids[1]})
	enLista, _ = b.CancionesDeLista(id)
	if !iguales(idsDe(enLista), []int64{ids[3], ids[1], ids[2], ids[0]}) {
		t.Errorf("orden nuevo: %v", idsDe(enLista))
	}
	b.QuitarDeLista(id, []int64{ids[1]})
	if enLista, _ = b.CancionesDeLista(id); len(enLista) != 3 {
		t.Errorf("tras quitar quedan %d", len(enLista))
	}

	b.RenombrarLista(id, "Fogata")
	listas, _ = b.Listas()
	if len(listas) != 3 || listas[2].Nombre != "Fogata" || listas[2].Canciones != 3 || listas[2].DuracionMs == 0 {
		t.Errorf("listas: %+v", listas)
	}

	// Pendientes: sale sola al escucharse entera.
	b.AgregarALista(pendientes, []int64{ids[0]})
	if dentro, _ := b.ListasDeCancion(ids[0]); len(dentro) != 2 {
		t.Errorf("la canción debería estar en 2 listas: %v", dentro)
	}
	if quitada, _ := b.QuitarDePendientes(ids[0]); !quitada {
		t.Error("debería haber salido de Pendientes")
	}
	if quitada, _ := b.QuitarDePendientes(ids[0]); quitada {
		t.Error("ya no estaba en Pendientes")
	}

	if err := b.BorrarLista(id); err != nil {
		t.Fatal(err)
	}
	if listas, _ = b.Listas(); len(listas) != 2 {
		t.Errorf("tras borrar quedan %d listas", len(listas))
	}
	if r, _ := b.Resumen(); r.Canciones != 5 {
		t.Error("borrar una lista no debe tocar la colección")
	}
}

// Mover o renombrar un archivo no debe sacarlo de las listas ni perder sus escuchas.
func TestMoverConservaListasYEscuchas(t *testing.T) {
	b := abrir(t)
	carpeta := copiarMusica(t)
	b.AgregarCarpeta(carpeta)
	b.Leer(nil)
	discos, _ := b.Discos()
	var vieja Cancion
	for _, d := range discos {
		if d.Titulo == "La Voz de los 80" {
			c, _ := b.Canciones(d.ID)
			vieja = c[0]
		}
	}
	b.RegistrarEscucha(vieja.ID)
	lista, _ := b.CrearLista("Prueba")
	b.AgregarALista(lista, []int64{vieja.ID})

	os.Rename(filepath.Join(carpeta, "Los Prisioneros", "La Voz de los 80", "01.mp3"),
		filepath.Join(carpeta, "Sueltas", "movida.mp3"))
	res, _ := b.Leer(nil)
	if res.Nuevas != 1 || res.Borradas != 1 {
		t.Fatalf("se esperaba 1 nueva y 1 borrada: %+v", res)
	}
	enLista, _ := b.CancionesDeLista(lista)
	if len(enLista) != 1 || enLista[0].ID == vieja.ID || enLista[0].Titulo != vieja.Titulo {
		t.Fatalf("la canción movida debería seguir en la lista: %+v", enLista)
	}
	if enLista[0].Escuchas != 1 {
		t.Errorf("escuchas = %d, se esperaba 1", enLista[0].Escuchas)
	}
	if h, _ := b.Historial(10); len(h) != 1 || h[0].ID != enLista[0].ID {
		t.Errorf("el historial debería apuntar a la canción movida: %+v", h)
	}
}
