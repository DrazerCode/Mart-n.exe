package biblioteca

// Favoritas (0.8.7): las canciones con el corazón marcado.
//
// No hay una columna «favorita» en canciones: ser favorita es estar en la lista fija
// de tipo 'favoritas'. Así hereda lo que ya hacen las listas (reordenar, sobrevivir
// a que el archivo se mueva, pasar del FLAC al MP3) sin guardar el dato dos veces.
// La última marcada queda arriba.

import "time"

// MarcarFavoritas agrega (si) o quita (no) canciones de «Favoritas».
// Devuelve cuántas cambiaron de verdad.
func (b *Biblioteca) MarcarFavoritas(canciones []int64, si bool) (int, error) {
	var lista int64
	if err := b.bd.QueryRow(`SELECT id FROM listas WHERE tipo = ?`, TipoFavoritas).Scan(&lista); err != nil {
		return 0, err
	}
	if si {
		return b.agregarFavoritas(lista, canciones)
	}
	return len(canciones), b.QuitarDeLista(lista, canciones)
}

// agregarFavoritas pone las canciones arriba de todo, conservando el orden en que
// vienen (un disco entero queda con sus pistas en orden). Las que ya están no se mueven.
func (b *Biblioteca) agregarFavoritas(lista int64, canciones []int64) (int, error) {
	tx, err := b.bd.Begin()
	if err != nil {
		return 0, err
	}
	defer tx.Rollback()
	ahora := time.Now().Unix()
	agregadas := 0
	// De la última a la primera: cada una se pone sobre la anterior.
	for i := len(canciones) - 1; i >= 0; i-- {
		res, err := tx.Exec(`INSERT INTO lista_canciones (lista_id, cancion_id, posicion, agregada)
			SELECT ?1, id, (SELECT coalesce(min(posicion), 1) - 1 FROM lista_canciones WHERE lista_id = ?1), ?3
			FROM canciones WHERE id = ?2
			ON CONFLICT (lista_id, cancion_id) DO NOTHING`, lista, canciones[i], ahora)
		if err != nil {
			return 0, err
		}
		if n, _ := res.RowsAffected(); n > 0 {
			agregadas++
		}
	}
	if agregadas > 0 {
		if _, err := tx.Exec(`UPDATE listas SET modificada = ? WHERE id = ?`, ahora, lista); err != nil {
			return 0, err
		}
	}
	return agregadas, tx.Commit()
}
