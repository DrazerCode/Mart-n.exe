package biblioteca

// Libreta (0.11.22): las notas libres que custodia la mascota, para ir anotando cosas de la app.
// No están atadas a una canción ni a un juego. La interfaz es frontend/js/mascota/libreta.js.

import (
	"errors"
	"strings"
	"time"
)

// NotaLibreta es una nota. Lista es cuándo se dio por resuelta (0 = sigue pendiente).
type NotaLibreta struct {
	ID     int64  `json:"id"`
	Texto  string `json:"texto"`
	Creada int64  `json:"creada"` // fechas Unix
	Lista  int64  `json:"lista"`
}

var ErrNotaVacia = errors.New("la nota está vacía")

// NotasLibreta: las pendientes y después las resueltas, cada grupo con la más nueva arriba.
func (b *Biblioteca) NotasLibreta() ([]NotaLibreta, error) {
	filas, err := b.bd.Query(`SELECT id, texto, creada, lista FROM libreta ORDER BY lista > 0, max(creada, lista) DESC, id DESC`)
	if err != nil {
		return nil, err
	}
	defer filas.Close()
	notas := []NotaLibreta{} // vacía, no nil: a la interfaz le llegaría null
	for filas.Next() {
		var n NotaLibreta
		if err := filas.Scan(&n.ID, &n.Texto, &n.Creada, &n.Lista); err != nil {
			return nil, err
		}
		notas = append(notas, n)
	}
	return notas, filas.Err()
}

func (b *Biblioteca) AnotarLibreta(texto string) error {
	if texto = strings.TrimSpace(texto); texto == "" {
		return ErrNotaVacia
	}
	_, err := b.bd.Exec(`INSERT INTO libreta (texto, creada) VALUES (?, ?)`, texto, time.Now().Unix())
	return err
}

func (b *Biblioteca) CambiarNotaLibreta(id int64, texto string) error {
	if texto = strings.TrimSpace(texto); texto == "" {
		return ErrNotaVacia
	}
	_, err := b.bd.Exec(`UPDATE libreta SET texto = ? WHERE id = ?`, texto, id)
	return err
}

// MarcarNotaLibreta la da por resuelta o la vuelve a dejar pendiente.
func (b *Biblioteca) MarcarNotaLibreta(id int64, lista bool) error {
	var cuando int64
	if lista {
		cuando = time.Now().Unix()
	}
	_, err := b.bd.Exec(`UPDATE libreta SET lista = ? WHERE id = ?`, cuando, id)
	return err
}

func (b *Biblioteca) BorrarNotaLibreta(id int64) error {
	_, err := b.bd.Exec(`DELETE FROM libreta WHERE id = ?`, id)
	return err
}
