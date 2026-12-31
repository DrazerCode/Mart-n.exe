package juegos

import (
	"io/fs"
	"os"
	"path"
	"path/filepath"
	"slices"
	"time"
)

// AgregarCarpeta guarda una carpeta (no la lee: para eso está Leer). Si se había quitado
// antes, vuelve con todo lo jugado.
func (c *Catalogo) AgregarCarpeta(ruta string) error {
	r, err := c.bd.Exec(`INSERT INTO carpetas (ruta) VALUES (?)
		ON CONFLICT (ruta) DO UPDATE SET quitada = 0 WHERE quitada = 1`, filepath.Clean(ruta))
	if err != nil {
		return err
	}
	if n, _ := r.RowsAffected(); n == 0 {
		return ErrCarpetaRepetida
	}
	return nil
}

// QuitarCarpeta la saca del catálogo. Los archivos no se tocan y lo jugado se conserva.
func (c *Catalogo) QuitarCarpeta(id int64) error {
	_, err := c.bd.Exec(`UPDATE carpetas SET quitada = 1 WHERE id = ?`, id)
	return err
}

func (c *Catalogo) Carpetas() ([]Carpeta, error) {
	filas, err := c.bd.Query(`SELECT c.id, c.ruta, (SELECT count(*) FROM juegos WHERE carpeta_id = c.id AND ausente = 0)
		FROM carpetas c WHERE c.quitada = 0 ORDER BY c.id`)
	if err != nil {
		return nil, err
	}
	defer filas.Close()
	lista := []Carpeta{}
	for filas.Next() {
		var x Carpeta
		if err := filas.Scan(&x.ID, &x.Ruta, &x.Juegos); err != nil {
			return nil, err
		}
		info, err := os.Stat(x.Ruta)
		x.Conectada = err == nil && info.IsDir()
		lista = append(lista, x)
	}
	return lista, filas.Err()
}

// Leer pone el catálogo al día con lo que hay en las carpetas y devuelve cuántos juegos
// cambiaron. Mira nombres y tamaños, y abre (solo para leer) los .iso, .rvz, .cue y .md nuevos,
// que pueden ser de varias consolas. Nunca mueve, renombra ni escribe un archivo.
// Una carpeta que no está conectada se deja como estaba.
func (c *Catalogo) Leer() (int, error) {
	c.lector.Lock()
	defer c.lector.Unlock()
	carpetas, err := c.Carpetas()
	if err != nil {
		return 0, err
	}
	cambios := 0
	for _, x := range carpetas {
		if !x.Conectada {
			continue
		}
		n, err := c.leerCarpeta(x, carpetas)
		cambios += n
		if err != nil {
			return cambios, err
		}
	}
	return cambios, nil
}

type guardado struct {
	id      int64
	tamano  int64
	ausente bool
}

func (c *Catalogo) leerCarpeta(x Carpeta, todas []Carpeta) (int, error) {
	// Primero lo que hay en el disco. Si algo no se pudo leer, no se da nada por perdido.
	enDisco := map[string]int64{}
	err := filepath.WalkDir(x.Ruta, func(ruta string, d fs.DirEntry, err error) error {
		if err != nil {
			return err
		}
		if d.IsDir() {
			// Una carpeta elegida dentro de otra se lee una sola vez, por su cuenta.
			if slices.ContainsFunc(todas, func(o Carpeta) bool { return o.ID != x.ID && o.Ruta == ruta }) {
				return filepath.SkipDir
			}
			return nil
		}
		if !puedeSerJuego(ruta) {
			return nil
		}
		info, err := d.Info()
		if err != nil {
			return err
		}
		rel, err := filepath.Rel(x.Ruta, ruta)
		if err != nil {
			return err
		}
		enDisco[filepath.ToSlash(rel)] = info.Size()
		return nil
	})
	if err != nil {
		return 0, err
	}

	tx, err := c.bd.Begin()
	if err != nil {
		return 0, err
	}
	defer tx.Rollback()
	antes := map[string]guardado{}
	filas, err := tx.Query(`SELECT id, archivo, tamano, ausente FROM juegos WHERE carpeta_id = ?`, x.ID)
	if err != nil {
		return 0, err
	}
	for filas.Next() {
		var g guardado
		var archivo string
		if err := filas.Scan(&g.id, &archivo, &g.tamano, &g.ausente); err != nil {
			filas.Close()
			return 0, err
		}
		antes[archivo] = g
	}
	filas.Close()
	if err := filas.Err(); err != nil {
		return 0, err
	}

	cambios := 0
	for archivo, g := range antes { // los que ya no están
		if _, sigue := enDisco[archivo]; !sigue && !g.ausente {
			if _, err := tx.Exec(`UPDATE juegos SET ausente = 1 WHERE id = ?`, g.id); err != nil {
				return 0, err
			}
			cambios++
		}
	}
	for archivo, tamano := range enDisco {
		g, estaba := antes[archivo]
		if estaba {
			if g.ausente || g.tamano != tamano {
				if _, err := tx.Exec(`UPDATE juegos SET ausente = 0, revisado = CASE WHEN tamano = ? THEN revisado ELSE a_mano END, tamano = ?,
					ra_huella = CASE WHEN tamano = ? THEN ra_huella ELSE '' END, ra_revisado = CASE WHEN tamano = ? THEN ra_revisado ELSE 0 END
					WHERE id = ?`, tamano, tamano, tamano, tamano, g.id); err != nil {
					return 0, err
				}
				cambios++
			}
			continue
		}
		consola, ok := consolaDe(filepath.Join(x.Ruta, filepath.FromSlash(archivo)))
		if !ok {
			continue // un .iso o un .md que no es de una consola conocida
		}
		// ¿Es uno que se cambió de carpeta? Mismo nombre y tamaño: conserva lo jugado.
		var viejo int64
		candidatos, err := tx.Query(`SELECT j.id, j.archivo FROM juegos j JOIN carpetas c ON c.id = j.carpeta_id
			WHERE (j.ausente = 1 OR c.quitada = 1) AND j.tamano = ?`, tamano)
		if err != nil {
			return 0, err
		}
		for candidatos.Next() {
			var id int64
			var a string
			if err := candidatos.Scan(&id, &a); err != nil {
				candidatos.Close()
				return 0, err
			}
			if path.Base(a) == path.Base(archivo) {
				viejo = id
			}
		}
		candidatos.Close()
		if viejo != 0 {
			_, err = tx.Exec(`UPDATE juegos SET carpeta_id = ?, archivo = ?, ausente = 0 WHERE id = ?`, x.ID, archivo, viejo)
		} else {
			_, err = tx.Exec(`INSERT INTO juegos (carpeta_id, consola, archivo, tamano, agregado) VALUES (?, ?, ?, ?, ?)`,
				x.ID, consola.ID, archivo, tamano, time.Now().Unix())
		}
		if err != nil {
			return 0, err
		}
		cambios++
	}
	return cambios, tx.Commit()
}
