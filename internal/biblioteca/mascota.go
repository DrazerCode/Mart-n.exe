package biblioteca

// Mascota (0.11.4 y 0.11.5): lo que la interfaz necesita de la base para Maqui, Mamerta y Bodoca.
//
// Las reglas (huevo, vidas, cuidados, logros) están en frontend/js/mascota/reglas.js. Aquí solo
// se guarda su estado, un texto JSON en `ajustes`, y se cuentan las escuchas y el ensayo.
// Va en `ajustes` y no en una tabla propia porque es un solo dato que se lee y se escribe entero.

import (
	"encoding/json"
	"errors"
	"time"
)

const claveMascota = "mascota"

var ErrMascotaInvalida = errors.New("el estado de la mascota no es JSON")

// LeerMascota devuelve el estado guardado ("" = todavía no hay). Un error no es lo mismo que "":
// si se confundieran, la interfaz partiría de cero y borraría el álbum.
func (b *Biblioteca) LeerMascota() (string, error) {
	var v string
	err := b.bd.QueryRow(`SELECT coalesce(max(valor), '') FROM ajustes WHERE clave = ?`, claveMascota).Scan(&v)
	return v, err
}

func (b *Biblioteca) GuardarMascota(estado string) error {
	var o map[string]any
	if json.Unmarshal([]byte(estado), &o) != nil || o == nil {
		return ErrMascotaInvalida
	}
	return b.ponerAjuste(claveMascota, estado)
}

// GeneroOido: las escuchas de un género y un artista. Si el género falta, la interfaz lo saca de las
// marcas o de los otros discos del artista (mascota/sin-genero.js), igual que para el baile.
type GeneroOido struct {
	Genero  string  `json:"genero"`
	Artista string  `json:"artista"` // el de la canción
	Marcas  Nombres `json:"marcas"`  // solo si no hay género
	Veces   int     `json:"veces"`
	Noche   int     `json:"noche"`  // de noche: entre las 22 y las 5
	Nuevas  int     `json:"nuevas"` // de un artista que se empezó a escuchar hace poco
}

// Las marcas de la canción c, si su disco d no dice género.
const marcasSinGenero = `CASE WHEN d.genero <> '' THEN '' ELSE coalesce((SELECT group_concat(nombre, char(31)) FROM (SELECT l.nombre
	FROM lista_canciones x JOIN listas l ON l.id = x.lista_id WHERE x.cancion_id = c.id AND l.tipo = 'marca' ORDER BY l.nombre COLLATE NOCASE)), '') END`

// Habitos: qué se hizo en un periodo. Compararlo con el anterior decide la forma adulta.
type Habitos struct {
	Generos []GeneroOido `json:"generos"`
	Ensayo  int64        `json:"ensayo"` // segundos
	Dias    int          `json:"dias"`   // con alguna escucha o ensayo
}

const (
	nocheDesde = 22
	nocheHasta = 5
	// Un artista es «nuevo» durante los primeros 9 días desde que se escuchó por primera vez:
	// lo que dura la infancia de la mascota, para que los dos periodos se midan igual.
	artistaNuevo = 9 * 24 * 60 * 60
)

