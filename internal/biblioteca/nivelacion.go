package biblioteca

// Nivelación de volumen (ReplayGain).
//
// Cada canción guarda cuánto hay que subirla o bajarla (en dB) para que todas
// suenen parejo:
//
//   - Si el archivo ya trae etiquetas ReplayGain (REPLAYGAIN_TRACK_GAIN / _ALBUM_GAIN,
//     las escriben foobar2000, MusicBrainz Picard, mp3gain…), se usan tal cual al leer la carpeta.
//   - Si no, AnalizarVolumen la mide (sonoridad.go) en segundo plano, una vez por archivo.
//   - La ganancia del disco (para escuchar un disco entero sin que cambie el volumen
//     entre temas) se calcula con la sonoridad de todas sus canciones, salvo que el
//     archivo traiga la suya.
//
// Columnas (migración 4): ganancia_pista, ganancia_disco, pico, sonoridad,
// disco_de_etiqueta, analisis (0 pendiente, 1 listo, −1 no se pudo).

import (
	"context"
	"math"
	"os"
	"runtime"
	"strconv"
	"strings"
	"sync"

	"github.com/dhowden/tag"
)

// replayGain son las etiquetas leídas de un archivo (nil = no venía).
type replayGain struct {
	pista, disco, pico *float64
}

// leerReplayGain busca las etiquetas en ID3 (cuadros TXXX), Vorbis/FLAC y MP4.
func leerReplayGain(m tag.Metadata) replayGain {
	var rg replayGain
	poner := func(clave, valor string) {
		switch strings.ToLower(strings.TrimSpace(clave)) {
		case "replaygain_track_gain":
			rg.pista = numeroDB(valor)
		case "replaygain_album_gain":
			rg.disco = numeroDB(valor)
		case "replaygain_track_peak":
			rg.pico = numeroDB(valor)
		}
	}
	for clave, v := range m.Raw() {
		switch x := v.(type) {
		case *tag.Comm: // ID3: TXXX con su descripción
			poner(x.Description, x.Text)
		case string: // Vorbis / FLAC / MP4
			if i := strings.LastIndex(clave, ":"); i >= 0 {
				clave = clave[i+1:] // MP4: "----:com.apple.iTunes:replaygain_track_gain"
			}
			poner(clave, x)
		}
	}
	return rg
}

// numeroDB: "-6.54 dB" → −6,54. nil si no es un número razonable.
func numeroDB(s string) *float64 {
	limpio := func(x string) string { return strings.Trim(x, " \t\r\n\x00") } // ID3 puede traer un \0 al final
	s = limpio(strings.TrimSuffix(limpio(strings.ToLower(s)), "db"))
	s = strings.ReplaceAll(s, ",", ".")
	v, err := strconv.ParseFloat(s, 64)
	if err != nil || math.IsNaN(v) || math.Abs(v) > 60 {
		return nil
	}
	return &v
}

// EstadoVolumen cuenta cuántas canciones ya tienen su nivelación.
type EstadoVolumen struct {
	Listas     int `json:"listas"`
	Pendientes int `json:"pendientes"`
	Fallidas   int `json:"fallidas"` // formatos que no se pueden medir (m4a, ogg) o archivos dañados
}

func (b *Biblioteca) EstadoVolumen() (EstadoVolumen, error) {
	var e EstadoVolumen
	err := b.bd.QueryRow(`SELECT
		count(*) FILTER (WHERE analisis = 1), count(*) FILTER (WHERE analisis = 0), count(*) FILTER (WHERE analisis = -1)
		FROM canciones`).Scan(&e.Listas, &e.Pendientes, &e.Fallidas)
	return e, err
}

