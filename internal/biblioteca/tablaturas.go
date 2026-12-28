package biblioteca

// Tablaturas (v0.11): lo que Martin escribe en Ensayo › Tablaturas.
//
// Aquí solo se guarda. El contenido (compases, pulsos y notas) es JSON de la interfaz: lo
// entiende y lo escribe frontend/js/ensayo/tablatura.js.

import (
	"encoding/json"
	"errors"
	"strings"
	"time"
)

var ErrTablaturaNoExiste = errors.New("esa tablatura ya no existe")

// Tablatura es una tablatura guardada.
type Tablatura struct {
	ID          int64  `json:"id"`
	Titulo      string `json:"titulo"`
	Instrumento string `json:"instrumento"` // guitarra, ukelele o bajo
	Afinacion   string `json:"afinacion"`   // el nombre que se muestra
	Cuerdas     []int  `json:"cuerdas"`     // notas MIDI, de la más grave a la más aguda
	Compas      string `json:"compas"`      // «4/4»
	Bpm         int    `json:"bpm"`
	Contenido   string `json:"contenido"` // JSON
	Hoja        int64  `json:"hoja"`      // la canción del Cancionero (0 = ninguna); una canción puede tener varias
	Modificada  int64  `json:"modificada"`
}

// Tablaturas devuelve todas, por título.
func (b *Biblioteca) Tablaturas() ([]Tablatura, error) {
	r := []Tablatura{}
	filas, err := b.bd.Query(`SELECT id, titulo, instrumento, afinacion, cuerdas, compas, bpm, contenido, coalesce(hoja_id, 0), modificada
		FROM tablaturas ORDER BY titulo COLLATE NOCASE, id`)
	if err != nil {
		return r, err
	}
	defer filas.Close()
	for filas.Next() {
		var t Tablatura
		var cuerdas string
		if err := filas.Scan(&t.ID, &t.Titulo, &t.Instrumento, &t.Afinacion, &cuerdas, &t.Compas, &t.Bpm, &t.Contenido, &t.Hoja, &t.Modificada); err != nil {
			return r, err
		}
		if err := json.Unmarshal([]byte(cuerdas), &t.Cuerdas); err != nil {
			return r, err
		}
		r = append(r, t)
	}
	return r, filas.Err()
}

// GuardarTablatura crea (ID 0) o actualiza una tablatura y devuelve su id.
func (b *Biblioteca) GuardarTablatura(t Tablatura) (int64, error) {
	t.Titulo = strings.Join(strings.Fields(t.Titulo), " ")
	if t.Titulo == "" {
		return 0, errors.New("la tablatura necesita un título")
	}
	if len(t.Cuerdas) == 0 {
		return 0, errors.New("la tablatura necesita una afinación")
	}
	if !json.Valid([]byte(t.Contenido)) {
		return 0, errors.New("el contenido de la tablatura está dañado")
	}
	cuerdas, err := json.Marshal(t.Cuerdas)
	if err != nil {
		return 0, err
	}
	// Si la canción se borró mientras tanto, la tablatura queda sin canción.
	const hoja = `(SELECT id FROM hojas WHERE id = ?)`
	ahora := time.Now().Unix()
	if t.ID == 0 {
		res, err := b.bd.Exec(`INSERT INTO tablaturas (titulo, instrumento, afinacion, cuerdas, compas, bpm, contenido, hoja_id, creada, modificada)
			VALUES (?, ?, ?, ?, ?, ?, ?, `+hoja+`, ?, ?)`,
			t.Titulo, t.Instrumento, t.Afinacion, string(cuerdas), t.Compas, t.Bpm, t.Contenido, t.Hoja, ahora, ahora)
		if err != nil {
			return 0, err
		}
		return res.LastInsertId()
	}
	res, err := b.bd.Exec(`UPDATE tablaturas SET titulo = ?, instrumento = ?, afinacion = ?, cuerdas = ?, compas = ?, bpm = ?,
		contenido = ?, hoja_id = `+hoja+`, modificada = ? WHERE id = ?`,
		t.Titulo, t.Instrumento, t.Afinacion, string(cuerdas), t.Compas, t.Bpm, t.Contenido, t.Hoja, ahora, t.ID)
	if err != nil {
		return 0, err
	}
	if n, _ := res.RowsAffected(); n == 0 {
		return 0, ErrTablaturaNoExiste
	}
	return t.ID, nil
}

func (b *Biblioteca) BorrarTablatura(id int64) error {
	_, err := b.bd.Exec(`DELETE FROM tablaturas WHERE id = ?`, id)
	return err
}