// Habitos cuenta desde (incluido) hasta (sin incluir), en hora Unix. El ensayo se guarda por día.
func (b *Biblioteca) Habitos(desde, hasta int64, zona *time.Location) (Habitos, error) {
	r := Habitos{Generos: []GeneroOido{}}
	dias := map[string]bool{}
	filas, err := b.bd.Query(`SELECT d.genero, c.artista, `+marcasSinGenero+`, e.fecha, e.fecha - p.primera < ?
		FROM escuchas e JOIN canciones c ON c.id = e.cancion_id JOIN discos d ON d.id = c.disco_id
		JOIN (SELECT d2.artista_id, min(e2.fecha) primera FROM escuchas e2 JOIN canciones c2 ON c2.id = e2.cancion_id
			JOIN discos d2 ON d2.id = c2.disco_id GROUP BY d2.artista_id) p ON p.artista_id = d.artista_id
		WHERE e.fecha >= ? AND e.fecha < ? ORDER BY e.fecha, e.id`, artistaNuevo, desde, hasta)
	if err != nil {
		return r, err
	}
	defer filas.Close()
	lugar := map[[3]string]int{}
	for filas.Next() {
		var genero, artista, marcas string
		var fecha int64
		var nueva bool
		if err := filas.Scan(&genero, &artista, &marcas, &fecha, &nueva); err != nil {
			return r, err
		}
		clave := [3]string{genero, artista, marcas}
		i, ok := lugar[clave]
		if !ok {
			i = len(r.Generos)
			lugar[clave] = i
			nuevo := GeneroOido{Genero: genero, Artista: artista}
			if err := nuevo.Marcas.Scan(marcas); err != nil {
				return r, err
			}
			r.Generos = append(r.Generos, nuevo)
		}
		g := &r.Generos[i]
		g.Veces++
		// La hora se calcula en Go: el «localtime» de SQLite no sabe de zonas en Windows.
		cuando := time.Unix(fecha, 0).In(zona)
		if h := cuando.Hour(); h >= nocheDesde || h < nocheHasta {
			g.Noche++
		}
		if nueva {
			g.Nuevas++
		}
		dias[cuando.Format(formatoDia)] = true
	}
	if err := filas.Err(); err != nil {
		return r, err
	}

	dia := func(unix int64) string { return time.Unix(unix, 0).In(zona).Format(formatoDia) }
	ensayos, err := b.bd.Query(`SELECT dia, sum(segundos) s FROM ensayo WHERE dia >= ? AND dia < ? GROUP BY dia HAVING s > 0`,
		dia(desde), dia(hasta))
	if err != nil {
		return r, err
	}
	defer ensayos.Close()
	for ensayos.Next() {
		var d string
		var s int64
		if err := ensayos.Scan(&d, &s); err != nil {
			return r, err
		}
		r.Ensayo += s
		dias[d] = true
	}
	r.Dias = len(dias)
	return r, ensayos.Err()
}

// ArtistaOido: las escuchas de un artista en un disco. Disco es el artista del disco, que puede ser otro
// (compilados, invitados), y Album, su título.
type ArtistaOido struct {
	Artista string `json:"artista"`
	Disco   string `json:"disco"`
	Album   string `json:"album"`
	Veces   int    `json:"veces"`
}

// Metas: los totales de siempre, para lo que se gana por logros.
type Metas struct {
	Generos   []GeneroOido  `json:"generos"`
	Artistas  []ArtistaOido `json:"artistas"`
	Canciones int           `json:"canciones"` // escuchadas
	Ensayo    int64         `json:"ensayo"`    // segundos
	Racha     int           `json:"racha"`     // días seguidos de ensayo
	Discos    int           `json:"discos"`

	// Para los logros (0.11.7). Total son las canciones de la Colección.
	Total       int   `json:"total"`
	Calificadas int   `json:"calificadas"`
	Letras      int   `json:"letras"`    // con letra, o que son instrumentales
	Completos   int   `json:"completos"` // discos con carátula, año y género
	Favoritas   int   `json:"favoritas"`
	Distintos   int   `json:"distintos"` // artistas escuchados
	Dias        int   `json:"dias"`      // días con alguna canción
	Decadas     []int `json:"decadas"`   // de las canciones escuchadas: 1990, 2000…
	Hojas       int   `json:"hojas"`     // canciones en el Cancionero
	Tablaturas  int   `json:"tablaturas"`
	Anime       int   `json:"anime"` // escuchas de canciones con la marca «Anime»
}

