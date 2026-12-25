package biblioteca

// Cancionero (v0.10): canciones con sus acordes.
//
// Una «hoja» es la letra de una canción con los acordes puestos, en formato ChordPro
// («[Am]Guardé la [F]tarde»). Puede venir de una canción de la Colección (cancion_id)
// o ser propia, sin archivo. Todo vive en la base: los archivos de música no se tocan.
//
// Los «cancioneros» agrupan hojas («Música chilena»). Una hoja puede estar en varios.
//
// Aquí solo se guarda: entender los acordes, transponer y calcular el tono lo hace la
// interfaz (frontend/js/ensayo/cancion.js), que manda el resultado listo.
//
// Si el archivo de la canción desaparece, la hoja se queda (con su título y artista) y
// vuelve a unirse sola cuando la canción regresa (ver HojaDeCancion).

import (
	"database/sql"
	"encoding/json"
	"errors"
	"strings"
	"time"
)

var (
	ErrHojaNoExiste       = errors.New("esa canción ya no está en el Cancionero")
	ErrCancioneroNoExiste = errors.New("ese cancionero ya no existe")
)

// Hoja es una canción del Cancionero.
type Hoja struct {
	ID          int64    `json:"id"`
	CancionID   int64    `json:"cancionId"` // 0 = propia, o su archivo ya no está
	Titulo      string   `json:"titulo"`
	Artista     string   `json:"artista"`
	Genero      string   `json:"genero"`
	Tono        string   `json:"tono"`       // «Am», sin transponer
	Transporte  int      `json:"transporte"` // semitonos (−11 a 11)
	Cejilla     int      `json:"cejilla"`    // traste (0 a 11)
	Velocidad   int      `json:"velocidad"`  // del deslizador, píxeles por segundo (0 = la calcula la interfaz)
	Texto       string   `json:"texto"`      // ChordPro, con los acordes que suenan
	Acordes     []string `json:"acordes"`    // los distintos, en orden de aparición
	Cancioneros []int64  `json:"cancioneros"`
	DuracionMs  int64    `json:"duracionMs"`
	Portada     string   `json:"portada"` // la que cargó Martin ("" si no); se cambia con PonerPortadaHoja
	Ubicacion   string   `json:"ubicacion"` // en qué segundo suena cada acorde; se cambia con GuardarUbicacion
	Modificada  int64    `json:"modificada"`
}

// GrupoHojas es un cancionero propio.
type GrupoHojas struct {
	ID     int64  `json:"id"`
	Nombre string `json:"nombre"`
}

// Cancionero es todo lo que necesita la pantalla: se filtra en la interfaz, sin volver a preguntar.
type Cancionero struct {
	Hojas       []Hoja       `json:"hojas"`
	Cancioneros []GrupoHojas `json:"cancioneros"`
}

// El género manda desde la Colección si la canción está; el escrito a mano vale para las propias.
const consultaHojas = `SELECT h.id, coalesce(h.cancion_id, 0), h.titulo, h.artista,
	coalesce(nullif(h.genero, ''), d.genero, ''), h.tono, h.transporte, h.cejilla, h.velocidad, h.texto, h.acordes,
	coalesce(c.duracion_ms, 0), h.portada, h.ubicacion, h.modificada
	FROM hojas h LEFT JOIN canciones c ON c.id = h.cancion_id LEFT JOIN discos d ON d.id = c.disco_id`

func leerHoja(leer func(...any) error) (Hoja, error) {
	h := Hoja{Cancioneros: []int64{}}
	var acordes string
	err := leer(&h.ID, &h.CancionID, &h.Titulo, &h.Artista, &h.Genero, &h.Tono, &h.Transporte, &h.Cejilla,
		&h.Velocidad, &h.Texto, &acordes, &h.DuracionMs, &h.Portada, &h.Ubicacion, &h.Modificada)
	if json.Unmarshal([]byte(acordes), &h.Acordes) != nil || h.Acordes == nil {
		h.Acordes = []string{}
	}
	return h, err
}

