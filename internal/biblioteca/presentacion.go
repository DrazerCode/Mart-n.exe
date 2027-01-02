package biblioteca

import "time"

// Presentacion: lo que cuenta el recital del semestre o del año (frontend/js/presentacion/).
type Presentacion struct {
	MasEscuchado
	Segundos  int64       `json:"segundos"`  // cada escucha suma lo que dura la canción
	Distintas int         `json:"distintas"` // canciones
	Dias      int         `json:"dias"`      // días en que sonó algo
	Generos   []GeneroTop `json:"generos"`
}

// GeneroTop va por artista, porque hay bandas con baile propio y canciones sin género.
type GeneroTop struct {
	Genero  string `json:"genero"`
	Artista string `json:"artista"`
	Veces   int    `json:"veces"`
}

// Presentacion reúne un período: desde una fecha y antes de otra (Unix). Los días son los de la hora de zona.
func (b *Biblioteca) Presentacion(desde, hasta int64, zona *time.Location) (Presentacion, error) {
	r := Presentacion{Generos: []GeneroTop{}}
	var err error
	if r.MasEscuchado, err = b.LoMasEscuchado(desde, hasta); err != nil {
		return r, err
	}
	if err := b.bd.QueryRow(`SELECT coalesce(sum(c.duracion_ms), 0) / 1000, count(DISTINCT c.id) FROM escuchas e
		JOIN canciones c ON c.id = e.cancion_id WHERE e.fecha >= ? AND e.fecha < ?`, desde, hasta).Scan(&r.Segundos, &r.Distintas); err != nil {
		return r, err
	}
	generos, err := b.bd.Query(`SELECT d.genero, c.artista, count(*) n FROM escuchas e JOIN canciones c ON c.id = e.cancion_id
		JOIN discos d ON d.id = c.disco_id WHERE e.fecha >= ? AND e.fecha < ? GROUP BY d.genero, c.artista ORDER BY n DESC, d.genero, c.artista`, desde, hasta)
	if err != nil {
		return r, err
	}
	defer generos.Close()
	for generos.Next() {
		var g GeneroTop
		if err := generos.Scan(&g.Genero, &g.Artista, &g.Veces); err != nil {
			return r, err
		}
		r.Generos = append(r.Generos, g)
	}
	if err := generos.Err(); err != nil {
		return r, err
	}
	fechas, err := b.bd.Query(`SELECT fecha FROM escuchas WHERE fecha >= ? AND fecha < ?`, desde, hasta)
	if err != nil {
		return r, err
	}
	defer fechas.Close()
	dias := map[string]bool{}
	for fechas.Next() {
		var f int64
		if err := fechas.Scan(&f); err != nil {
			return r, err
		}
		dias[time.Unix(f, 0).In(zona).Format(time.DateOnly)] = true
	}
	r.Dias = len(dias)
	return r, fechas.Err()
}
