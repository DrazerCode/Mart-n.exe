package biblioteca

// Listas inteligentes (v0.2 Etapa 2): se arman solas con reglas.
//
// Las reglas se guardan como JSON en listas.reglas y se traducen a SQL cada vez
// que se pide la lista, así siempre está al día (canciones nuevas, escuchas,
// estrellas). Ejemplo:
//
//	{"modo":"todas","reglas":[{"campo":"genero","op":"es","valor":"Rock"},
//	  {"campo":"anio","op":"entre","valor":"2000","hasta":"2009"}],
//	 "limite":50,"orden":"escuchas"}

import (
	"encoding/json"
	"errors"
	"fmt"
	"strconv"
	"strings"
	"time"
)

// Calificar pone de 0 (sin calificar) a 5 estrellas a una canción.
func (b *Biblioteca) Calificar(cancion int64, estrellas int) error {
	if estrellas < 0 || estrellas > 5 {
		return errors.New("la calificación va de 0 a 5 estrellas")
	}
	_, err := b.bd.Exec(`UPDATE canciones SET calificacion = ? WHERE id = ?`, estrellas, cancion)
	return err
}

// Regla: una condición. Hasta solo se usa con «entre».
type Regla struct {
	Campo string `json:"campo"`
	Op    string `json:"op"`
	Valor string `json:"valor"`
	Hasta string `json:"hasta,omitempty"`
}

// Reglas de una lista inteligente.
type Reglas struct {
	Modo   string  `json:"modo"` // "todas" o "cualquiera"
	Reglas []Regla `json:"reglas"`
	Limite int     `json:"limite"` // 0 = sin límite
	Orden  string  `json:"orden"`  // ver ordenesInteligentes
}

// Campos y operaciones posibles. La interfaz arma sus menús con esto mismo
// (Servicio.CamposInteligentes), así no hay que repetirlo en JavaScript.
type CampoRegla struct {
	Campo  string   `json:"campo"`
	Nombre string   `json:"nombre"`
	Tipo   string   `json:"tipo"` // texto | marca | numero | estrellas | dias
	Ops    []string `json:"ops"`
}

var CamposInteligentes = []CampoRegla{
	{"genero", "Género", "texto", []string{"es", "no es", "contiene"}},
	{"marca", "Marca", "marca", []string{"es", "no es"}},
	{"artista", "Artista", "texto", []string{"es", "no es", "contiene"}},
	{"disco", "Disco", "texto", []string{"es", "contiene"}},
	{"anio", "Año", "numero", []string{"es", "está entre", "desde", "hasta"}},
	{"calificacion", "Calificación", "estrellas", []string{"es al menos", "es", "sin calificar"}},
	{"escuchas", "Escuchas", "numero", []string{"al menos", "como máximo"}},
	{"agregada", "Agregada", "dias", []string{"en los últimos", "hace más de"}},
	{"escuchada", "Escuchada", "dias", []string{"en los últimos", "no en los últimos", "nunca"}},
}

// Formas de elegir cuáles quedan cuando hay límite (y el orden de la lista).
var ordenesInteligentes = map[string]string{
	"azar":      "random()",
	"escuchas":  "c.escuchas DESC, c.id",
	"menos":     "c.escuchas, c.id",
	"recientes": "c.agregada DESC, c.id DESC",
	"antiguas":  "c.agregada, c.id",
	"estrellas": "c.calificacion DESC, c.escuchas DESC, c.id",
	"artista":   "a.nombre_orden COLLATE NOCASE, d.anio, d.titulo, c.num_disco, c.pista",
	"titulo":    "c.titulo COLLATE NOCASE, c.id",
	"ultimaVez": "ultima DESC, c.id",
}

func (r *Reglas) validar() error {
	if r.Modo != "cualquiera" {
		r.Modo = "todas"
	}
	if _, ok := ordenesInteligentes[r.Orden]; !ok {
		r.Orden = "artista"
	}
	if r.Limite < 0 {
		r.Limite = 0
	}
	if len(r.Reglas) == 0 {
		return errors.New("la lista inteligente necesita al menos una regla")
	}
	for _, g := range r.Reglas {
		if _, _, err := condicion(g, 0); err != nil {
			return err
		}
	}
	return nil
}

