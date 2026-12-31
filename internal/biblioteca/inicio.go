package biblioteca

import (
	"sort"
	"time"
)

// Inicio reúne lo que muestra la página de inicio de Música.
type Inicio struct {
	Resumen
	// Esta semana (hoy y los 6 días anteriores): cuánto se escuchó y el artista que más sonó.
	SegundosSemana int64  `json:"segundosSemana"`
	ArtistaSemana  string `json:"artistaSemana"`
	// La última canción escuchada (0 = nunca se ha escuchado nada): «Seguir escuchando».
	UltimaCancion int64 `json:"ultimaCancion"`
	UltimoDisco   int64 `json:"ultimoDisco"`
	// Discos escuchados últimamente, del más reciente al más antiguo.
	Recientes []DiscoReciente `json:"recientes"`
	// Discos agregados últimamente.
	Agregados []Disco `json:"agregados"`
	// Canciones más escuchadas en los últimos 30 días.
	MasEscuchadas []CancionTop `json:"masEscuchadas"`
	// Ensayo (ver ensayo.go): segundos de esta semana, días seguidos y canciones de 30 días.
	EnsayoSemana int64             `json:"ensayoSemana"`
	Racha        int               `json:"racha"`
	MasEnsayadas []CancionEnsayada `json:"masEnsayadas"`
}

type DiscoReciente struct {
	Disco
	Cuando int64 `json:"cuando"` // fecha de la última escucha (Unix)
}

type CancionTop struct {
	Cancion
	Veces int `json:"veces"` // escuchas en el periodo
}

const (
	maxRecientes = 8
	maxAgregados = 8
	maxTop       = 6
	// Para «Esta semana sonó mucho X»: hacen falta al menos estas escuchas del artista.
	minEscuchasArtista = 3
)

// Inicio calcula los datos del inicio de Música tomando `ahora` como referencia.
func (b *Biblioteca) Inicio(ahora time.Time) (Inicio, error) {
	r := Inicio{Recientes: []DiscoReciente{}, Agregados: []Disco{}, MasEscuchadas: []CancionTop{}, MasEnsayadas: []CancionEnsayada{}}
	var err error
	if r.Resumen, err = b.Resumen(); err != nil {
		return r, err
	}
	if err := b.ensayoDelInicio(&r, ahora); err != nil {
		return r, err
	}
	semana := inicioSemana(ahora).Unix()
	mes := ahora.Add(-30 * 24 * time.Hour).Unix()

	// Tiempo escuchado esta semana (cada escucha cuenta la duración de la canción).
	if err := b.bd.QueryRow(`SELECT coalesce(sum(c.duracion_ms), 0) / 1000 FROM escuchas e
		JOIN canciones c ON c.id = e.cancion_id WHERE e.fecha >= ?`, semana).Scan(&r.SegundosSemana); err != nil {
		return r, err
	}
	var veces int
	err = b.bd.QueryRow(`SELECT a.nombre, count(*) n FROM escuchas e
		JOIN canciones c ON c.id = e.cancion_id JOIN discos d ON d.id = c.disco_id JOIN artistas a ON a.id = d.artista_id
		WHERE e.fecha >= ? AND a.nombre NOT IN ('Varios artistas', 'Various Artists') -- no es un artista (no distingue mayúsculas)
		GROUP BY a.id ORDER BY n DESC, max(e.fecha) DESC LIMIT 1`, semana).Scan(&r.ArtistaSemana, &veces)
	if err == nil && veces < minEscuchasArtista {
		r.ArtistaSemana = ""
	}

	// Última canción escuchada.
	b.bd.QueryRow(`SELECT c.id, c.disco_id FROM escuchas e JOIN canciones c ON c.id = e.cancion_id
		ORDER BY e.fecha DESC, e.id DESC LIMIT 1`).Scan(&r.UltimaCancion, &r.UltimoDisco)

	// Los discos completos salen de Discos() (son pocos cientos).
	discos, err := b.Discos()
	if err != nil {
		return r, err
	}
	porID := make(map[int64]Disco, len(discos))
	for _, d := range discos {
		porID[d.ID] = d
	}

	filas, err := b.bd.Query(`SELECT c.disco_id, max(e.fecha) f FROM escuchas e JOIN canciones c ON c.id = e.cancion_id
		GROUP BY c.disco_id ORDER BY f DESC LIMIT ?`, maxRecientes)
	if err != nil {
		return r, err
	}
	for filas.Next() {
		var id, cuando int64
		if err := filas.Scan(&id, &cuando); err != nil {
			filas.Close()
			return r, err
		}
		if d, ok := porID[id]; ok {
			r.Recientes = append(r.Recientes, DiscoReciente{Disco: d, Cuando: cuando})
		}
	}
	filas.Close()

	// Agregados: los más nuevos primero; si llegaron juntos (primera lectura), el último leído primero.
	sort.SliceStable(discos, func(i, j int) bool {
		if discos[i].Agregado != discos[j].Agregado {
			return discos[i].Agregado > discos[j].Agregado
		}
		return discos[i].ID > discos[j].ID
	})
	if len(discos) > maxAgregados {
		discos = discos[:maxAgregados]
	}
	r.Agregados = discos

	r.MasEscuchadas, err = b.cancionesTop(mes, ahora.Unix()+1, maxTop)
	return r, err
}

