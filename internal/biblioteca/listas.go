package biblioteca

// Listas de reproducción (v0.2).
//
// Hay cinco tipos:
//   manual       las arma Martin a mano (agregar, quitar, reordenar)
//   pendientes   una sola, fija: «Pendientes por escuchar». Una canción sale
//                sola de ahí cuando se escucha entera (lo pide la interfaz).
//   favoritas    una sola, fija: las canciones con el corazón (favoritas.go)
//   marca        palabras propias como «Anime» (marcas.go)
//   inteligente  se arman solas con reglas (Etapa 2)
//
// Las canciones de una lista se guardan en lista_canciones con su posición.
// Si un archivo se borra de la carpeta, sale también de las listas (ON DELETE
// CASCADE); si solo se movió o renombró, el escaneo lo «rescata» (escaner.go).

import (
	"errors"
	"strings"
	"time"
)

const (
	TipoManual      = "manual"
	TipoPendientes  = "pendientes"
	TipoFavoritas   = "favoritas"
	TipoMarca       = "marca"
	TipoInteligente = "inteligente"
)

var (
	ErrListaNoExiste = errors.New("esa lista ya no existe")
	ErrListaFija     = errors.New("esa lista es fija: no se puede renombrar ni borrar")
	ErrNombreVacio   = errors.New("la lista necesita un nombre")
)

// Lista tal como la muestra el panel de listas.
type Lista struct {
	ID         int64    `json:"id"`
	Nombre     string   `json:"nombre"`
	Tipo       string   `json:"tipo"`
	Canciones  int      `json:"canciones"`
	DuracionMs int64    `json:"duracionMs"`
	Portadas   []string `json:"portadas"` // hasta 4 portadas distintas (para el mosaico)
	Creada     int64    `json:"creada"`
	Modificada int64    `json:"modificada"`
}

// Listas devuelve todas: primero Favoritas y Pendientes, luego el resto por fecha de creación.
// Las inteligentes no guardan canciones: se cuentan aplicando sus reglas.
func (b *Biblioteca) Listas() ([]Lista, error) {
	filas, err := b.bd.Query(`SELECT l.id, l.nombre, l.tipo, l.creada, l.modificada,
		count(c.id), coalesce(sum(c.duracion_ms), 0)
		FROM listas l
		LEFT JOIN lista_canciones lc ON lc.lista_id = l.id
		LEFT JOIN canciones c ON c.id = lc.cancion_id
		GROUP BY l.id
		ORDER BY l.tipo <> 'favoritas', l.tipo <> 'pendientes', l.creada, l.id`)
	if err != nil {
		return nil, err
	}
	var listas []Lista
	for filas.Next() {
		var l Lista
		if err := filas.Scan(&l.ID, &l.Nombre, &l.Tipo, &l.Creada, &l.Modificada, &l.Canciones, &l.DuracionMs); err != nil {
			filas.Close()
			return nil, err
		}
		l.Portadas = []string{}
		listas = append(listas, l)
	}
	filas.Close()
	if err := filas.Err(); err != nil {
		return nil, err
	}
	for i := range listas {
		l := &listas[i]
		if l.Tipo == TipoInteligente {
			// Se arma en el momento: contar y tomar portadas de lo que da hoy.
			canciones, err := b.CancionesDeLista(l.ID)
			if err != nil {
				return nil, err
			}
			l.Canciones = len(canciones)
			vistas := map[string]bool{}
			for _, c := range canciones {
				l.DuracionMs += c.DuracionMs
				if c.Portada != "" && !vistas[c.Portada] && len(l.Portadas) < 4 {
					vistas[c.Portada] = true
					l.Portadas = append(l.Portadas, c.Portada)
				}
			}
			continue
		}
		l.Portadas, err = b.portadasDeLista(l.ID)
		if err != nil {
			return nil, err
		}
	}
	return listas, nil
}

