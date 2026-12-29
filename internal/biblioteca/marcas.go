package biblioteca

// Marcas (0.10.16): palabras propias para agrupar canciones («Anime», «En vivo»).
//
// Una marca ES una lista de tipo 'marca', como Favoritas es la de tipo 'favoritas'. Así hereda
// lo que ya hacen las listas (reordenar, sobrevivir a que el archivo se mueva, pasar del FLAC al
// MP3, verse en el teléfono) y no hizo falta otra tabla. Lo que la distingue de una manual:
//   - se ve junto al título de la canción (Cancion.Marcas) y filtra la Colección (Disco.Marcas);
//   - sirve de regla en las listas inteligentes («Marca es Anime», ver inteligentes.go);
//   - por eso no puede haber dos con el mismo nombre.
// Poner y quitar una marca es AgregarALista y QuitarDeLista.

import (
	"encoding/json"
	"errors"
	"fmt"
	"strings"
	"time"
)

var ErrMarcaRepetida = errors.New("ya hay una marca con ese nombre")

// Nombres: varios nombres que SQLite entrega juntos, separados por un carácter que nadie escribe.
type Nombres []string

const separador = "\x1f"

func (n *Nombres) Scan(v any) error {
	*n = nil
	switch t := v.(type) {
	case nil:
		return nil
	case string:
		if t != "" {
			*n = strings.Split(t, separador)
		}
		return nil
	}
	return fmt.Errorf("nombres: no se esperaba %T", v)
}

// MarcaDe: una marca vista desde un grupo de canciones (el menú «Marcas…»).
type MarcaDe struct {
	ID        int64  `json:"id"`
	Nombre    string `json:"nombre"`
	Canciones int    `json:"canciones"` // cuántas tiene en total
	Puestas   int    `json:"puestas"`   // cuántas de las que se preguntan
}

// MarcasDe: todas las marcas, y cuántas de esas canciones tiene cada una.
func (b *Biblioteca) MarcasDe(canciones []int64) ([]MarcaDe, error) {
	if canciones == nil {
		canciones = []int64{}
	}
	ids, _ := json.Marshal(canciones)
	filas, err := b.bd.Query(`SELECT l.id, l.nombre, count(lc.id),
		coalesce(sum(lc.cancion_id IN (SELECT value FROM json_each(?))), 0)
		FROM listas l LEFT JOIN lista_canciones lc ON lc.lista_id = l.id
		WHERE l.tipo = ? GROUP BY l.id ORDER BY l.nombre COLLATE NOCASE`, string(ids), TipoMarca)
	if err != nil {
		return nil, err
	}
	defer filas.Close()
	marcas := []MarcaDe{}
	for filas.Next() {
		var m MarcaDe
		if err := filas.Scan(&m.ID, &m.Nombre, &m.Canciones, &m.Puestas); err != nil {
			return nil, err
		}
		marcas = append(marcas, m)
	}
	return marcas, filas.Err()
}

// MarcasPorCancion: las marcas de cada canción que tiene alguna.
func (b *Biblioteca) MarcasPorCancion() (map[int64][]string, error) {
	filas, err := b.bd.Query(`SELECT lc.cancion_id, l.nombre FROM listas l JOIN lista_canciones lc ON lc.lista_id = l.id
		WHERE l.tipo = ? ORDER BY l.nombre COLLATE NOCASE`, TipoMarca)
	if err != nil {
		return nil, err
	}
	defer filas.Close()
	marcas := map[int64][]string{}
	for filas.Next() {
		var id int64
		var nombre string
		if err := filas.Scan(&id, &nombre); err != nil {
			return nil, err
		}
		marcas[id] = append(marcas[id], nombre)
	}
	return marcas, filas.Err()
}