// Cancionero devuelve todas las hojas (por título) y los cancioneros (por nombre).
func (b *Biblioteca) Cancionero() (Cancionero, error) {
	r := Cancionero{Hojas: []Hoja{}, Cancioneros: []GrupoHojas{}}
	filas, err := b.bd.Query(consultaHojas + ` ORDER BY h.titulo COLLATE NOCASE, h.id`)
	if err != nil {
		return r, err
	}
	defer filas.Close()
	lugar := map[int64]int{}
	for filas.Next() {
		h, err := leerHoja(filas.Scan)
		if err != nil {
			return r, err
		}
		lugar[h.ID] = len(r.Hojas)
		r.Hojas = append(r.Hojas, h)
	}
	if err := filas.Err(); err != nil {
		return r, err
	}
	grupos, err := b.bd.Query(`SELECT id, nombre FROM cancioneros ORDER BY nombre COLLATE NOCASE, id`)
	if err != nil {
		return r, err
	}
	defer grupos.Close()
	for grupos.Next() {
		var g GrupoHojas
		if err := grupos.Scan(&g.ID, &g.Nombre); err != nil {
			return r, err
		}
		r.Cancioneros = append(r.Cancioneros, g)
	}
	if err := grupos.Err(); err != nil {
		return r, err
	}
	pares, err := b.bd.Query(`SELECT hoja_id, cancionero_id FROM cancionero_hojas ORDER BY cancionero_id`)
	if err != nil {
		return r, err
	}
	defer pares.Close()
	for pares.Next() {
		var hoja, grupo int64
		if err := pares.Scan(&hoja, &grupo); err != nil {
			return r, err
		}
		if i, ok := lugar[hoja]; ok {
			r.Hojas[i].Cancioneros = append(r.Hojas[i].Cancioneros, grupo)
		}
	}
	return r, pares.Err()
}

