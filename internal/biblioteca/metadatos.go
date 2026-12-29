package biblioteca

// Editar metadatos (v0.6): leer las etiquetas de las canciones de un disco,
// escribirlas en los archivos y dejar la base al día sin esperar al vigilante.
//
// La escritura misma está en internal/metadatos (sin base de datos), para que la
// herramienta independiente «Metadatos MP3» pueda usar el mismo código.

import (
	"database/sql"
	"errors"
	"os"
	"path/filepath"
	"strings"
	"time"

	"github.com/DrazerCode/Mart-n.exe/internal/metadatos"
)

// CancionEditable es una canción tal como la muestra el editor de metadatos.
type CancionEditable struct {
	ID           int64               `json:"id"`
	Archivo      string              `json:"archivo"` // nombre del archivo (sin carpeta)
	Formato      string              `json:"formato"` // "mp3", "flac"…
	Editable     bool                `json:"editable"`
	Error        string              `json:"error,omitempty"` // por qué no se pudo leer
	Calificacion int                 `json:"calificacion"`
	ConFLAC      bool                `json:"conFlac"` // tiene gemelo FLAC (se edita junto)
	TieneLetra   bool                `json:"tieneLetra"`
	Etiquetas    metadatos.Etiquetas `json:"etiquetas"`
	Estado       string              `json:"estado"` // completa | incompleta | sinPortada
	Faltan       []string            `json:"faltan"`
	DelNombre    *DelNombre          `json:"delNombre,omitempty"` // el nombre del archivo dice otro artista
}

// FichaDisco: el disco y sus canciones, leídas de los archivos en este momento.
type FichaDisco struct {
	ID        int64             `json:"id"`
	Titulo    string            `json:"titulo"`
	Artista   string            `json:"artista"`
	Portada   string            `json:"portada"` // huella de la miniatura actual
	Color     string            `json:"color"`
	Canciones []CancionEditable `json:"canciones"`
}

// faltantes: qué datos le faltan a una canción para estar «completa».
func faltantes(e metadatos.Etiquetas) (estado string, faltan []string) {
	faltan = []string{}
	if e.Titulo == "" {
		faltan = append(faltan, "título")
	}
	if e.Artista == "" && e.ArtistaDisco == "" {
		faltan = append(faltan, "artista")
	}
	if e.Disco == "" {
		faltan = append(faltan, "disco")
	}
	if e.Anio == 0 {
		faltan = append(faltan, "año")
	}
	if e.Genero == "" {
		faltan = append(faltan, "género")
	}
	if e.Pista == 0 {
		faltan = append(faltan, "nº de pista")
	}
	if !e.Portada {
		faltan = append(faltan, "portada")
		return "sinPortada", faltan
	}
	if len(faltan) > 0 {
		return "incompleta", faltan
	}
	return "completa", faltan
}

// ErrDiscoNoExiste: se eliminó su última canción o al guardar pasó a llamarse como otro.
var ErrDiscoNoExiste = errors.New("ya no está en la Colección")