// portadasDeLista: las primeras 4 portadas distintas, en el orden de la lista.
func (b *Biblioteca) portadasDeLista(lista int64) ([]string, error) {
	filas, err := b.bd.Query(`SELECT d.portada FROM lista_canciones lc
		JOIN canciones c ON c.id = lc.cancion_id JOIN discos d ON d.id = c.disco_id
		WHERE lc.lista_id = ? AND d.portada <> ''
		GROUP BY d.portada ORDER BY min(lc.posicion) LIMIT 4`, lista)
	if err != nil {
		return nil, err
	}
	defer filas.Close()
	portadas := []string{}
	for filas.Next() {
		var p string
		if err := filas.Scan(&p); err != nil {
			return nil, err
		}
		portadas = append(portadas, p)
	}
	return portadas, filas.Err()
}

func limpiarNombre(nombre string) (string, error) {
	nombre = strings.Join(strings.Fields(nombre), " ")
	if nombre == "" {
		return "", ErrNombreVacio
	}
	if len([]rune(nombre)) > 80 {
		nombre = string([]rune(nombre)[:80])
	}
	return nombre, nil
}

// CrearLista crea una lista manual vacía y devuelve su id.
func (b *Biblioteca) CrearLista(nombre string) (int64, error) {
	nombre, err := limpiarNombre(nombre)
	if err != nil {
		return 0, err
	}
	ahora := time.Now().Unix()
	res, err := b.bd.Exec(`INSERT INTO listas (nombre, tipo, creada, modificada) VALUES (?, ?, ?, ?)`,
		nombre, TipoManual, ahora, ahora)
	if err != nil {
		return 0, err
	}
	return res.LastInsertId()
}

func (b *Biblioteca) tipoDeLista(id int64) (string, error) {
	var tipo string
	err := b.bd.QueryRow(`SELECT tipo FROM listas WHERE id = ?`, id).Scan(&tipo)
	if err != nil {
		return "", ErrListaNoExiste
	}
	return tipo, nil
}

func (b *Biblioteca) RenombrarLista(id int64, nombre string) error {
	nombre, err := limpiarNombre(nombre)
	if err != nil {
		return err
	}
	tipo, err := b.tipoDeLista(id)
	if err != nil {
		return err
	}
	if tipo == TipoPendientes || tipo == TipoFavoritas {
		return ErrListaFija
	}
	if tipo == TipoMarca {
		return b.renombrarMarca(id, nombre)
	}
	_, err = b.bd.Exec(`UPDATE listas SET nombre = ?, modificada = ? WHERE id = ?`, nombre, time.Now().Unix(), id)
	return err
}

// BorrarLista borra la lista (las canciones siguen en la Colección).
func (b *Biblioteca) BorrarLista(id int64) error {
	tipo, err := b.tipoDeLista(id)
	if err != nil {
		return err
	}
	if tipo == TipoPendientes || tipo == TipoFavoritas {
		return ErrListaFija
	}
	_, err = b.bd.Exec(`DELETE FROM listas WHERE id = ?`, id)
	return err
}

