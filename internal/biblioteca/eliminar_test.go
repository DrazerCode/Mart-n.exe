package biblioteca

import (
	"errors"
	"os"
	"path/filepath"
	"testing"
	"time"
)

// conPapelera reemplaza la Papelera de Windows por una carpeta temporal.
func conPapelera(t *testing.T, hay bool) string {
	t.Helper()
	papelera := t.TempDir()
	t1, t2, t3 := tirar, hayPapelera, esperaTirar
	t.Cleanup(func() { tirar, hayPapelera, esperaTirar = t1, t2, t3 })
	hayPapelera = func(string) bool { return hay }
	esperaTirar = time.Millisecond
	tirar = func(ruta string) error { return os.Rename(ruta, filepath.Join(papelera, filepath.Base(ruta))) }
	return papelera
}

func leerPrueba(t *testing.T) (*Biblioteca, []Cancion) {
	t.Helper()
	b := abrir(t)
	if _, err := b.AgregarCarpeta(copiarMusica(t)); err != nil {
		t.Fatal(err)
	}
	if _, err := b.Leer(nil); err != nil {
		t.Fatal(err)
	}
	cs, err := b.TodasLasCanciones()
	if err != nil || len(cs) < 5 {
		t.Fatalf("%d canciones, %v", len(cs), err)
	}
	return b, cs
}

func (b *Biblioteca) contar(t *testing.T, consulta string, args ...any) (n int) {
	t.Helper()
	if err := b.bd.QueryRow(consulta, args...).Scan(&n); err != nil {
		t.Fatal(err)
	}
	return n
}

func TestEliminar(t *testing.T) {
	papelera := conPapelera(t, true)
	b, cs := leerPrueba(t)
	id := cs[0].ID
	ruta, _ := b.RutaCancion(id)
	b.RegistrarEscucha(id)
	lista, _ := b.CrearLista("Prueba")
	b.AgregarALista(lista, []int64{id, cs[1].ID})
	for _, q := range []string{
		`INSERT INTO hojas (cancion_id, titulo, creada, modificada) VALUES (?, 'Hoja', 1, 1)`,
		`INSERT INTO audios (cancion_id, titulo, estado, fecha) VALUES (?, 'Audio', 'listo', 1)`,
		`INSERT INTO acordes_detectados (cancion_id, version, estado) VALUES (?, 1, 1)`,
		`INSERT INTO traducciones (cancion_id, huella, lineas) VALUES (?, 'x', '[]')`,
	} {
		if _, err := b.bd.Exec(q, id); err != nil {
			t.Fatal(err)
		}
	}

	if err := b.Eliminar(id, false); err != nil {
		t.Fatal(err)
	}
	if _, err := os.Stat(ruta); !os.IsNotExist(err) {
		t.Error("el archivo sigue en la carpeta de música")
	}
	if _, err := os.Stat(filepath.Join(papelera, filepath.Base(ruta))); err != nil {
		t.Error("el archivo no llegó a la papelera:", err)
	}
	for _, tabla := range []string{"escuchas", "lista_canciones", "acordes_detectados", "traducciones", "hojas", "audios"} {
		if n := b.contar(t, `SELECT count(*) FROM `+tabla+` WHERE cancion_id = ?`, id); n != 0 {
			t.Errorf("%s todavía nombra la canción (%d)", tabla, n)
		}
	}
	if b.contar(t, `SELECT count(*) FROM hojas`) != 1 || b.contar(t, `SELECT count(*) FROM audios`) != 1 {
		t.Error("la hoja del Cancionero y el historial de Agregar se tienen que quedar")
	}
	if n := b.contar(t, `SELECT count(*) FROM lista_canciones`); n != 1 {
		t.Errorf("la otra canción de la lista debía quedarse (%d)", n)
	}
	// Al releer no vuelve, y no se tocó ninguna otra.
	res, err := b.Leer(nil)
	if err != nil || res.Nuevas+res.Borradas != 0 {
		t.Errorf("al releer: %+v, %v", res, err)
	}
	if n := b.contar(t, `SELECT count(*) FROM canciones`); n != len(cs)-1 {
		t.Errorf("quedaron %d canciones, se esperaban %d", n, len(cs)-1)
	}
	if n := b.contar(t, `SELECT count(*) FROM discos WHERE id NOT IN (SELECT disco_id FROM canciones)`); n != 0 {
		t.Errorf("%d discos vacíos", n)
	}
}

func TestEliminarConGemeloFLAC(t *testing.T) {
	conPapelera(t, true)
	b, cs := leerPrueba(t)
	mp3, flac := cs[0].ID, cs[1].ID
	r1, _ := b.RutaCancion(mp3)
	r2, _ := b.RutaCancion(flac)
	if _, err := b.bd.Exec(`UPDATE canciones SET flac_id = ? WHERE id = ?`, flac, mp3); err != nil {
		t.Fatal(err)
	}
	if err := b.Eliminar(mp3, false); err != nil {
		t.Fatal(err)
	}
	for _, r := range []string{r1, r2} {
		if _, err := os.Stat(r); !os.IsNotExist(err) {
			t.Errorf("%s sigue ahí", r)
		}
	}
	if n := b.contar(t, `SELECT count(*) FROM canciones`); n != len(cs)-2 {
		t.Errorf("quedaron %d canciones", n)
	}
}

func TestEliminarSinPapelera(t *testing.T) {
	conPapelera(t, false)
	b, cs := leerPrueba(t)
	id := cs[0].ID
	ruta, _ := b.RutaCancion(id)
	if err := b.Eliminar(id, false); !errors.Is(err, ErrSinPapelera) {
		t.Fatalf("sin papelera y sin permiso: %v", err)
	}
	if _, err := os.Stat(ruta); err != nil {
		t.Fatal("se borró sin permiso")
	}
	if err := b.Eliminar(id, true); err != nil {
		t.Fatal(err)
	}
	if _, err := os.Stat(ruta); !os.IsNotExist(err) {
		t.Error("no se borró")
	}
}

// Si el archivo no se puede mover, la canción se queda como estaba.
func TestEliminarArchivoOcupado(t *testing.T) {
	conPapelera(t, true)
	tirar = func(string) error { return errors.New("ocupado") }
	b, cs := leerPrueba(t)
	b.RegistrarEscucha(cs[0].ID)
	if err := b.Eliminar(cs[0].ID, false); err == nil {
		t.Fatal("se esperaba un error")
	}
	if b.contar(t, `SELECT count(*) FROM canciones`) != len(cs) || b.contar(t, `SELECT count(*) FROM escuchas`) != 1 {
		t.Error("se perdió algo aunque el archivo sigue ahí")
	}
}