// cancionesTop: las más escuchadas desde una fecha y antes de otra (Unix). En los empates, la más reciente.
func (b *Biblioteca) cancionesTop(desde, hasta int64, limite int) ([]CancionTop, error) {
	lista := []CancionTop{}
	filas, err := b.bd.Query(`SELECT `+columnasCancion+`, d.id, d.titulo, d.portada, d.color, d.genero, count(*) n
		FROM escuchas e JOIN canciones c ON c.id = e.cancion_id JOIN discos d ON d.id = c.disco_id
		WHERE e.fecha >= ? AND e.fecha < ? GROUP BY c.id ORDER BY n DESC, max(e.fecha) DESC LIMIT ?`, desde, hasta, limite)
	if err != nil {
		return lista, err
	}
	defer filas.Close()
	for filas.Next() {
		var t CancionTop
		c := &t.Cancion
		if err := filas.Scan(&c.ID, &c.Titulo, &c.Artista, &c.Pista, &c.NumDisco, &c.DuracionMs, &c.Escuchas,
			&c.Calificacion, &c.TieneLetra, &c.TieneAcordes, &c.Ganancia, &c.GananciaDisco, &c.Pico, &c.FlacID, &c.Flac, &c.Favorita, &c.Marcas, &c.DiscoID, &c.Disco, &c.Portada, &c.Color, &c.Genero, &t.Veces); err != nil {
			return lista, err
		}
		lista = append(lista, t)
	}
	return lista, filas.Err()
}

// Escuchada: una entrada del historial (una canción y cuándo sonó).
type Escuchada struct {
	Cancion
	Fecha int64 `json:"fecha"` // Unix
}

// Historial devuelve las últimas escuchas, de la más reciente a la más antigua.
// Una escucha se anota cuando se oyó más de la mitad de la canción.
func (b *Biblioteca) Historial(limite int) ([]Escuchada, error) {
	filas, err := b.bd.Query(`SELECT `+columnasCancion+`, d.id, d.titulo, d.portada, d.color, d.genero, e.fecha
		FROM escuchas e JOIN canciones c ON c.id = e.cancion_id JOIN discos d ON d.id = c.disco_id
		ORDER BY e.fecha DESC, e.id DESC LIMIT ?`, limite)
	if err != nil {
		return nil, err
	}
	defer filas.Close()
	lista := []Escuchada{}
	for filas.Next() {
		var h Escuchada
		c := &h.Cancion
		if err := filas.Scan(&c.ID, &c.Titulo, &c.Artista, &c.Pista, &c.NumDisco, &c.DuracionMs, &c.Escuchas,
			&c.Calificacion, &c.TieneLetra, &c.TieneAcordes, &c.Ganancia, &c.GananciaDisco, &c.Pico, &c.FlacID, &c.Flac, &c.Favorita, &c.Marcas, &c.DiscoID, &c.Disco, &c.Portada, &c.Color, &c.Genero, &h.Fecha); err != nil {
			return nil, err
		}
		lista = append(lista, h)
	}
	return lista, filas.Err()
}