// FichaDisco lee las etiquetas de todas las canciones (visibles) de un disco.
func (b *Biblioteca) FichaDisco(disco int64) (FichaDisco, error) {
	var f FichaDisco
	err := b.bd.QueryRow(`SELECT d.id, d.titulo, a.nombre, d.portada, d.color FROM discos d
		JOIN artistas a ON a.id = d.artista_id WHERE d.id = ?`, disco).Scan(&f.ID, &f.Titulo, &f.Artista, &f.Portada, &f.Color)
	if err == sql.ErrNoRows {
		return f, ErrDiscoNoExiste
	}
	if err != nil {
		return f, err
	}
	filas, err := b.bd.Query(`SELECT id, ruta, calificacion, flac_id IS NOT NULL, tiene_letra FROM canciones
		WHERE disco_id = ? AND oculta = 0 ORDER BY num_disco, pista, titulo`, disco)
	if err != nil {
		return f, err
	}
	var lista []CancionEditable
	for filas.Next() {
		var c CancionEditable
		var rel string
		if err := filas.Scan(&c.ID, &rel, &c.Calificacion, &c.ConFLAC, &c.TieneLetra); err != nil {
			filas.Close()
			return f, err
		}
		c.Archivo = filepath.Base(filepath.FromSlash(rel))
		c.Formato = strings.TrimPrefix(strings.ToLower(filepath.Ext(rel)), ".")
		lista = append(lista, c)
	}
	filas.Close()
	escritos, err := b.artistasEscritos()
	if err != nil {
		return f, err
	}
	for i := range lista {
		c := &lista[i]
		ruta, err := b.RutaCancion(c.ID)
		switch {
		case errors.Is(err, ErrSinConexion):
			c.Error = "La unidad de esta canción no está conectada"
		case err != nil:
			c.Error = err.Error()
		case !metadatos.SePuedeEditar(ruta):
			c.Error = "Por ahora solo se editan MP3 y FLAC"
		default:
			if c.Etiquetas, err = metadatos.Leer(ruta); err != nil {
				c.Error = "No se pudieron leer sus etiquetas: " + err.Error()
			} else {
				c.Editable = true
				c.DelNombre = delNombre(c.Archivo, c.Etiquetas.Titulo, c.Etiquetas.Artista, escritos)
			}
		}
		c.Estado, c.Faltan = faltantes(c.Etiquetas)
	}
	f.Canciones = lista
	if f.Canciones == nil {
		f.Canciones = []CancionEditable{}
	}
	return f, nil
}

// CambioEtiquetas: las etiquetas completas (ya editadas) de una canción.
type CambioEtiquetas struct {
	ID        int64               `json:"id"`
	Etiquetas metadatos.Etiquetas `json:"etiquetas"`
}

// ResultadoGuardar resume una escritura de metadatos.
type ResultadoGuardar struct {
	Guardadas int      `json:"guardadas"`
	Errores   []string `json:"errores"`
	Disco     int64    `json:"disco"` // id del disco después de guardar (cambia si se unió a otro)
}

// claveDisco calcula con qué artista y título agrupará el escáner esta canción
// (las mismas reglas que leerFicha).
func claveDisco(e metadatos.Etiquetas) (artista, titulo string) {
	titulo = strings.TrimSpace(e.Disco)
	if titulo == "" {
		titulo = sinDisco
	}
	artista = strings.TrimSpace(e.ArtistaDisco)
	if artista == "" {
		artista = strings.TrimSpace(e.Artista)
	}
	if artista == "" {
		artista = "Artista desconocido"
	}
	return artista, titulo
}

// GuardarMetadatos escribe las etiquetas en los archivos (y en el gemelo FLAC, si
// hay) y actualiza la base. portada != nil reemplaza la portada de esas canciones
// (ya preparada con metadatos.PrepararPortada).
func (b *Biblioteca) GuardarMetadatos(disco int64, cambios []CambioEtiquetas, portada []byte) (ResultadoGuardar, error) {
	return b.guardarMetadatos(disco, cambios, portada, false)
}