// CancionesDeLista: las canciones en el orden de la lista, con los datos de su disco.
func (b *Biblioteca) CancionesDeLista(id int64) ([]Cancion, error) {
	if tipo, err := b.tipoDeLista(id); err != nil {
		return nil, err
	} else if tipo == TipoInteligente {
		r, err := b.ReglasDeLista(id)
		if err != nil {
			return nil, err
		}
		return b.cancionesInteligentes(r)
	}
	filas, err := b.bd.Query(`SELECT `+columnasCancion+`, d.id, d.titulo, d.portada, d.color, d.genero
		FROM lista_canciones lc
		JOIN canciones c ON c.id = lc.cancion_id JOIN discos d ON d.id = c.disco_id
		WHERE lc.lista_id = ? ORDER BY lc.posicion`, id)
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

// AgregarALista agrega canciones al final, saltándose las que ya están.
// Devuelve cuántas se agregaron de verdad.
func (b *Biblioteca) AgregarALista(id int64, canciones []int64) (int, error) {
	tipo, err := b.tipoDeLista(id)
	if err != nil {
		return 0, err
	}
	if tipo == TipoInteligente {
		return 0, errors.New("a una lista inteligente no se le agregan canciones a mano")
	}
	if tipo == TipoFavoritas {
		return b.agregarFavoritas(id, canciones)
	}
	tx, err := b.bd.Begin()
	if err != nil {
		return 0, err
	}
	defer tx.Rollback()
	var ultima int64
	if err := tx.QueryRow(`SELECT coalesce(max(posicion), 0) FROM lista_canciones WHERE lista_id = ?`, id).Scan(&ultima); err != nil {
		return 0, err
	}
	ahora := time.Now().Unix()
	agregadas := 0
	for _, c := range canciones {
		res, err := tx.Exec(`INSERT INTO lista_canciones (lista_id, cancion_id, posicion, agregada)
			SELECT ?, ?, ?, ? WHERE EXISTS (SELECT 1 FROM canciones WHERE id = ?)
			ON CONFLICT (lista_id, cancion_id) DO NOTHING`, id, c, ultima+1, ahora, c)
		if err != nil {
			return 0, err
		}
		if n, _ := res.RowsAffected(); n > 0 {
			ultima++
			agregadas++
		}
	}
	if agregadas > 0 {
		if _, err := tx.Exec(`UPDATE listas SET modificada = ? WHERE id = ?`, ahora, id); err != nil {
			return 0, err
		}
	}
	return agregadas, tx.Commit()
}

// QuitarDeLista saca canciones de la lista (no las borra de la Colección).
func (b *Biblioteca) QuitarDeLista(id int64, canciones []int64) error {
	tx, err := b.bd.Begin()
	if err != nil {
		return err
	}
	defer tx.Rollback()
	for _, c := range canciones {
		if _, err := tx.Exec(`DELETE FROM lista_canciones WHERE lista_id = ? AND cancion_id = ?`, id, c); err != nil {
			return err
		}
	}
	if _, err := tx.Exec(`UPDATE listas SET modificada = ? WHERE id = ?`, time.Now().Unix(), id); err != nil {
		return err
	}
	return tx.Commit()
}

// OrdenarLista guarda un orden nuevo: `canciones` son los ids en el orden deseado.
// Las que no vengan en la lista quedan al final, en su orden de antes.
func (b *Biblioteca) OrdenarLista(id int64, canciones []int64) error {
	tx, err := b.bd.Begin()
	if err != nil {
		return err
	}
	defer tx.Rollback()
	// Primero todas se corren muy atrás (así las que no vienen quedan al final,
	// en su orden de antes) y luego las del orden nuevo toman 1, 2, 3…
	if _, err := tx.Exec(`UPDATE lista_canciones SET posicion = posicion + 1000000 WHERE lista_id = ?`, id); err != nil {
		return err
	}
	for i, c := range canciones {
		if _, err := tx.Exec(`UPDATE lista_canciones SET posicion = ? WHERE lista_id = ? AND cancion_id = ?`, i+1, id, c); err != nil {
			return err
		}
	}
	if _, err := tx.Exec(`UPDATE listas SET modificada = ? WHERE id = ?`, time.Now().Unix(), id); err != nil {
		return err
	}
	return tx.Commit()
}

// ListasDeCancion: ids de las listas manuales (y Pendientes) que ya tienen la canción.
// Sirve para marcar con ✓ en el menú «Agregar a lista».
func (b *Biblioteca) ListasDeCancion(cancion int64) ([]int64, error) {
	filas, err := b.bd.Query(`SELECT lista_id FROM lista_canciones WHERE cancion_id = ?`, cancion)
	if err != nil {
		return nil, err
	}
	defer filas.Close()
	ids := []int64{}
	for filas.Next() {
		var id int64
		if err := filas.Scan(&id); err != nil {
			return nil, err
		}
		ids = append(ids, id)
	}
	return ids, filas.Err()
}

// QuitarDePendientes: la canción se escuchó entera, sale de «Pendientes por escuchar».
// Devuelve true si estaba ahí.
func (b *Biblioteca) QuitarDePendientes(cancion int64) (bool, error) {
	res, err := b.bd.Exec(`DELETE FROM lista_canciones WHERE cancion_id = ?
		AND lista_id IN (SELECT id FROM listas WHERE tipo = 'pendientes')`, cancion)
	if err != nil {
		return false, err
	}
	n, _ := res.RowsAffected()
	return n > 0, nil
}
