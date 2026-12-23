package biblioteca

// Tiempo de ensayo (0.10.1): cuánto se practicó por día, herramienta y canción del Cancionero.
//
// Lo mide la interfaz (frontend/js/ensayo/tiempo.js), que manda pedazos de unos 30 segundos.
// Un pedazo puede ser negativo: si Martin se fue, se descuentan los minutos que ya se habían
// guardado. Aquí solo se suma, y se calculan las cifras del inicio de Música.

import (
	"fmt"
	"time"
)

// TramoEnsayo: segundos de ensayo de un día, con una herramienta y quizás una canción.
type TramoEnsayo struct {
	Dia         string `json:"dia"` // «2026-12-22», en la hora local
	Herramienta string `json:"herramienta"`
	Hoja        int64  `json:"hoja"` // canción del Cancionero (0 = ninguna)
	Segundos    int64  `json:"segundos"`
}

// CancionEnsayada: una de «Las más ensayadas».
type CancionEnsayada struct {
	Hoja      int64  `json:"hoja"`
	CancionID int64  `json:"cancionId"` // 0 = propia
	Titulo    string `json:"titulo"`
	Artista   string `json:"artista"`
	Portada   string `json:"portada"`
	Color     string `json:"color"`
	Segundos  int64  `json:"segundos"`
}

const (
	formatoDia      = "2006-01-02"
	minDiaRacha     = 10 * 60 // segundos de un día para que cuente en la racha
	minMasEnsayadas = 5 * 60  // segundos para aparecer: que no salga una abierta de paso
	maxMasEnsayadas = 5
	diasEnsayadas   = 30
)

// inicioSemana: hoy y los 6 días anteriores, completos. Vale para la escucha y el ensayo.
func inicioSemana(ahora time.Time) time.Time {
	a, m, d := ahora.Date()
	return time.Date(a, m, d-6, 0, 0, 0, 0, ahora.Location())
}

// AnotarEnsayo suma (o descuenta) los tramos.
func (b *Biblioteca) AnotarEnsayo(tramos []TramoEnsayo) error {
	tx, err := b.bd.Begin()
	if err != nil {
		return err
	}
	defer tx.Rollback()
	for _, t := range tramos {
		if _, err := time.Parse(formatoDia, t.Dia); err != nil || t.Herramienta == "" {
			return fmt.Errorf("tramo de ensayo inválido: %+v", t)
		}
		// Si la canción se borró mientras tanto, el tiempo queda sin canción.
		var hoja any
		if t.Hoja != 0 {
			var existe bool
			if err := tx.QueryRow(`SELECT EXISTS (SELECT 1 FROM hojas WHERE id = ?)`, t.Hoja).Scan(&existe); err != nil {
				return err
			}
			if existe {
				hoja = t.Hoja
			}
		}
		// Puede haber más de una fila sin canción (al borrar canciones): se toca una sola.
		res, err := tx.Exec(`UPDATE ensayo SET segundos = max(0, segundos + ?1) WHERE rowid =
			(SELECT rowid FROM ensayo WHERE dia = ?2 AND herramienta = ?3 AND hoja_id IS ?4 ORDER BY segundos DESC LIMIT 1)`,
			t.Segundos, t.Dia, t.Herramienta, hoja)
		if err != nil {
			return err
		}
		if n, _ := res.RowsAffected(); n == 0 && t.Segundos > 0 {
			if _, err := tx.Exec(`INSERT INTO ensayo (dia, herramienta, hoja_id, segundos) VALUES (?, ?, ?, ?)`,
				t.Dia, t.Herramienta, hoja, t.Segundos); err != nil {
				return err
			}
		}
	}
	return tx.Commit()
}

// ensayoDelInicio llena las cifras de ensayo del inicio de Música.
func (b *Biblioteca) ensayoDelInicio(r *Inicio, ahora time.Time) error {
	if err := b.bd.QueryRow(`SELECT coalesce(sum(segundos), 0) FROM ensayo WHERE dia >= ?`,
		inicioSemana(ahora).Format(formatoDia)).Scan(&r.EnsayoSemana); err != nil {
		return err
	}
	var err error
	if r.Racha, err = b.racha(ahora); err != nil {
		return err
	}
	a, m, d := ahora.Date()
	desde := time.Date(a, m, d-diasEnsayadas+1, 0, 0, 0, 0, ahora.Location()).Format(formatoDia)
	filas, err := b.bd.Query(`SELECT h.id, coalesce(h.cancion_id, 0), h.titulo, h.artista,
			coalesce(nullif(h.portada, ''), d.portada, ''), coalesce(d.color, ''), e.s
		FROM (SELECT hoja_id, sum(segundos) s FROM ensayo WHERE dia >= ? AND hoja_id IS NOT NULL
			GROUP BY hoja_id HAVING s >= ? ORDER BY s DESC, hoja_id LIMIT ?) e
		JOIN hojas h ON h.id = e.hoja_id LEFT JOIN canciones c ON c.id = h.cancion_id LEFT JOIN discos d ON d.id = c.disco_id
		ORDER BY e.s DESC, h.id`, desde, minMasEnsayadas, maxMasEnsayadas)
	if err != nil {
		return err
	}
	defer filas.Close()
	for filas.Next() {
		var c CancionEnsayada
		if err := filas.Scan(&c.Hoja, &c.CancionID, &c.Titulo, &c.Artista, &c.Portada, &c.Color, &c.Segundos); err != nil {
			return err
		}
		r.MasEnsayadas = append(r.MasEnsayadas, c)
	}
	return filas.Err()
}

// racha: días seguidos con ensayo suficiente. Si hoy todavía no alcanza, se cuenta hasta ayer.
// Lee del día más nuevo hacia atrás y se detiene en el primer hueco.
func (b *Biblioteca) racha(ahora time.Time) (int, error) {
	filas, err := b.bd.Query(`SELECT dia FROM ensayo WHERE dia <= ? GROUP BY dia HAVING sum(segundos) >= ? ORDER BY dia DESC`,
		ahora.Format(formatoDia), minDiaRacha)
	if err != nil {
		return 0, err
	}
	defer filas.Close()
	a, m, d := ahora.Date()
	atras := func(n int) string { return time.Date(a, m, d-n, 12, 0, 0, 0, ahora.Location()).Format(formatoDia) }
	n, salto := 0, 0
	for filas.Next() {
		var dia string
		if err := filas.Scan(&dia); err != nil {
			return 0, err
		}
		if n == 0 && dia == atras(1) {
			salto = 1 // hoy falta: la racha sigue viva hasta que termine el día
		}
		if dia != atras(n+salto) {
			break
		}
		n++
	}
	return n, filas.Err()
}

// PonerPortadaHoja guarda una imagen como portada de una canción del Cancionero (nil = quitarla)
// y devuelve su huella. Solo quedan las dos miniaturas, no la imagen original.
func (b *Biblioteca) PonerPortadaHoja(hoja int64, imagen []byte) (string, error) {
	huella := ""
	if len(imagen) > 0 {
		huella = b.procesarPortada(imagen)
		if _, ok := b.colorDe(huella); !ok {
			b.colores.Delete(huella)
			return "", fmt.Errorf("no se pudo leer esa imagen")
		}
	}
	res, err := b.bd.Exec(`UPDATE hojas SET portada = ? WHERE id = ?`, huella, hoja)
	if err != nil {
		return "", err
	}
	if n, _ := res.RowsAffected(); n == 0 {
		return "", ErrHojaNoExiste
	}
	return huella, nil
}