// AnalizarVolumen mide todas las canciones pendientes (en paralelo, con un cuarto
// de los núcleos para no trabar el equipo ni la app). avisar se llama cada tanto con el
// avance. Termina cuando no quedan pendientes o se cancela ctx.
func (b *Biblioteca) AnalizarVolumen(ctx context.Context, avisar func(EstadoVolumen)) error {
	b.analizador.Lock() // un solo análisis a la vez
	defer b.analizador.Unlock()

	type trabajo struct {
		id    int64
		disco int64
	}
	var pendientes []trabajo
	filas, err := b.bd.Query(`SELECT id, disco_id FROM canciones
		WHERE analisis = 0 ORDER BY disco_id, num_disco, pista`)
	if err != nil {
		return err
	}
	for filas.Next() {
		var t trabajo
		if err := filas.Scan(&t.id, &t.disco); err != nil {
			filas.Close()
			return err
		}
		pendientes = append(pendientes, t)
	}
	filas.Close()
	tocados := map[int64]bool{} // discos cuya ganancia hay que recalcular
	// Discos con canciones que traían ReplayGain de pista pero no de disco.
	if filas, err := b.bd.Query(`SELECT DISTINCT disco_id FROM canciones WHERE analisis = 1 AND ganancia_disco IS NULL`); err == nil {
		for filas.Next() {
			var d int64
			if filas.Scan(&d) == nil {
				tocados[d] = true
			}
		}
		filas.Close()
	}

	hilos := max(1, runtime.NumCPU()/4) // un cuarto: medir es pesado y la app debe seguir fluida
	trabajos := make(chan trabajo)
	var wg sync.WaitGroup
	var mu sync.Mutex
	hechas := 0
	for range hilos {
		wg.Add(1)
		go func() {
			defer wg.Done()
			for t := range trabajos {
				ruta, err := b.RutaCancion(t.id)
				if err != nil {
					continue // unidad desconectada: queda pendiente para otra vez
				}
				m, err := medirArchivo(ruta)
				if err != nil && !esDesconexion(ruta) {
					b.bd.Exec(`UPDATE canciones SET analisis = -1 WHERE id = ? AND analisis = 0`, t.id)
				} else if err == nil {
					g := ReferenciaLUFS - m.lufs
					b.bd.Exec(`UPDATE canciones SET ganancia_pista = ?, pico = ?, sonoridad = ?, analisis = 1
						WHERE id = ? AND analisis = 0`, redondear(g), m.pico, m.lufs, t.id)
				}
				mu.Lock()
				hechas++
				tocados[t.disco] = true
				avisarAhora := hechas%10 == 0
				var recalcular []int64
				if hechas%50 == 0 { // cada tanto, la ganancia de los discos ya medidos
					for d := range tocados {
						recalcular = append(recalcular, d)
					}
					clear(tocados)
				}
				mu.Unlock()
				for _, d := range recalcular {
					b.calcularGananciaDisco(d)
				}
				if avisarAhora && avisar != nil {
					if e, err := b.EstadoVolumen(); err == nil {
						avisar(e)
					}
				}
			}
		}()
	}
	for _, t := range pendientes {
		select {
		case trabajos <- t:
		case <-ctx.Done():
		}
		if ctx.Err() != nil {
			break
		}
	}
	close(trabajos)
	wg.Wait()
	for d := range tocados {
		b.calcularGananciaDisco(d)
	}
	if avisar != nil {
		if e, err := b.EstadoVolumen(); err == nil {
			avisar(e)
		}
	}
	return ctx.Err()
}

// calcularGananciaDisco: la sonoridad del disco es el promedio de energía de sus
// canciones (pesado por duración), como si fuera un solo archivo largo. Solo para
// canciones cuyo archivo no traía ganancia de disco.
func (b *Biblioteca) calcularGananciaDisco(disco int64) error {
	filas, err := b.bd.Query(`SELECT sonoridad, duracion_ms FROM canciones
		WHERE disco_id = ? AND analisis = 1 AND sonoridad IS NOT NULL`, disco)
	if err != nil {
		return err
	}
	var energia, peso float64
	for filas.Next() {
		var lufs float64
		var ms int64
		if err := filas.Scan(&lufs, &ms); err != nil {
			filas.Close()
			return err
		}
		w := math.Max(float64(ms), 1000)
		energia += w * math.Pow(10, lufs/10)
		peso += w
	}
	filas.Close()
	if peso == 0 {
		return nil
	}
	g := ReferenciaLUFS - 10*math.Log10(energia/peso)
	_, err = b.bd.Exec(`UPDATE canciones SET ganancia_disco = ? WHERE disco_id = ? AND disco_de_etiqueta = 0`, redondear(g), disco)
	return err
}

func redondear(db float64) float64 { return math.Round(db*100) / 100 }

// esDesconexion: el archivo no está porque la unidad (USB, disco externo) no está conectada.
func esDesconexion(ruta string) bool {
	_, err := os.Stat(ruta)
	return err != nil
}
