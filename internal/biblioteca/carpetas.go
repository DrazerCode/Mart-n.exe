package biblioteca

import (
	"database/sql"
	"errors"
	"time"
)

// Carpeta es una carpeta de música elegida por el usuario.
type Carpeta struct {
	ID            int64  `json:"id"`
	Ruta          string `json:"ruta"`      // ruta completa actual (o la última conocida)
	Conectada     bool   `json:"conectada"` // false si la unidad (USB, disco) no está
	Canciones     int    `json:"canciones"`
	UltimaLectura int64  `json:"ultimaLectura"` // fecha Unix; 0 = nunca
	ubicacion     ubicacion
}

var ErrCarpetaRepetida = errors.New("esa carpeta ya está en la colección")

// AgregarCarpeta guarda una carpeta nueva (no la lee: para eso está Leer).
func (b *Biblioteca) AgregarCarpeta(ruta string) (int64, error) {
	u, err := ubicar(ruta)
	if err != nil {
		return 0, err
	}
	res, err := b.bd.Exec(`INSERT INTO carpetas (volumen, ruta, ultima_ruta, agregada) VALUES (?, ?, ?, ?)
		ON CONFLICT (volumen, ruta) DO NOTHING`, u.volumen, u.ruta, ruta, time.Now().Unix())
	if err != nil {
		return 0, err
	}
	if n, _ := res.RowsAffected(); n == 0 {
		return 0, ErrCarpetaRepetida
	}
	return res.LastInsertId()
}

// QuitarCarpeta saca la carpeta y sus canciones de la colección (los archivos no se tocan).
func (b *Biblioteca) QuitarCarpeta(id int64) error {
	b.escritor.Lock()
	defer b.escritor.Unlock()
	tx, err := b.bd.Begin()
	if err != nil {
		return err
	}
	defer tx.Rollback()
	if _, err := tx.Exec(`DELETE FROM carpetas WHERE id = ?`, id); err != nil {
		return err
	}
	if err := limpiarHuerfanos(tx); err != nil {
		return err
	}
	return tx.Commit()
}

// Carpetas devuelve todas las carpetas y averigua si están conectadas ahora.
func (b *Biblioteca) Carpetas() ([]Carpeta, error) {
	filas, err := b.bd.Query(`SELECT c.id, c.volumen, c.ruta, c.ultima_ruta, c.ultima_lectura,
		(SELECT count(*) FROM canciones WHERE carpeta_id = c.id)
		FROM carpetas c ORDER BY c.agregada`)
	if err != nil {
		return nil, err
	}
	defer filas.Close()
	lista := []Carpeta{} // vacía, no nil: a la interfaz le llegaría null
	for filas.Next() {
		var c Carpeta
		if err := filas.Scan(&c.ID, &c.ubicacion.volumen, &c.ubicacion.ruta, &c.Ruta, &c.UltimaLectura, &c.Canciones); err != nil {
			return nil, err
		}
		if actual := localizar(c.ubicacion); actual != "" {
			c.Ruta, c.Conectada = actual, true
		}
		lista = append(lista, c)
	}
	return lista, filas.Err()
}

// limpiarHuerfanos borra discos sin canciones y artistas sin discos.
func limpiarHuerfanos(tx *sql.Tx) error {
	if _, err := tx.Exec(`DELETE FROM discos WHERE id NOT IN (SELECT DISTINCT disco_id FROM canciones)`); err != nil {
		return err
	}
	_, err := tx.Exec(`DELETE FROM artistas WHERE id NOT IN (SELECT DISTINCT artista_id FROM discos)`)
	return err
}
