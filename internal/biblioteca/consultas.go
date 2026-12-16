package biblioteca

import (
	"database/sql"
	"errors"
	"path/filepath"
	"time"
)

// Resumen: totales de la colección (para el inicio de Música).
type Resumen struct {
	Canciones int `json:"canciones"`
	Discos    int `json:"discos"`
	Artistas  int `json:"artistas"`
}

func (b *Biblioteca) Resumen() (Resumen, error) {
	var r Resumen
	err := b.bd.QueryRow(`SELECT (SELECT count(*) FROM canciones), (SELECT count(*) FROM discos),
		(SELECT count(*) FROM artistas)`).Scan(&r.Canciones, &r.Discos, &r.Artistas)
	return r, err
}

// Disco tal como lo necesita el Cover Flow.
type Disco struct {
	ID        int64  `json:"id"`
	Titulo    string `json:"titulo"`
	Artista   string `json:"artista"`
	Anio      int    `json:"anio"`
	Genero    string `json:"genero"`
	Portada   string `json:"portada"` // huella ("" si no tiene)
	Color     string `json:"color"`
	Canciones int    `json:"canciones"`
	Escuchas  int    `json:"escuchas"`
	Agregado  int64  `json:"agregado"`
}

// Discos devuelve todos los discos ordenados por artista y año.
// (Los filtros y otros órdenes llegan con la Colección, Etapa 4.)
func (b *Biblioteca) Discos() ([]Disco, error) {
	filas, err := b.bd.Query(`SELECT d.id, d.titulo, a.nombre, d.anio, d.genero, d.portada, d.color, d.agregado,
		count(c.id), coalesce(sum(c.escuchas), 0)
		FROM discos d JOIN artistas a ON a.id = d.artista_id JOIN canciones c ON c.disco_id = d.id
		GROUP BY d.id ORDER BY a.nombre_orden COLLATE NOCASE, d.anio, d.titulo`)
	if err != nil {
		return nil, err
	}
	defer filas.Close()
	var lista []Disco
	for filas.Next() {
		var d Disco
		if err := filas.Scan(&d.ID, &d.Titulo, &d.Artista, &d.Anio, &d.Genero, &d.Portada, &d.Color, &d.Agregado,
			&d.Canciones, &d.Escuchas); err != nil {
			return nil, err
		}
		lista = append(lista, d)
	}
	return lista, filas.Err()
}

// Cancion tal como la necesita la lista "Ver canciones".
type Cancion struct {
	ID           int64  `json:"id"`
	Titulo       string `json:"titulo"`
	Artista      string `json:"artista"`
	Pista        int    `json:"pista"`
	NumDisco     int    `json:"numDisco"`
	DuracionMs   int64  `json:"duracionMs"`
	Escuchas     int    `json:"escuchas"`
	Calificacion int    `json:"calificacion"`
	TieneLetra   bool   `json:"tieneLetra"`
	TieneAcordes bool   `json:"tieneAcordes"`
}

// Canciones de un disco, en el orden del disco.
func (b *Biblioteca) Canciones(disco int64) ([]Cancion, error) {
	filas, err := b.bd.Query(`SELECT id, titulo, artista, pista, num_disco, duracion_ms, escuchas, calificacion,
		tiene_letra, tiene_acordes FROM canciones WHERE disco_id = ? ORDER BY num_disco, pista, titulo`, disco)
	if err != nil {
		return nil, err
	}
	defer filas.Close()
	var lista []Cancion
	for filas.Next() {
		var c Cancion
		if err := filas.Scan(&c.ID, &c.Titulo, &c.Artista, &c.Pista, &c.NumDisco, &c.DuracionMs, &c.Escuchas,
			&c.Calificacion, &c.TieneLetra, &c.TieneAcordes); err != nil {
			return nil, err
		}
		lista = append(lista, c)
	}
	return lista, filas.Err()
}

var ErrSinConexion = errors.New("la unidad de esa canción no está conectada")

// RutaCancion devuelve el archivo de una canción en su ubicación actual.
func (b *Biblioteca) RutaCancion(id int64) (string, error) {
	var u ubicacion
	var rel string
	err := b.bd.QueryRow(`SELECT k.volumen, k.ruta, c.ruta FROM canciones c JOIN carpetas k ON k.id = c.carpeta_id
		WHERE c.id = ?`, id).Scan(&u.volumen, &u.ruta, &rel)
	if err == sql.ErrNoRows {
		return "", err
	} else if err != nil {
		return "", err
	}
	carpeta := localizar(u)
	if carpeta == "" {
		return "", ErrSinConexion
	}
	return filepath.Join(carpeta, filepath.FromSlash(rel)), nil
}

// RegistrarEscucha suma una escucha (se llama cuando se oyó más de la mitad).
func (b *Biblioteca) RegistrarEscucha(cancion int64) error {
	tx, err := b.bd.Begin()
	if err != nil {
		return err
	}
	defer tx.Rollback()
	if _, err := tx.Exec(`INSERT INTO escuchas (cancion_id, fecha) VALUES (?, ?)`, cancion, time.Now().Unix()); err != nil {
		return err
	}
	if _, err := tx.Exec(`UPDATE canciones SET escuchas = escuchas + 1 WHERE id = ?`, cancion); err != nil {
		return err
	}
	return tx.Commit()
}
