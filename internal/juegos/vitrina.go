package juegos

import (
	"path/filepath"
	"slices"
	"strings"
)

// La vitrina: qué se ha jugado y terminado en cada consola, sumando los archivos del Catálogo y
// los juegos físicos. Cuántos hacen falta para ganar una consola lo decide la interfaz
// (frontend/js/videojuegos/vitrina.js).

// Repisa es lo que se sabe de una consola.
type Repisa struct {
	Consola    string      `json:"consola"`
	Terminados []Terminado `json:"terminados"` // del más reciente al más antiguo
	Jugados    int         `json:"jugados"`
	Total      int         `json:"total"`
	Segundos   int64       `json:"segundos"`
	Primera    int64       `json:"primera"` // fechas Unix; 0 = nunca
	Ultima     int64       `json:"ultima"`
}

// Terminado es un juego que ya se acabó.
type Terminado struct {
	Titulo   string `json:"titulo"`
	Fecha    string `json:"fecha"` // «2026», «2026-12» o «2026-12-31»
	Fisico   bool   `json:"fisico"`
	Segundos int64  `json:"segundos"`
	Portada  string `json:"portada"`
}

// PonerTerminado anota cuándo se terminó un juego del Catálogo. Con «» vuelve a estar sin terminar.
func (c *Catalogo) PonerTerminado(id int64, fecha string) error {
	if !fechaValida(fecha) {
		return ErrFecha
	}
	_, err := c.bd.Exec(`UPDATE juegos SET terminado = ? WHERE id = ?`, fecha, id)
	return err
}

// Vitrina cuenta también lo que ya no está en las carpetas: lo jugado no se pierde. El mismo
// juego en dos ediciones, o en archivo y en físico, es uno solo.
func (c *Catalogo) Vitrina() ([]Repisa, error) {
	type juego struct {
		Terminado
		jugado, esta bool
	}
	type consola struct {
		Repisa
		juegos map[string]*juego
		orden  []string
	}
	consolas, orden := map[string]*consola{}, []string{}
	sumar := func(id string, j juego, primera, ultima int64) {
		k := consolas[id]
		if k == nil {
			k = &consola{Repisa: Repisa{Consola: id, Terminados: []Terminado{}}, juegos: map[string]*juego{}}
			consolas[id] = k
			orden = append(orden, id)
		}
		k.Segundos += j.Segundos
		if primera > 0 && (k.Primera == 0 || primera < k.Primera) {
			k.Primera = primera
		}
		k.Ultima = max(k.Ultima, ultima)
		t := claveTitulo(Nombre{Orden: reAlInicio.ReplaceAllString(j.Titulo, "")})
		if t == "" {
			t = j.Titulo
		}
		ya := k.juegos[t]
		if ya == nil {
			k.juegos[t] = &j
			k.orden = append(k.orden, t)
			return
		}
		ya.Segundos += j.Segundos
		ya.jugado, ya.esta = ya.jugado || j.jugado, ya.esta || j.esta
		if ya.Portada == "" {
			ya.Portada = j.Portada
		}
		if j.Fecha != "" && (ya.Fecha == "" || j.Fecha < ya.Fecha) { // vale la primera vez que se terminó
			ya.Fecha, ya.Fisico = j.Fecha, j.Fisico
		}
	}

	filas, err := c.bd.Query(`SELECT j.consola, j.archivo, j.oficial, j.portada, j.terminado, j.ausente = 0 AND c.quitada = 0,
		coalesce(sum(s.segundos), 0), coalesce(min(s.inicio), 0), coalesce(max(s.inicio), 0)
		FROM juegos j JOIN carpetas c ON c.id = j.carpeta_id LEFT JOIN sesiones s ON s.juego_id = j.id
		GROUP BY j.id ORDER BY j.id`)
	if err != nil {
		return nil, err
	}
	defer filas.Close()
	for filas.Next() {
		var j juego
		var id, archivo, oficial string
		var primera, ultima int64
		if err := filas.Scan(&id, &archivo, &oficial, &j.Portada, &j.Fecha, &j.esta, &j.Segundos, &primera, &ultima); err != nil {
			return nil, err
		}
		j.jugado = ultima > 0 || j.Fecha != ""
		if !j.esta && !j.jugado {
			continue
		}
		n, _ := nombreDe(filepath.Base(filepath.FromSlash(archivo)), oficial)
		j.Titulo = n.Titulo
		sumar(id, j, primera, ultima)
	}
	if err := filas.Err(); err != nil {
		return nil, err
	}

	fisicos, err := c.Fisicos()
	if err != nil {
		return nil, err
	}
	for _, f := range fisicos {
		j := juego{Terminado: Terminado{f.Titulo, f.Terminado, true, int64(f.Horas) * 3600, f.Portada}, jugado: f.Estado != "sin", esta: true}
		var primera, ultima int64
		if n := len(f.Notas); n > 0 { // la bitácora dice cuándo se jugó
			primera, ultima = f.Notas[n-1].Fecha, f.Notas[0].Fecha
		}
		sumar(f.Consola, j, primera, ultima)
	}

	lista := []Repisa{}
	for _, id := range orden {
		k := consolas[id]
		for _, t := range k.orden {
			j := k.juegos[t]
			if j.esta {
				k.Total++
			}
			if j.jugado {
				k.Jugados++
			}
			if j.Fecha != "" {
				k.Terminados = append(k.Terminados, j.Terminado)
			}
		}
		slices.SortStableFunc(k.Terminados, func(a, b Terminado) int { return strings.Compare(b.Fecha, a.Fecha) })
		lista = append(lista, k.Repisa)
	}
	return lista, nil
}
