package biblioteca

import (
	"sort"
	"strings"
)

// MasEscuchado: lo que más sonó en un período (mes, semestre o año), para el inicio de Música.
type MasEscuchado struct {
	Canciones []CancionTop `json:"canciones"`
	Artistas  []ArtistaTop `json:"artistas"`
	Discos    []DiscoTop   `json:"discos"`
	Escuchas  int          `json:"escuchas"` // en el período
	Primera   int64        `json:"primera"`  // la primera escucha de todas (Unix; 0 = ninguna): hasta dónde se puede retroceder
}

// ArtistaTop: el artista de la canción, que puede no ser el del disco. La portada es la de su disco que más sonó.
type ArtistaTop struct {
	Nombre  string `json:"nombre"`
	Portada string `json:"portada"`
	Color   string `json:"color"`
	Veces   int    `json:"veces"`
	ultima  int64
}

type DiscoTop struct {
	ID      int64  `json:"id"`
	Titulo  string `json:"titulo"`
	Artista string `json:"artista"`
	Portada string `json:"portada"`
	Color   string `json:"color"`
	Genero  string `json:"genero"`
	Veces   int    `json:"veces"`
	ultima  int64
}

const maxMasEscuchado = 5

// No son artistas ni discos: no compiten.
var sinNombre = map[string]bool{"": true, "sin disco": true, "artista desconocido": true, "varios artistas": true, "various artists": true}

// LoMasEscuchado cuenta las escuchas desde una fecha y antes de otra (Unix). En los empates gana lo más reciente.
func (b *Biblioteca) LoMasEscuchado(desde, hasta int64) (MasEscuchado, error) {
	r := MasEscuchado{Artistas: []ArtistaTop{}, Discos: []DiscoTop{}}
	var err error
	if r.Canciones, err = b.cancionesTop(desde, hasta, maxMasEscuchado); err != nil {
		return r, err
	}
	if err := b.bd.QueryRow(`SELECT coalesce(min(fecha), 0) FROM escuchas`).Scan(&r.Primera); err != nil {
		return r, err
	}
	// Una fila por artista y disco, de la que más sonó a la que menos: de aquí salen los dos.
	filas, err := b.bd.Query(`SELECT c.artista, d.id, d.titulo, a.nombre, d.portada, d.color, d.genero, count(*) n, max(e.fecha) f
		FROM escuchas e JOIN canciones c ON c.id = e.cancion_id JOIN discos d ON d.id = c.disco_id JOIN artistas a ON a.id = d.artista_id
		WHERE e.fecha >= ? AND e.fecha < ? GROUP BY c.artista, d.id ORDER BY n DESC, f DESC`, desde, hasta)
	if err != nil {
		return r, err
	}
	defer filas.Close()
	artistas, discos := map[string]*ArtistaTop{}, map[int64]*DiscoTop{}
	for filas.Next() {
		var artista string
		var d DiscoTop
		if err := filas.Scan(&artista, &d.ID, &d.Titulo, &d.Artista, &d.Portada, &d.Color, &d.Genero, &d.Veces, &d.ultima); err != nil {
			return r, err
		}
		r.Escuchas += d.Veces
		if clave := strings.ToLower(strings.TrimSpace(artista)); !sinNombre[clave] {
			a := artistas[clave]
			if a == nil {
				a = &ArtistaTop{Nombre: artista, Color: d.Color}
				artistas[clave] = a
			}
			if a.Portada == "" {
				a.Portada = d.Portada
			}
			a.Veces += d.Veces
			a.ultima = max(a.ultima, d.ultima)
		}
		if sinNombre[strings.ToLower(d.Titulo)] {
			continue
		}
		if ya := discos[d.ID]; ya != nil {
			ya.Veces += d.Veces
			ya.ultima = max(ya.ultima, d.ultima)
		} else {
			discos[d.ID] = &d
		}
	}
	if err := filas.Err(); err != nil {
		return r, err
	}
	for _, a := range artistas {
		r.Artistas = append(r.Artistas, *a)
	}
	for _, d := range discos {
		r.Discos = append(r.Discos, *d)
	}
	// El nombre al final deja el orden siempre igual, aunque todo lo demás empate.
	sort.Slice(r.Artistas, func(i, j int) bool {
		x, y := r.Artistas[i], r.Artistas[j]
		return antes(x.Veces, y.Veces, x.ultima, y.ultima, x.Nombre < y.Nombre)
	})
	sort.Slice(r.Discos, func(i, j int) bool {
		x, y := r.Discos[i], r.Discos[j]
		return antes(x.Veces, y.Veces, x.ultima, y.ultima, x.ID < y.ID)
	})
	r.Artistas = r.Artistas[:min(len(r.Artistas), maxMasEscuchado)]
	r.Discos = r.Discos[:min(len(r.Discos), maxMasEscuchado)]
	return r, nil
}

func antes(veces, otras int, ultima, otra int64, empate bool) bool {
	if veces != otras {
		return veces > otras
	}
	if ultima != otra {
		return ultima > otra
	}
	return empate
}