func (b *Biblioteca) Metas(ahora time.Time) (Metas, error) {
	r := Metas{Generos: []GeneroOido{}, Artistas: []ArtistaOido{}, Decadas: []int{}}
	filas, err := b.bd.Query(`SELECT d.genero, c.artista, ` + marcasSinGenero + ` marcas, count(*) FROM escuchas e JOIN canciones c ON c.id = e.cancion_id
		JOIN discos d ON d.id = c.disco_id GROUP BY d.genero, c.artista, marcas ORDER BY d.genero, c.artista, marcas`)
	if err != nil {
		return r, err
	}
	defer filas.Close()
	for filas.Next() {
		var g GeneroOido
		if err := filas.Scan(&g.Genero, &g.Artista, &g.Marcas, &g.Veces); err != nil {
			return r, err
		}
		r.Generos = append(r.Generos, g)
		r.Canciones += g.Veces
	}
	if err := filas.Err(); err != nil {
		return r, err
	}
	artistas, err := b.bd.Query(`SELECT c.artista, a.nombre, d.titulo, count(*) FROM escuchas e JOIN canciones c ON c.id = e.cancion_id
		JOIN discos d ON d.id = c.disco_id JOIN artistas a ON a.id = d.artista_id GROUP BY c.artista, d.id ORDER BY c.artista, a.nombre, d.titulo`)
	if err != nil {
		return r, err
	}
	defer artistas.Close()
	for artistas.Next() {
		var a ArtistaOido
		if err := artistas.Scan(&a.Artista, &a.Disco, &a.Album, &a.Veces); err != nil {
			return r, err
		}
		r.Artistas = append(r.Artistas, a)
	}
	if err := artistas.Err(); err != nil {
		return r, err
	}
	if err := b.bd.QueryRow(`SELECT coalesce(sum(segundos), 0) FROM ensayo`).Scan(&r.Ensayo); err != nil {
		return r, err
	}
	if r.Racha, err = b.racha(ahora); err != nil {
		return r, err
	}
	total, err := b.Resumen()
	if err != nil {
		return r, err
	}
	r.Discos, r.Total = total.Discos, total.Canciones
	return r, b.contarLogros(&r, ahora.Location())
}

// contarLogros: lo que no sale de las escuchas por género y artista.
func (b *Biblioteca) contarLogros(r *Metas, zona *time.Location) error {
	if err := b.bd.QueryRow(`SELECT
		(SELECT count(*) FROM canciones WHERE oculta = 0 AND calificacion > 0),
		(SELECT count(*) FROM canciones WHERE oculta = 0 AND (tiene_letra = 1 OR letra_buscada = 1)),
		(SELECT count(*) FROM discos d WHERE d.portada <> '' AND d.anio > 0 AND d.genero <> ''
			AND EXISTS (SELECT 1 FROM canciones c WHERE c.disco_id = d.id AND c.oculta = 0)),
		(SELECT count(*) FROM lista_canciones x JOIN listas l ON l.id = x.lista_id WHERE l.tipo = 'favoritas'),
		(SELECT count(DISTINCT c.artista COLLATE NOCASE) FROM escuchas e JOIN canciones c ON c.id = e.cancion_id WHERE c.artista <> ''),
		(SELECT count(*) FROM hojas), (SELECT count(*) FROM tablaturas),
		(SELECT count(*) FROM escuchas e WHERE e.cancion_id IN (SELECT x.cancion_id FROM lista_canciones x
			JOIN listas l ON l.id = x.lista_id WHERE l.tipo = 'marca' AND l.nombre = 'Anime' COLLATE NOCASE))`).
		Scan(&r.Calificadas, &r.Letras, &r.Completos, &r.Favoritas, &r.Distintos, &r.Hojas, &r.Tablaturas, &r.Anime); err != nil {
		return err
	}
	decadas, err := b.bd.Query(`SELECT DISTINCT d.anio / 10 * 10 FROM escuchas e JOIN canciones c ON c.id = e.cancion_id
		JOIN discos d ON d.id = c.disco_id WHERE d.anio > 0 ORDER BY 1`)
	if err != nil {
		return err
	}
	defer decadas.Close()
	for decadas.Next() {
		var d int
		if err := decadas.Scan(&d); err != nil {
			return err
		}
		r.Decadas = append(r.Decadas, d)
	}
	if err := decadas.Err(); err != nil {
		return err
	}
	// Los días se cuentan en la hora local, que SQLite no sabe con horario de verano.
	fechas, err := b.bd.Query(`SELECT fecha FROM escuchas`)
	if err != nil {
		return err
	}
	defer fechas.Close()
	dias := map[string]bool{}
	for fechas.Next() {
		var f int64
		if err := fechas.Scan(&f); err != nil {
			return err
		}
		dias[time.Unix(f, 0).In(zona).Format(formatoDia)] = true
	}
	r.Dias = len(dias)
	return fechas.Err()
}