// marcaLlamada: el id de la marca con ese nombre, sin fijarse en mayúsculas ni tildes (0 = no hay).
func (b *Biblioteca) marcaLlamada(nombre string) (int64, error) {
	marcas, err := b.MarcasDe(nil)
	if err != nil {
		return 0, err
	}
	igual := func(s string) string { return sinTildes.Replace(strings.ToLower(s)) }
	for _, m := range marcas {
		if igual(m.Nombre) == igual(nombre) {
			return m.ID, nil
		}
	}
	return 0, nil
}

// CrearMarca crea una marca vacía y devuelve su id. Si ya existe, devuelve esa.
func (b *Biblioteca) CrearMarca(nombre string) (int64, error) {
	nombre, err := limpiarNombre(nombre)
	if err != nil {
		return 0, errors.New("la marca necesita un nombre")
	}
	if id, err := b.marcaLlamada(nombre); err != nil || id != 0 {
		return id, err
	}
	ahora := time.Now().Unix()
	res, err := b.bd.Exec(`INSERT INTO listas (nombre, tipo, creada, modificada) VALUES (?, ?, ?, ?)`,
		nombre, TipoMarca, ahora, ahora)
	if err != nil {
		return 0, err
	}
	return res.LastInsertId()
}

// ConvertirLista pasa una lista manual a marca (o de vuelta), con sus canciones y su orden.
func (b *Biblioteca) ConvertirLista(id int64, aMarca bool) error {
	de, a := TipoMarca, TipoManual
	if aMarca {
		de, a = a, de
		var nombre string
		if err := b.bd.QueryRow(`SELECT nombre FROM listas WHERE id = ?`, id).Scan(&nombre); err != nil {
			return ErrListaNoExiste
		}
		if otra, err := b.marcaLlamada(nombre); err != nil {
			return err
		} else if otra != 0 && otra != id {
			return ErrMarcaRepetida
		}
	}
	res, err := b.bd.Exec(`UPDATE listas SET tipo = ?, modificada = ? WHERE id = ? AND tipo = ?`, a, time.Now().Unix(), id, de)
	if err != nil {
		return err
	}
	if n, _ := res.RowsAffected(); n == 0 {
		return errors.New("esa lista no se puede convertir")
	}
	return nil
}

// renombrarMarca cambia el nombre también en las reglas de las listas inteligentes que la usan.
func (b *Biblioteca) renombrarMarca(id int64, nombre string) error {
	if otra, err := b.marcaLlamada(nombre); err != nil {
		return err
	} else if otra != 0 && otra != id {
		return ErrMarcaRepetida
	}
	tx, err := b.bd.Begin()
	if err != nil {
		return err
	}
	defer tx.Rollback()
	var antes string
	if err := tx.QueryRow(`SELECT nombre FROM listas WHERE id = ?`, id).Scan(&antes); err != nil {
		return ErrListaNoExiste
	}
	filas, err := tx.Query(`SELECT id, reglas FROM listas WHERE tipo = ?`, TipoInteligente)
	if err != nil {
		return err
	}
	cambiadas := map[int64]string{}
	for filas.Next() {
		var lista int64
		var js string
		if err := filas.Scan(&lista, &js); err != nil {
			filas.Close()
			return err
		}
		var r Reglas
		if json.Unmarshal([]byte(js), &r) != nil {
			continue
		}
		toca := false
		for i := range r.Reglas {
			if g := &r.Reglas[i]; g.Campo == "marca" && strings.EqualFold(g.Valor, antes) {
				g.Valor, toca = nombre, true
			}
		}
		if toca {
			nuevo, _ := json.Marshal(r)
			cambiadas[lista] = string(nuevo)
		}
	}
	filas.Close()
	if err := filas.Err(); err != nil {
		return err
	}
	for lista, js := range cambiadas {
		if _, err := tx.Exec(`UPDATE listas SET reglas = ? WHERE id = ?`, js, lista); err != nil {
			return err
		}
	}
	if _, err := tx.Exec(`UPDATE listas SET nombre = ?, modificada = ? WHERE id = ?`, nombre, time.Now().Unix(), id); err != nil {
		return err
	}
	return tx.Commit()
}