// quitarPortada: además se borra la portada incrustada (al deshacer un arreglo que la puso).
func (b *Biblioteca) guardarMetadatos(disco int64, cambios []CambioEtiquetas, portada []byte, quitarPortada bool) (ResultadoGuardar, error) {
	res := ResultadoGuardar{Errores: []string{}, Disco: disco}
	if len(cambios) == 0 {
		return res, nil
	}
	// Mientras se escribe, el vigilante no lee (vería archivos a medio escribir).
	b.escritor.Lock()
	defer b.escritor.Unlock()

	type escrita struct {
		id, flac int64
		ruta     string
		e        metadatos.Etiquetas
	}
	var hechas []escrita
	for _, c := range cambios {
		ruta, err := b.RutaCancion(c.ID)
		if err != nil {
			res.Errores = append(res.Errores, err.Error())
			continue
		}
		if err := escribirEtiquetas(ruta, c.Etiquetas, portada, quitarPortada); err != nil {
			res.Errores = append(res.Errores, err.Error())
			continue
		}
		h := escrita{id: c.ID, ruta: ruta, e: c.Etiquetas}
		// El gemelo FLAC recibe lo mismo, para que sigan emparejados.
		var flac sql.NullInt64
		b.bd.QueryRow(`SELECT flac_id FROM canciones WHERE id = ?`, c.ID).Scan(&flac)
		if flac.Valid {
			if rf, err := b.RutaCancion(flac.Int64); err == nil {
				if err := escribirEtiquetas(rf, c.Etiquetas, portada, quitarPortada); err != nil {
					res.Errores = append(res.Errores, err.Error())
				} else {
					h.flac = flac.Int64
				}
			}
		}
		hechas = append(hechas, h)
		res.Guardadas++
	}
	if len(hechas) == 0 {
		return res, nil
	}

	tx, err := b.bd.Begin()
	if err != nil {
		return res, err
	}
	defer tx.Rollback()
	g := guardador{b: b, tx: tx, artistas: map[string]int64{}, discos: map[string]int64{}}

	// ¿Se editó el disco entero con un mismo artista y título nuevos? Entonces se
	// renombra el disco en su lugar: conserva su fecha de agregado, su ecualización…
	var visibles int
	tx.QueryRow(`SELECT count(*) FROM canciones WHERE disco_id = ? AND oculta = 0`, disco).Scan(&visibles)
	discoEntero := len(hechas) == visibles
	if discoEntero {
		artista, titulo := claveDisco(hechas[0].e)
		igual := true
		for _, h := range hechas[1:] {
			a, t := claveDisco(h.e)
			igual = igual && strings.EqualFold(a, artista) && strings.EqualFold(t, titulo)
		}
		if igual {
			if err := renombrarDisco(tx, &g, disco, artista, titulo); err != nil {
				return res, err
			}
		}
	}

	ahora := time.Now().Unix()
	releer := func(id int64, ruta string) error {
		var carpeta int64
		var rel string
		var antes struct {
			gp, gd, pico, son sql.NullFloat64
			etiq, analisis    int
		}
		if err := tx.QueryRow(`SELECT carpeta_id, ruta, ganancia_pista, ganancia_disco, pico, sonoridad, disco_de_etiqueta, analisis
			FROM canciones WHERE id = ?`, id).Scan(&carpeta, &rel, &antes.gp, &antes.gd, &antes.pico, &antes.son, &antes.etiq, &antes.analisis); err != nil {
			return err
		}
		info, err := os.Stat(ruta)
		if err != nil {
			return err
		}
		p := &pendiente{carpeta: carpeta, rel: rel, abs: ruta, tamano: info.Size(), modificada: info.ModTime().Unix(), existente: id}
		p.ficha = leerFicha(ruta)
		if p.ficha.imagen != nil {
			p.ficha.portada = b.procesarPortada(p.ficha.imagen)
			p.ficha.imagen = nil
		}
		if err := g.guardar(p, ahora); err != nil {
			return err
		}
		// El audio no cambió: la medición de volumen sigue valiendo.
		if p.ficha.rg.pista == nil && antes.analisis != 0 {
			_, err = tx.Exec(`UPDATE canciones SET ganancia_pista = ?, ganancia_disco = ?, pico = ?, sonoridad = ?,
				disco_de_etiqueta = ?, analisis = ? WHERE id = ?`, antes.gp, antes.gd, antes.pico, antes.son, antes.etiq, antes.analisis, id)
		}
		return err
	}
	for _, h := range hechas {
		if err := releer(h.id, h.ruta); err != nil {
			return res, err
		}
		if h.flac != 0 {
			if rf, err := b.RutaCancion(h.flac); err == nil {
				if err := releer(h.flac, rf); err != nil {
					return res, err
				}
			}
		}
	}

	// El disco donde quedaron las canciones.
	if err := tx.QueryRow(`SELECT disco_id FROM canciones WHERE id = ?`, hechas[0].id).Scan(&res.Disco); err != nil {
		return res, err
	}
	// Año y género del disco: el escáner solo los completa si faltan; aquí mandan los editados.
	if discoEntero {
		e := hechas[0].e
		if _, err := tx.Exec(`UPDATE discos SET anio = ?, genero = ? WHERE id = ?`, e.Anio, strings.TrimSpace(e.Genero), res.Disco); err != nil {
			return res, err
		}
	}
	// Portada nueva: el disco toma la miniatura y el color nuevos.
	if len(portada) > 0 {
		huella := b.procesarPortada(portada)
		if color, ok := b.colorDe(huella); ok {
			if _, err := tx.Exec(`UPDATE discos SET portada = ?, color = ? WHERE id IN
				(SELECT disco_id FROM canciones WHERE id IN (`+marcadores(len(hechas))+`))`,
				append([]any{huella, color}, idsComo(hechas, func(h escrita) int64 { return h.id })...)...); err != nil {
				return res, err
			}
		}
	}
	// Con título o artista corregidos, la letra que no se encontró se vuelve a buscar.
	if _, err := tx.Exec(`UPDATE canciones SET letra_buscada = 0 WHERE letra_buscada = -1 AND id IN (`+marcadores(len(hechas))+`)`,
		idsComo(hechas, func(h escrita) int64 { return h.id })...); err != nil {
		return res, err
	}
	if quitarPortada && len(portada) == 0 {
		if _, err := tx.Exec(`UPDATE discos SET portada = '', color = '' WHERE id = ?`, res.Disco); err != nil {
			return res, err
		}
	}
	if err := emparejarFLAC(tx); err != nil {
		return res, err
	}
	if err := limpiarHuerfanos(tx); err != nil {
		return res, err
	}
	return res, tx.Commit()
}

