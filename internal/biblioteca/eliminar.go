package biblioteca

// Eliminar una canción de la Colección (0.10.12): su archivo va a la Papelera de
// reciclaje y se quita de la base. Hacen falta las dos cosas: si solo se quitara de
// la base, el vigilante la volvería a agregar al leer la carpeta.
//
// Con la canción se van sus escuchas, estrellas, listas, acordes detectados y letra
// traducida (claves foráneas con CASCADE, ver bd.go). Se quedan su hoja del Cancionero
// y su línea en el historial de «Agregar» (SET NULL).

import (
	"database/sql"
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"time"
)

// ErrSinPapelera: la unidad de la canción (USB, red) no tiene Papelera de reciclaje.
var ErrSinPapelera = errors.New("esa unidad no tiene Papelera de reciclaje")

// Variables para que las pruebas no llenen la Papelera de verdad.
var (
	tirar         = aLaPapelera
	hayPapelera   = tienePapelera
	esperaTirar   = 150 * time.Millisecond
	intentosTirar = 12 // ~2 s: la canción que sonaba tarda un poco en soltarse
)

// PapeleraPara dice si el archivo de la canción se podrá recuperar de la Papelera.
func (b *Biblioteca) PapeleraPara(id int64) (bool, error) {
	ruta, err := b.RutaCancion(id)
	if err != nil {
		return false, err
	}
	return hayPapelera(ruta), nil
}

// Eliminar manda la canción a la Papelera (y su gemelo FLAC, si tiene) y la quita de la
// base. Sin Papelera devuelve ErrSinPapelera, salvo que definitivo = true: ahí borra el
// archivo para siempre.
func (b *Biblioteca) Eliminar(id int64, definitivo bool) error {
	b.escritor.Lock() // el vigilante no lee mientras tanto
	defer b.escritor.Unlock()
	var flac sql.NullInt64
	if err := b.bd.QueryRow(`SELECT flac_id FROM canciones WHERE id = ?`, id).Scan(&flac); err != nil {
		return err
	}
	// Primero el gemelo: si algo falla a medio camino, la canción (el MP3) sigue entera.
	ids := []int64{id}
	if flac.Valid {
		ids = []int64{flac.Int64, id}
	}
	rutas := make([]string, len(ids))
	for i, uno := range ids {
		ruta, err := b.RutaCancion(uno)
		if err != nil {
			return err
		}
		if !definitivo && !hayPapelera(ruta) {
			return ErrSinPapelera
		}
		rutas[i] = ruta
	}
	for i, uno := range ids {
		if err := quitarArchivo(rutas[i], definitivo); err != nil {
			return err
		}
		if err := b.quitarDeLaBase(uno); err != nil {
			return err
		}
	}
	return nil
}

// quitarArchivo insiste un momento: Windows no deja mover un archivo que sigue abierto.
func quitarArchivo(ruta string, definitivo bool) error {
	var err error
	for i := 0; i < intentosTirar; i++ {
		if _, e := os.Stat(ruta); os.IsNotExist(e) {
			return nil // ya no estaba, o se fue recién
		}
		if definitivo {
			err = os.Remove(ruta)
		} else {
			err = tirar(ruta)
		}
		if err == nil {
			if _, e := os.Stat(ruta); os.IsNotExist(e) {
				return nil
			}
			err = errors.New("el archivo sigue en su lugar")
			break // se canceló en el aviso de Windows: no insistir
		}
		time.Sleep(esperaTirar)
	}
	return fmt.Errorf("no se pudo eliminar %s (¿está abierto en otro programa?): %w", filepath.Base(ruta), err)
}

func (b *Biblioteca) quitarDeLaBase(id int64) error {
	tx, err := b.bd.Begin()
	if err != nil {
		return err
	}
	defer tx.Rollback()
	for _, p := range []string{
		`UPDATE canciones SET flac_id = NULL WHERE flac_id = ?`,
		// Sin clave foránea: SQLite puede dar este número a otra canción más adelante.
		`DELETE FROM respaldo_etiquetas WHERE cancion_id = ?`,
		`DELETE FROM canciones WHERE id = ?`,
	} {
		if _, err := tx.Exec(p, id); err != nil {
			return err
		}
	}
	if err := limpiarHuerfanos(tx); err != nil {
		return err
	}
	return tx.Commit()
}
