package biblioteca

// Acordes detectados desde el audio (v0.10, 0.9.4). El cálculo es del paquete acordes; aquí se
// decodifica el archivo y se guarda el resultado, una vez por canción. Es un borrador para el
// Cancionero y para mostrar el acorde al reproducir: no toca las hojas.

import (
	"database/sql"
	"encoding/json"
	"errors"

	"github.com/DrazerCode/Mart-n.exe/internal/acordes"
)

// versionDetector: súbela si el detector mejora, y las canciones se vuelven a escuchar solas.
const versionDetector = 2 // 2: modelo BTC (0.10.2)

// AcordesDetectados de una canción. Estado: 0 sin escuchar todavía, 1 listo, −1 no se pudo.
type AcordesDetectados struct {
	Estado int             `json:"estado"`
	Tono   string          `json:"tono"`
	Tramos []acordes.Tramo `json:"tramos"`
}

// AcordesAutomaticosActivos: si la app detecta acordes sola (de fábrica, sí).
func (b *Biblioteca) AcordesAutomaticosActivos() bool { return b.ajuste("acordes.automatico") != "no" }

func (b *Biblioteca) PonerAcordesAutomaticos(activo bool) error {
	v := "si"
	if !activo {
		v = "no"
	}
	return b.ponerAjuste("acordes.automatico", v)
}

func (b *Biblioteca) AcordesDetectados(cancion int64) (AcordesDetectados, error) {
	r := AcordesDetectados{Tramos: []acordes.Tramo{}}
	var tramos string
	err := b.bd.QueryRow(`SELECT estado, tono, tramos FROM acordes_detectados WHERE cancion_id = ? AND version = ?`,
		cancion, versionDetector).Scan(&r.Estado, &r.Tono, &tramos)
	if err == sql.ErrNoRows {
		return r, nil
	} else if err != nil {
		return r, err
	}
	return r, json.Unmarshal([]byte(tramos), &r.Tramos)
}

// CancionesSinAcordes: las que faltan por escuchar, primero las que más suenan.
func (b *Biblioteca) CancionesSinAcordes() ([]int64, error) {
	filas, err := b.bd.Query(`SELECT id FROM canciones c WHERE oculta = 0
		AND NOT EXISTS (SELECT 1 FROM acordes_detectados a WHERE a.cancion_id = c.id AND a.version = ?)
		ORDER BY escuchas DESC, id`, versionDetector)
	if err != nil {
		return nil, err
	}
	defer filas.Close()
	var ids []int64
	for filas.Next() {
		var id int64
		if err := filas.Scan(&id); err != nil {
			return nil, err
		}
		ids = append(ids, id)
	}
	return ids, filas.Err()
}

// DetectarAcordes escucha una canción y guarda sus acordes. Tarda unos segundos. Si la unidad
// no está conectada no guarda nada, así queda pendiente. `seguir` permite cortar a medio camino.
func (b *Biblioteca) DetectarAcordes(cancion int64, seguir func() bool) error {
	ruta, err := b.RutaCancion(cancion)
	if err != nil {
		return err
	}
	e, err := escucharArchivo(ruta, seguir)
	estado, r := 1, acordes.Resultado{}
	switch {
	case errors.Is(err, errCortado) || (err != nil && esDesconexion(ruta)):
		return err
	case err != nil: // formato sin análisis (m4a, ogg) o archivo dañado
		estado, r = -1, acordes.Resultado{Tramos: []acordes.Tramo{}}
	default:
		r = e.Detectar()
	}
	tramos, err := json.Marshal(r.Tramos)
	if err != nil {
		return err
	}
	_, err = b.bd.Exec(`INSERT INTO acordes_detectados (cancion_id, version, estado, tono, tramos) VALUES (?, ?, ?, ?, ?)
		ON CONFLICT (cancion_id) DO UPDATE SET version = excluded.version, estado = excluded.estado,
			tono = excluded.tono, tramos = excluded.tramos`, cancion, versionDetector, estado, r.Tono, string(tramos))
	return err
}

var errCortado = errors.New("detección cortada")

// EscucharCancion pasa una canción por el modelo de acordes. Tarda unos segundos.
func (b *Biblioteca) EscucharCancion(cancion int64, seguir func() bool) (*acordes.Escuchada, error) {
	ruta, err := b.RutaCancion(cancion)
	if err != nil {
		return nil, err
	}
	return escucharArchivo(ruta, seguir)
}

func escucharArchivo(ruta string, seguir func() bool) (*acordes.Escuchada, error) {
	var a *acordes.Analizador
	n, cortado := 0, false
	err := recorrerAudio(ruta, func(frecuencia, canales int) func([]float64) bool {
		a = acordes.Nuevo(frecuencia)
		return func(cuadro []float64) bool {
			v := cuadro[0]
			if canales > 1 {
				v = (v + cuadro[1]) / 2
			}
			a.Agregar(v)
			n++
			cortado = n%65536 == 0 && !seguir()
			return !cortado
		}
	})
	if cortado {
		return nil, errCortado
	}
	if err != nil && n < 441000 { // con unos 10 s leídos, vale lo que hay
		return nil, err
	}
	return a.Escuchar(), nil
}