// condicion traduce una regla a SQL con parámetros (nunca se pega texto en el SQL).
func condicion(g Regla, ahora int64) (string, []any, error) {
	numero := func(s string) (int64, error) {
		n, err := strconv.ParseInt(strings.TrimSpace(s), 10, 64)
		if err != nil {
			return 0, fmt.Errorf("«%s» no es un número", s)
		}
		return n, nil
	}
	dias := func() (int64, error) {
		n, err := numero(g.Valor)
		return ahora - n*86400, err
	}
	texto := func(columna string) (string, []any, error) {
		v := strings.TrimSpace(g.Valor)
		switch g.Op {
		case "es":
			return columna + " = ? COLLATE NOCASE", []any{v}, nil
		case "no es":
			return columna + " <> ? COLLATE NOCASE", []any{v}, nil
		case "contiene":
			patron := "%" + strings.NewReplacer(`\`, `\\`, "%", `\%`, "_", `\_`).Replace(v) + "%"
			return columna + ` LIKE ? ESCAPE '\'`, []any{patron}, nil
		}
		return "", nil, fmt.Errorf("operación desconocida: %s", g.Op)
	}
	switch g.Campo {
	case "genero":
		return texto("d.genero")
	case "marca": // la tiene o no la tiene; una canción puede tener varias
		v := strings.TrimSpace(g.Valor)
		if v == "" {
			return "", nil, errors.New("falta elegir la marca")
		}
		tiene := `EXISTS (SELECT 1 FROM lista_canciones lr JOIN listas r ON r.id = lr.lista_id
			WHERE lr.cancion_id = c.id AND r.tipo = 'marca' AND r.nombre = ? COLLATE NOCASE)`
		switch g.Op {
		case "es":
			return tiene, []any{v}, nil
		case "no es":
			return "NOT " + tiene, []any{v}, nil
		}
	case "artista":
		return texto("a.nombre")
	case "disco":
		return texto("d.titulo")
	case "anio":
		n, err := numero(g.Valor)
		if err != nil {
			return "", nil, err
		}
		switch g.Op {
		case "es":
			return "d.anio = ?", []any{n}, nil
		case "desde":
			return "d.anio >= ?", []any{n}, nil
		case "hasta":
			return "d.anio BETWEEN 1 AND ?", []any{n}, nil
		case "está entre":
			h, err := numero(g.Hasta)
			if err != nil {
				return "", nil, err
			}
			if h < n {
				n, h = h, n
			}
			return "d.anio BETWEEN ? AND ?", []any{n, h}, nil
		}
	case "calificacion":
		if g.Op == "sin calificar" {
			return "c.calificacion = 0", nil, nil
		}
		n, err := numero(g.Valor)
		if err != nil {
			return "", nil, err
		}
		switch g.Op {
		case "es al menos":
			return "c.calificacion >= ?", []any{n}, nil
		case "es":
			return "c.calificacion = ?", []any{n}, nil
		}
	case "escuchas":
		n, err := numero(g.Valor)
		if err != nil {
			return "", nil, err
		}
		switch g.Op {
		case "al menos":
			return "c.escuchas >= ?", []any{n}, nil
		case "como máximo":
			return "c.escuchas <= ?", []any{n}, nil
		}
	case "agregada":
		desde, err := dias()
		if err != nil {
			return "", nil, err
		}
		switch g.Op {
		case "en los últimos":
			return "c.agregada >= ?", []any{desde}, nil
		case "hace más de":
			return "c.agregada < ?", []any{desde}, nil
		}
	case "escuchada":
		if g.Op == "nunca" {
			return "ultima IS NULL", nil, nil
		}
		desde, err := dias()
		if err != nil {
			return "", nil, err
		}
		switch g.Op {
		case "en los últimos":
			return "ultima >= ?", []any{desde}, nil
		case "no en los últimos":
			return "(ultima IS NULL OR ultima < ?)", []any{desde}, nil
		}
	default:
		return "", nil, fmt.Errorf("campo desconocido: %s", g.Campo)
	}
	return "", nil, fmt.Errorf("operación desconocida para %s: %s", g.Campo, g.Op)
}

// consultaInteligente arma el SELECT completo de una lista inteligente.
func consultaInteligente(r Reglas, ahora int64) (string, []any, error) {
	var partes []string
	var args []any
	for _, g := range r.Reglas {
		sql, a, err := condicion(g, ahora)
		if err != nil {
			return "", nil, err
		}
		partes = append(partes, "("+sql+")")
		args = append(args, a...)
	}
	union := " AND "
	if r.Modo == "cualquiera" {
		union = " OR "
	}
	q := `SELECT ` + columnasCancion + `, d.id, d.titulo, d.portada, d.color, d.genero FROM (
		SELECT c.*, (SELECT max(fecha) FROM escuchas e WHERE e.cancion_id = c.id) AS ultima FROM canciones c
		WHERE c.oculta = 0
	) c JOIN discos d ON d.id = c.disco_id JOIN artistas a ON a.id = d.artista_id
	WHERE ` + strings.Join(partes, union) + ` ORDER BY ` + ordenesInteligentes[r.Orden]
	if r.Limite > 0 {
		q += fmt.Sprintf(" LIMIT %d", r.Limite)
	}
	return q, args, nil
}

// CrearListaInteligente guarda una lista con reglas y devuelve su id.
func (b *Biblioteca) CrearListaInteligente(nombre string, r Reglas) (int64, error) {
	nombre, err := limpiarNombre(nombre)
	if err != nil {
		return 0, err
	}
	if err := r.validar(); err != nil {
		return 0, err
	}
	js, _ := json.Marshal(r)
	ahora := time.Now().Unix()
	res, err := b.bd.Exec(`INSERT INTO listas (nombre, tipo, reglas, creada, modificada) VALUES (?, ?, ?, ?, ?)`,
		nombre, TipoInteligente, string(js), ahora, ahora)
	if err != nil {
		return 0, err
	}
	return res.LastInsertId()
}

// CambiarReglas reemplaza las reglas de una lista inteligente.
func (b *Biblioteca) CambiarReglas(id int64, r Reglas) error {
	tipo, err := b.tipoDeLista(id)
	if err != nil {
		return err
	}
	if tipo != TipoInteligente {
		return errors.New("solo las listas inteligentes tienen reglas")
	}
	if err := r.validar(); err != nil {
		return err
	}
	js, _ := json.Marshal(r)
	_, err = b.bd.Exec(`UPDATE listas SET reglas = ?, modificada = ? WHERE id = ?`, string(js), time.Now().Unix(), id)
	return err
}

// ReglasDeLista devuelve las reglas guardadas.
func (b *Biblioteca) ReglasDeLista(id int64) (Reglas, error) {
	var js string
	if err := b.bd.QueryRow(`SELECT reglas FROM listas WHERE id = ? AND tipo = ?`, id, TipoInteligente).Scan(&js); err != nil {
		return Reglas{}, ErrListaNoExiste
	}
	var r Reglas
	err := json.Unmarshal([]byte(js), &r)
	return r, err
}

// ProbarReglas: las canciones que daría una lista con esas reglas (para la vista previa
// mientras se editan, sin guardar nada).
func (b *Biblioteca) ProbarReglas(r Reglas) ([]Cancion, error) {
	if err := r.validar(); err != nil {
		return nil, err
	}
	return b.cancionesInteligentes(r)
}

func (b *Biblioteca) cancionesInteligentes(r Reglas) ([]Cancion, error) {
	q, args, err := consultaInteligente(r, time.Now().Unix())
	if err != nil {
		return nil, err
	}
	filas, err := b.bd.Query(q, args...)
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
