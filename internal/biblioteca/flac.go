package biblioteca

// Modo FLAC: si una canción está en MP3 y también en FLAC, en la Colección se ve
// una sola vez (la fila del MP3, que guarda escuchas, estrellas y listas) y el
// FLAC queda oculto como su «gemelo». La interfaz decide cuál archivo suena.
//
// Son gemelas dos canciones del mismo artista, con el mismo título (sin importar
// mayúsculas ni espacios) y cuya duración difiere en 2 segundos o menos. Se
// recalcula al final de cada lectura de carpetas.

import (
	"database/sql"
	"path/filepath"
	"strings"
)

const toleranciaGemelasMs = 2000

func claveGemela(artista, titulo string) string {
	norm := func(s string) string { return strings.Join(strings.Fields(strings.ToLower(s)), " ") }
	return norm(artista) + "\x00" + norm(titulo)
}

// emparejarFLAC marca los gemelos MP3/FLAC (dentro de la transacción de la lectura).
func emparejarFLAC(tx *sql.Tx) error {
	type fila struct {
		id, dur int64
		flac    bool
	}
	filas, err := tx.Query(`SELECT c.id, c.ruta, c.duracion_ms, coalesce(nullif(c.artista, ''), a.nombre), c.titulo
		FROM canciones c JOIN discos d ON d.id = c.disco_id JOIN artistas a ON a.id = d.artista_id
		ORDER BY c.id`)
	if err != nil {
		return err
	}
	grupos := map[string][]fila{}
	for filas.Next() {
		var f fila
		var ruta, artista, titulo string
		if err := filas.Scan(&f.id, &ruta, &f.dur, &artista, &titulo); err != nil {
			filas.Close()
			return err
		}
		f.flac = strings.EqualFold(filepath.Ext(ruta), ".flac")
		k := claveGemela(artista, titulo)
		grupos[k] = append(grupos[k], f)
	}
	filas.Close()

	if _, err := tx.Exec(`UPDATE canciones SET flac_id = NULL, oculta = 0 WHERE flac_id IS NOT NULL OR oculta <> 0`); err != nil {
		return err
	}
	for _, g := range grupos {
		if len(g) < 2 {
			continue
		}
		usado := map[int64]bool{}
		for _, otra := range g {
			if otra.flac {
				continue
			}
			for _, f := range g {
				dif := f.dur - otra.dur
				if !f.flac || usado[f.id] || f.dur == 0 || otra.dur == 0 || dif > toleranciaGemelasMs || dif < -toleranciaGemelasMs {
					continue
				}
				usado[f.id] = true
				if err := unirGemelas(tx, otra.id, f.id); err != nil {
					return err
				}
				break
			}
		}
	}
	return nil
}

// unirGemelas oculta el FLAC y le pasa al MP3 lo que el FLAC tuviera (escuchas,
// estrellas, listas), por si antes se veían las dos.
func unirGemelas(tx *sql.Tx, mp3, flac int64) error {
	pasos := []string{
		`UPDATE canciones SET flac_id = ?2 WHERE id = ?1`,
		`UPDATE canciones SET oculta = 1 WHERE id = ?2`,
		`UPDATE canciones SET escuchas = escuchas + (SELECT escuchas FROM canciones WHERE id = ?2),
			calificacion = max(calificacion, (SELECT calificacion FROM canciones WHERE id = ?2)) WHERE id = ?1`,
		`UPDATE canciones SET escuchas = 0, calificacion = 0 WHERE id = ?2`,
		`UPDATE escuchas SET cancion_id = ?1 WHERE cancion_id = ?2`,
		`UPDATE OR IGNORE lista_canciones SET cancion_id = ?1 WHERE cancion_id = ?2`,
		`DELETE FROM lista_canciones WHERE cancion_id = ?2`,
		`UPDATE OR IGNORE hojas SET cancion_id = ?1 WHERE cancion_id = ?2`,
	}
	for _, p := range pasos {
		if _, err := tx.Exec(p, mp3, flac); err != nil {
			return err
		}
	}
	return nil
}