func escribirEtiquetas(ruta string, e metadatos.Etiquetas, portada []byte, quitar bool) error {
	if quitar && len(portada) == 0 {
		return metadatos.EscribirSinPortada(ruta, e)
	}
	return metadatos.Escribir(ruta, e, portada)
}

// renombrarDisco cambia artista y título de un disco sin crear uno nuevo. Si ya
// existe otro disco con ese artista y título, no hace nada: las canciones se le unirán.
func renombrarDisco(tx *sql.Tx, g *guardador, disco int64, artista, titulo string) error {
	var otro int64
	err := tx.QueryRow(`SELECT d.id FROM discos d JOIN artistas a ON a.id = d.artista_id
		WHERE a.nombre = ? AND d.titulo = ? AND d.id <> ?`, artista, titulo, disco).Scan(&otro)
	if err == nil {
		return nil
	} else if err != sql.ErrNoRows {
		return err
	}
	idArtista, err := g.artista(artista)
	if err != nil {
		return err
	}
	// Si solo cambiaron mayúsculas del artista («los prisioneros» → «Los Prisioneros»).
	if _, err := tx.Exec(`UPDATE artistas SET nombre = ?, nombre_orden = ? WHERE id = ? AND nombre <> ?`,
		artista, nombreOrden(artista), idArtista, artista); err != nil {
		return err
	}
	_, err = tx.Exec(`UPDATE discos SET artista_id = ?, titulo = ? WHERE id = ?`, idArtista, titulo, disco)
	return err
}

func marcadores(n int) string { return strings.TrimSuffix(strings.Repeat("?,", n), ",") }

func idsComo[T any](lista []T, id func(T) int64) []any {
	r := make([]any, len(lista))
	for i, v := range lista {
		r[i] = id(v)
	}
	return r
}

// ---------- Autocompletar (v0.6, etapa 2) ----------

// ClaveAcoustID: la clave de aplicación de AcoustID guardada en Ajustes ("" = ninguna).
func (b *Biblioteca) ClaveAcoustID() string { return b.ajuste("metadatos.acoustid") }

func (b *Biblioteca) PonerClaveAcoustID(clave string) error {
	return b.ponerAjuste("metadatos.acoustid", strings.TrimSpace(clave))
}

// ArchivoYDuracion: dónde está una canción y cuánto dura (para reconocerla).
func (b *Biblioteca) ArchivoYDuracion(id int64) (string, int64, error) {
	var ms int64
	if err := b.bd.QueryRow(`SELECT duracion_ms FROM canciones WHERE id = ?`, id).Scan(&ms); err != nil {
		return "", 0, err
	}
	ruta, err := b.RutaCancion(id)
	return ruta, ms, err
}