// GuardarHoja crea (ID 0) o actualiza una hoja y devuelve su id. Una canción de la
// Colección tiene una sola hoja: si ya existe, se actualiza esa. No toca los cancioneros.
func (b *Biblioteca) GuardarHoja(h Hoja) (int64, error) {
	h.Titulo = strings.Join(strings.Fields(h.Titulo), " ")
	h.Artista = strings.Join(strings.Fields(h.Artista), " ")
	if h.Titulo == "" {
		return 0, errors.New("la canción necesita un título")
	}
	if h.Acordes == nil {
		h.Acordes = []string{}
	}
	acordes, err := json.Marshal(h.Acordes)
	if err != nil {
		return 0, err
	}
	tx, err := b.bd.Begin()
	if err != nil {
		return 0, err
	}
	defer tx.Rollback()
	var cancion any // NULL si es propia
	if h.CancionID != 0 {
		cancion = h.CancionID
		if h.ID == 0 {
			err := tx.QueryRow(`SELECT id FROM hojas WHERE cancion_id = ?`, h.CancionID).Scan(&h.ID)
			if err != nil && err != sql.ErrNoRows {
				return 0, err
			}
		}
	}
	ahora := time.Now().Unix()
	if h.ID == 0 {
		res, err := tx.Exec(`INSERT INTO hojas (cancion_id, de_coleccion, titulo, artista, genero, tono, transporte, cejilla,
			velocidad, texto, acordes, creada, modificada) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
			cancion, h.CancionID != 0, h.Titulo, h.Artista, h.Genero, h.Tono, h.Transporte, h.Cejilla, h.Velocidad,
			h.Texto, string(acordes), ahora, ahora)
		if err != nil {
			return 0, err
		}
		if h.ID, err = res.LastInsertId(); err != nil {
			return 0, err
		}
	} else {
		// El vínculo con la Colección no se cambia desde aquí.
		res, err := tx.Exec(`UPDATE hojas SET titulo = ?, artista = ?, genero = ?, tono = ?, transporte = ?, cejilla = ?,
			velocidad = ?, texto = ?, acordes = ?, modificada = ? WHERE id = ?`,
			h.Titulo, h.Artista, h.Genero, h.Tono, h.Transporte, h.Cejilla, h.Velocidad, h.Texto, string(acordes), ahora, h.ID)
		if err != nil {
			return 0, err
		}
		if n, _ := res.RowsAffected(); n == 0 {
			return 0, ErrHojaNoExiste
		}
	}
	if err := marcarTieneAcordes(tx, h.CancionID); err != nil {
		return 0, err
	}
	return h.ID, tx.Commit()
}

// HojaDeCancion devuelve la hoja de una canción de la Colección, o nil si no tiene.
// Una hoja que perdió su archivo se une de nuevo si coinciden título y artista.
func (b *Biblioteca) HojaDeCancion(cancion int64) (*Hoja, error) {
	h, err := leerHoja(b.bd.QueryRow(consultaHojas+` WHERE h.cancion_id = ?`, cancion).Scan)
	if err == sql.ErrNoRows {
		var id int64
		err = b.bd.QueryRow(`SELECT h.id FROM hojas h JOIN canciones c ON c.id = ?
			WHERE h.de_coleccion = 1 AND h.cancion_id IS NULL
			  AND lower(h.titulo) = lower(c.titulo) AND lower(h.artista) = lower(c.artista)
			ORDER BY h.modificada DESC LIMIT 1`, cancion).Scan(&id)
		if err == sql.ErrNoRows {
			return nil, nil
		} else if err != nil {
			return nil, err
		}
		if _, err := b.bd.Exec(`UPDATE hojas SET cancion_id = ? WHERE id = ?`, cancion, id); err != nil {
			return nil, err
		}
		if err := marcarTieneAcordes(b.bd, cancion); err != nil {
			return nil, err
		}
		h, err = leerHoja(b.bd.QueryRow(consultaHojas+` WHERE h.id = ?`, id).Scan)
	}
	if err != nil {
		return nil, err
	}
	return &h, nil
}

// GuardarUbicacion guarda en qué segundo suena cada acorde de una hoja.
func (b *Biblioteca) GuardarUbicacion(hoja int64, ubicacion string) error {
	_, err := b.bd.Exec(`UPDATE hojas SET ubicacion = ? WHERE id = ?`, ubicacion, hoja)
	return err
}

func (b *Biblioteca) BorrarHoja(id int64) error {
	var cancion sql.NullInt64
	if err := b.bd.QueryRow(`SELECT cancion_id FROM hojas WHERE id = ?`, id).Scan(&cancion); err != nil {
		return ErrHojaNoExiste
	}
	if _, err := b.bd.Exec(`DELETE FROM hojas WHERE id = ?`, id); err != nil {
		return err
	}
	return marcarTieneAcordes(b.bd, cancion.Int64)
}

type ejecutor interface {
	Exec(string, ...any) (sql.Result, error)
}

// marcarTieneAcordes pone al día el ícono de acordes de la Colección.
func marcarTieneAcordes(e ejecutor, cancion int64) error {
	if cancion == 0 {
		return nil
	}
	_, err := e.Exec(`UPDATE canciones SET tiene_acordes = EXISTS (SELECT 1 FROM hojas WHERE cancion_id = ?1 AND acordes <> '[]')
		WHERE id = ?1`, cancion)
	return err
}

// ---------- Cancioneros propios ----------

func (b *Biblioteca) CrearCancionero(nombre string) (int64, error) {
	nombre, err := limpiarNombre(nombre)
	if err != nil {
		return 0, errors.New("el cancionero necesita un nombre")
	}
	res, err := b.bd.Exec(`INSERT INTO cancioneros (nombre, creado) VALUES (?, ?)`, nombre, time.Now().Unix())
	if err != nil {
		return 0, err
	}
	return res.LastInsertId()
}

func (b *Biblioteca) RenombrarCancionero(id int64, nombre string) error {
	nombre, err := limpiarNombre(nombre)
	if err != nil {
		return errors.New("el cancionero necesita un nombre")
	}
	res, err := b.bd.Exec(`UPDATE cancioneros SET nombre = ? WHERE id = ?`, nombre, id)
	if err != nil {
		return err
	}
	if n, _ := res.RowsAffected(); n == 0 {
		return ErrCancioneroNoExiste
	}
	return nil
}

// BorrarCancionero borra el grupo; sus canciones siguen en el Cancionero.
func (b *Biblioteca) BorrarCancionero(id int64) error {
	_, err := b.bd.Exec(`DELETE FROM cancioneros WHERE id = ?`, id)
	return err
}

// PonerEnCancionero agrega (si) o saca (no) una hoja de un cancionero.
func (b *Biblioteca) PonerEnCancionero(cancionero, hoja int64, si bool) error {
	if !si {
		_, err := b.bd.Exec(`DELETE FROM cancionero_hojas WHERE cancionero_id = ? AND hoja_id = ?`, cancionero, hoja)
		return err
	}
	_, err := b.bd.Exec(`INSERT INTO cancionero_hojas (cancionero_id, hoja_id) VALUES (?, ?) ON CONFLICT DO NOTHING`, cancionero, hoja)
	return err
}
