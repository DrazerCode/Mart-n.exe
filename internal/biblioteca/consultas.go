package biblioteca

import (
	"database/sql"
	"errors"
	"path/filepath"
	"strings"
	"time"
	"unicode"

	"golang.org/x/text/unicode/norm"
)

// Resumen: totales de la colección (para el inicio de Música).
type Resumen struct {
	Canciones int `json:"canciones"`
	Discos    int `json:"discos"`
	Artistas  int `json:"artistas"`
}

func (b *Biblioteca) Resumen() (Resumen, error) {
	var r Resumen
	err := b.bd.QueryRow(`SELECT (SELECT count(*) FROM canciones WHERE oculta = 0),
		(SELECT count(DISTINCT disco_id) FROM canciones WHERE oculta = 0),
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
	// Para ordenar por artista sin los artículos ("Prisioneros, Los").
	ArtistaOrden string `json:"artistaOrden"`
	// Promedio de las canciones calificadas (0 = ninguna calificada), de 1 a 5.
	Calificacion int   `json:"calificacion"`
	DuracionMs   int64 `json:"duracionMs"`
	// Las marcas que tiene alguna de sus canciones (ver marcas.go).
	Marcas Nombres `json:"marcas,omitempty"`
}

// Discos devuelve todos los discos ordenados por artista y año.
// La interfaz los reordena y filtra (son pocos cientos: es instantáneo).
func (b *Biblioteca) Discos() ([]Disco, error) {
	filas, err := b.bd.Query(`SELECT d.id, d.titulo, a.nombre, d.anio, d.genero, d.portada, d.color, d.agregado,
		count(c.id), coalesce(sum(c.escuchas), 0), a.nombre_orden,
		coalesce(round(avg(nullif(c.calificacion, 0))), 0), coalesce(sum(c.duracion_ms), 0),
		(SELECT group_concat(nombre, char(31)) FROM (SELECT DISTINCT m.nombre FROM canciones cm
			JOIN lista_canciones lm ON lm.cancion_id = cm.id JOIN listas m ON m.id = lm.lista_id
			WHERE cm.disco_id = d.id AND m.tipo = 'marca'))
		FROM discos d JOIN artistas a ON a.id = d.artista_id JOIN canciones c ON c.disco_id = d.id AND c.oculta = 0
		GROUP BY d.id ORDER BY a.nombre_orden COLLATE NOCASE, d.anio, d.titulo`)
	if err != nil {
		return nil, err
	}
	defer filas.Close()
	lista := []Disco{}
	for filas.Next() {
		var d Disco
		var cal float64
		if err := filas.Scan(&d.ID, &d.Titulo, &d.Artista, &d.Anio, &d.Genero, &d.Portada, &d.Color, &d.Agregado,
			&d.Canciones, &d.Escuchas, &d.ArtistaOrden, &cal, &d.DuracionMs, &d.Marcas); err != nil {
			return nil, err
		}
		d.Calificacion = int(cal)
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
	// Solo en TodasLasCanciones: a qué disco pertenece.
	DiscoID int64  `json:"discoId,omitempty"`
	Disco   string `json:"disco,omitempty"`
	Portada string `json:"portada,omitempty"`
	Color   string `json:"color,omitempty"`  // color promedio de la portada (tiñe la barra de reproducción)
	Genero  string `json:"genero,omitempty"` // del disco (EQ automática por género)
	// Nivelación de volumen (ReplayGain), en dB; nil = aún no se sabe (ver volumen_rg.go).
	Ganancia      *float64 `json:"ganancia,omitempty"`
	GananciaDisco *float64 `json:"gananciaDisco,omitempty"`
	Pico          *float64 `json:"pico,omitempty"` // muestra más alta (1 = máximo sin saturar)
	// Modo FLAC (ver flac.go): el gemelo en FLAC de este MP3, y si el archivo mismo es FLAC.
	FlacID *int64 `json:"flacId,omitempty"`
	Flac   bool   `json:"flac,omitempty"`
	// ¿Está en la lista fija «Favoritas»? (ver favoritas.go)
	Favorita bool `json:"favorita,omitempty"`
	// Los nombres de sus marcas, por orden alfabético (ver marcas.go).
	Marcas Nombres `json:"marcas,omitempty"`
}

const columnasCancion = `c.id, c.titulo, c.artista, c.pista, c.num_disco, c.duracion_ms, c.escuchas, c.calificacion,
	c.tiene_letra, c.tiene_acordes, c.ganancia_pista, c.ganancia_disco, c.pico, c.flac_id, lower(c.ruta) LIKE '%.flac',
	EXISTS (SELECT 1 FROM lista_canciones lf JOIN listas f ON f.id = lf.lista_id WHERE lf.cancion_id = c.id AND f.tipo = 'favoritas'),
	(SELECT group_concat(nombre, char(31)) FROM (SELECT m.nombre FROM lista_canciones lm JOIN listas m ON m.id = lm.lista_id
		WHERE lm.cancion_id = c.id AND m.tipo = 'marca' ORDER BY m.nombre COLLATE NOCASE))`

// TodasLasCanciones sirve para "Aleatorio en toda la colección".
func (b *Biblioteca) TodasLasCanciones() ([]Cancion, error) {
	filas, err := b.bd.Query(`SELECT ` + columnasCancion + `, d.id, d.titulo, d.portada, d.color, d.genero
		FROM canciones c JOIN discos d ON d.id = c.disco_id WHERE c.oculta = 0`)
	if err != nil {
		return nil, err
	}
	defer filas.Close()
	lista := []Cancion{}
	for filas.Next() {
		var c Cancion
		if err := filas.Scan(&c.ID, &c.Titulo, &c.Artista, &c.Pista, &c.NumDisco, &c.DuracionMs, &c.Escuchas,
			&c.Calificacion, &c.TieneLetra, &c.TieneAcordes, &c.Ganancia, &c.GananciaDisco, &c.Pico, &c.FlacID, &c.Flac, &c.Favorita, &c.Marcas, &c.DiscoID, &c.Disco, &c.Portada, &c.Color, &c.Genero); err != nil {
			return nil, err
		}
		lista = append(lista, c)
	}
	return lista, filas.Err()
}

// BuscarDiscos devuelve los discos cuyo título, artista o alguna canción
// contiene el texto, sin importar mayúsculas ni tildes («ultimo» encuentra «Último»).
// Se compara en Go: el LIKE de SQLite solo iguala mayúsculas sin tilde ni ñ.
func (b *Biblioteca) BuscarDiscos(texto string) ([]int64, error) {
	busca := paraBuscar(strings.TrimSpace(texto))
	filas, err := b.bd.Query(`SELECT d.id, d.titulo, a.nombre, c.titulo, c.artista FROM discos d
		JOIN artistas a ON a.id = d.artista_id
		JOIN canciones c ON c.disco_id = d.id AND c.oculta = 0 ORDER BY d.id`)
	if err != nil {
		return nil, err
	}
	defer filas.Close()
	ids := []int64{}
	for filas.Next() {
		var id int64
		var disco, artista, cancion, invitado string
		if err := filas.Scan(&id, &disco, &artista, &cancion, &invitado); err != nil {
			return nil, err
		}
		if len(ids) > 0 && ids[len(ids)-1] == id {
			continue // vienen juntas las de cada disco: ya se encontró
		}
		for _, x := range []string{disco, artista, cancion, invitado} {
			if strings.Contains(paraBuscar(x), busca) {
				ids = append(ids, id)
				break
			}
		}
	}
	return ids, filas.Err()
}

// paraBuscar deja el texto en minúsculas y sin tildes, para comparar. Igual que `plano` de
// frontend/js/formato.js.
func paraBuscar(s string) string {
	return strings.Map(func(r rune) rune {
		if unicode.Is(unicode.Mn, r) {
			return -1
		}
		return unicode.ToLower(r)
	}, norm.NFD.String(s))
}

// Canciones de un disco, en el orden del disco.
func (b *Biblioteca) Canciones(disco int64) ([]Cancion, error) {
	filas, err := b.bd.Query(`SELECT `+columnasCancion+` FROM canciones c
		WHERE c.disco_id = ? AND c.oculta = 0 ORDER BY c.num_disco, c.pista, c.titulo`, disco)
	if err != nil {
		return nil, err
	}
	defer filas.Close()
	lista := []Cancion{}
	for filas.Next() {
		var c Cancion
		if err := filas.Scan(&c.ID, &c.Titulo, &c.Artista, &c.Pista, &c.NumDisco, &c.DuracionMs, &c.Escuchas,
			&c.Calificacion, &c.TieneLetra, &c.TieneAcordes, &c.Ganancia, &c.GananciaDisco, &c.Pico, &c.FlacID, &c.Flac, &c.Favorita, &c.Marcas); err != nil {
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
