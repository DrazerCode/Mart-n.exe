package biblioteca

// descubrimientos.go: lo que guarda el Descubridor sobre música que NO está en la colección
// (v0.8, etapa 2). La búsqueda en internet la hace el paquete descubrir; aquí solo se guarda.

import (
	"database/sql"
	"encoding/json"
	"time"
)

// Descubrimiento: una canción (del día) o un disco (de la semana) recomendado.
type Descubrimiento struct {
	ID          int64             `json:"id"`
	Periodo     string            `json:"periodo"`
	Tipo        string            `json:"tipo"` // cancion | disco
	Artista     string            `json:"artista"`
	ArtistaMBID string            `json:"artistaMbid"`
	Titulo      string            `json:"titulo"`
	Disco       string            `json:"disco"`
	Anio        int               `json:"anio"`
	Portada     string            `json:"portada"`
	Muestra     string            `json:"muestra"`
	Enlaces     map[string]string `json:"enlaces"`
	Afinidad    int               `json:"afinidad"`
	Segura      bool              `json:"segura"`
	Motivo      string            `json:"motivo"`
	Puente      string            `json:"puente"`
	Estado      string            `json:"estado"`
	Creado      int64             `json:"creado"`
}

// ArtistaMB devuelve el MBID guardado de un artista (ok = ya se buscó, aunque no exista).
func (b *Biblioteca) ArtistaMB(nombre string) (mbid string, ok bool) {
	err := b.bd.QueryRow(`SELECT mbid FROM artistas_mb WHERE clave = ?`, clave(nombre)).Scan(&mbid)
	return mbid, err == nil
}

func (b *Biblioteca) PonerArtistaMB(nombre, mbid string) error {
	_, err := b.bd.Exec(`INSERT INTO artistas_mb (clave, mbid, revisado) VALUES (?, ?, ?)
		ON CONFLICT (clave) DO UPDATE SET mbid = excluded.mbid, revisado = excluded.revisado`, clave(nombre), mbid, time.Now().Unix())
	return err
}

const columnasDesc = `id, periodo, tipo, artista, artista_mbid, titulo, disco, anio, portada, muestra, enlaces,
	afinidad, segura, motivo, puente, estado, creado`

func leerDescubrimientos(filas *sql.Rows, err error) ([]Descubrimiento, error) {
	if err != nil {
		return nil, err
	}
	defer filas.Close()
	l := []Descubrimiento{}
	for filas.Next() {
		var d Descubrimiento
		var enlaces string
		if err := filas.Scan(&d.ID, &d.Periodo, &d.Tipo, &d.Artista, &d.ArtistaMBID, &d.Titulo, &d.Disco, &d.Anio,
			&d.Portada, &d.Muestra, &enlaces, &d.Afinidad, &d.Segura, &d.Motivo, &d.Puente, &d.Estado, &d.Creado); err != nil {
			return nil, err
		}
		json.Unmarshal([]byte(enlaces), &d.Enlaces)
		l = append(l, d)
	}
	return l, filas.Err()
}

// DescubrimientosDe: los de un periodo (sin los descartados), los seguros primero.
func (b *Biblioteca) DescubrimientosDe(periodo string) ([]Descubrimiento, error) {
	return leerDescubrimientos(b.bd.Query(`SELECT `+columnasDesc+` FROM descubrimientos
		WHERE periodo = ? AND estado <> 'descartado' ORDER BY segura DESC, afinidad DESC, id`, periodo))
}

// HayDescubrimientos: si el periodo ya se buscó (aunque se hayan descartado todos).
func (b *Biblioteca) HayDescubrimientos(periodo string) bool {
	var n int
	b.bd.QueryRow(`SELECT count(*) FROM descubrimientos WHERE periodo = ?`, periodo).Scan(&n)
	return n > 0
}

// Guardados: los que se guardaron para conseguir más adelante, el más nuevo primero.
func (b *Biblioteca) DescubrimientosGuardados() ([]Descubrimiento, error) {
	return leerDescubrimientos(b.bd.Query(`SELECT ` + columnasDesc + ` FROM descubrimientos
		WHERE estado = 'guardado' ORDER BY creado DESC, id DESC`))
}

// AgregarDescubrimientos guarda lo encontrado para un periodo.
func (b *Biblioteca) AgregarDescubrimientos(l []Descubrimiento) error {
	tx, err := b.bd.Begin()
	if err != nil {
		return err
	}
	defer tx.Rollback()
	ahora := time.Now().Unix()
	for _, d := range l {
		enlaces, _ := json.Marshal(d.Enlaces)
		if _, err := tx.Exec(`INSERT INTO descubrimientos (periodo, tipo, artista, artista_mbid, titulo, disco, anio,
			portada, muestra, enlaces, afinidad, segura, motivo, puente, creado) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
			d.Periodo, d.Tipo, d.Artista, d.ArtistaMBID, d.Titulo, d.Disco, d.Anio, d.Portada, d.Muestra, string(enlaces),
			d.Afinidad, d.Segura, d.Motivo, d.Puente, ahora); err != nil {
			return err
		}
	}
	return tx.Commit()
}

// MarcarDescubrimiento: estado ” (nada), 'guardado' o 'descartado'.
func (b *Biblioteca) MarcarDescubrimiento(id int64, estado string) error {
	if estado != "" && estado != "guardado" && estado != "descartado" {
		estado = ""
	}
	_, err := b.bd.Exec(`UPDATE descubrimientos SET estado = ? WHERE id = ?`, estado, id)
	return err
}

// ArtistasYaRecomendados: claves de artistas que no conviene repetir: los descartados
// (siempre) y los recomendados desde `desde`.
func (b *Biblioteca) ArtistasYaRecomendados(desde time.Time) (map[string]bool, error) {
	filas, err := b.bd.Query(`SELECT DISTINCT lower(trim(artista)) FROM descubrimientos
		WHERE estado = 'descartado' OR creado >= ?`, desde.Unix())
	if err != nil {
		return nil, err
	}
	defer filas.Close()
	m := map[string]bool{}
	for filas.Next() {
		var a string
		if filas.Scan(&a) == nil {
			m[a] = true
		}
	}
	return m, filas.Err()
}

// ArtistasDeLaColeccion: claves de todos los artistas que ya tienes (de disco y de canción).
func (b *Biblioteca) ArtistasDeLaColeccion() (map[string]bool, error) {
	filas, err := b.bd.Query(`SELECT lower(trim(nombre)) FROM artistas UNION SELECT lower(trim(artista)) FROM canciones WHERE artista <> ''`)
	if err != nil {
		return nil, err
	}
	defer filas.Close()
	m := map[string]bool{}
	for filas.Next() {
		var a string
		if filas.Scan(&a) == nil {
			m[a] = true
		}
	}
	return m, filas.Err()
}
