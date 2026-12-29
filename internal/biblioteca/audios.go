package biblioteca

// La cola y el historial de «Agregar» (0.10.7). Qué hacer con cada uno lo decide internal/musica/
// agregar.go; aquí solo se guarda, para que lo pendiente siga ahí al volver a abrir la app.

import (
	"errors"
	"regexp"
	"strings"
	"time"
	"unicode"
)

// Estados de un audio.
const (
	AudioNuevo   = "nuevo"   // falta mirar de qué se trata
	AudioRevisar = "revisar" // Martin tiene que completar o confirmar los datos
	AudioEspera  = "espera"  // listo para sacarle el audio
	AudioListo   = "listo"   // ya está en la Colección
	AudioError   = "error"
)

// ErrSinAudio: ya no está en la cola ni en el historial.
var ErrSinAudio = errors.New("ese audio ya no está en la lista")

// Audio: un enlace de YouTube o un video del PC, y la canción que será.
type Audio struct {
	ID         int64  `json:"id"`
	Video      string `json:"video"` // identificador de YouTube, o "" si es un archivo
	Ruta       string `json:"ruta"`
	Titulo     string `json:"titulo"`
	Artista    string `json:"artista"`
	Disco      string `json:"disco"`
	Anio       int    `json:"anio"`
	DuracionMs int64  `json:"duracionMs"`
	Portada    string `json:"portada"` // huella
	Estado     string `json:"estado"`
	Problema   string `json:"problema"`
	DiscoID    int64  `json:"discoId"` // disco de la Colección elegido (0 = se escribió a mano). Ya agregado, donde está la canción
	Cancion    int64  `json:"cancion"` // 0 = no está, o ya se borró
	Tamano     int64  `json:"tamano"`  // bytes del archivo en la Colección (0 si no está)
	Fecha      int64  `json:"fecha"`
	MarcaID    int64  `json:"marcaId"` // la que se le pondrá al agregarla (0 = ninguna)
	Marca      string `json:"marca"`
	Provisorio bool   `json:"provisorio"` // título y artista vienen de la lista de YouTube: aún no se mira el video
}

// Si la canción ya está en la Colección, se muestran sus datos de ahora (pudieron corregirse después).
const columnasAudio = `a.id, a.video, a.ruta, COALESCE(c.titulo, a.titulo), COALESCE(c.artista, a.artista), COALESCE(d.titulo, a.disco), a.anio,
	COALESCE(NULLIF(c.duracion_ms, 0), a.duracion_ms), COALESCE(NULLIF(d.portada, ''), a.portada), a.estado, a.problema, COALESCE(c.disco_id, a.disco_id, 0), COALESCE(c.id, 0), COALESCE(c.tamano, 0), a.fecha,
	COALESCE(m.id, 0), COALESCE(m.nombre, ''), a.provisorio`

func (b *Biblioteca) audios(resto string, args ...any) ([]Audio, error) {
	filas, err := b.bd.Query(`SELECT `+columnasAudio+` FROM audios a LEFT JOIN canciones c ON c.id = a.cancion_id LEFT JOIN discos d ON d.id = c.disco_id LEFT JOIN listas m ON m.id = a.marca_id `+resto, args...)
	if err != nil {
		return nil, err
	}
	defer filas.Close()
	lista := []Audio{}
	for filas.Next() {
		var a Audio
		if err := filas.Scan(&a.ID, &a.Video, &a.Ruta, &a.Titulo, &a.Artista, &a.Disco, &a.Anio, &a.DuracionMs, &a.Portada, &a.Estado, &a.Problema, &a.DiscoID, &a.Cancion, &a.Tamano, &a.Fecha, &a.MarcaID, &a.Marca, &a.Provisorio); err != nil {
			return nil, err
		}
		lista = append(lista, a)
	}
	return lista, filas.Err()
}

// ColaAudios: lo pendiente, en orden de llegada.
func (b *Biblioteca) ColaAudios() ([]Audio, error) {
	return b.audios(`WHERE a.estado NOT IN ('listo', 'error') ORDER BY a.id`)
}

// HistorialAudios: lo último terminado, bien o mal.
func (b *Biblioteca) HistorialAudios() ([]Audio, error) {
	return b.audios(`WHERE a.estado IN ('listo', 'error') ORDER BY a.fecha DESC, a.id DESC LIMIT 100`)
}

func (b *Biblioteca) Audio(id int64) (Audio, error) {
	l, err := b.audios(`WHERE a.id = ?`, id)
	if err == nil && len(l) == 0 {
		err = ErrSinAudio
	}
	if err != nil {
		return Audio{}, err
	}
	return l[0], nil
}

// AgregarAudio lo pone al final de la cola. false si ya estaba en ella.
func (b *Biblioteca) AgregarAudio(a Audio) (bool, error) {
	r, err := b.bd.Exec(`INSERT INTO audios (video, ruta, titulo, artista, disco, anio, portada, estado, fecha, marca_id, provisorio) SELECT ?1, ?2, ?3, ?4, ?5, ?6, ?7, 'nuevo', ?8, NULLIF(?9, 0), ?10
		WHERE NOT EXISTS (SELECT 1 FROM audios WHERE video = ?1 AND ruta = ?2 AND estado NOT IN ('listo', 'error'))`,
		a.Video, a.Ruta, a.Titulo, a.Artista, a.Disco, a.Anio, a.Portada, time.Now().Unix(), a.MarcaID, a.Provisorio)
	if err != nil {
		return false, err
	}
	n, err := r.RowsAffected()
	return n > 0, err
}

// VideosConocidos: los videos que están en la cola (true) o que ya son una canción (false).
func (b *Biblioteca) VideosConocidos() (map[string]bool, error) {
	filas, err := b.bd.Query(`SELECT video, max(estado NOT IN ('listo', 'error')) FROM audios
		WHERE video <> '' AND (estado NOT IN ('listo', 'error') OR cancion_id IS NOT NULL) GROUP BY video`)
	if err != nil {
		return nil, err
	}
	defer filas.Close()
	r := map[string]bool{}
	for filas.Next() {
		var video string
		var enCola bool
		if err := filas.Scan(&video, &enCola); err != nil {
			return nil, err
		}
		r[video] = enCola
	}
	return r, filas.Err()
}

// PonerDatosAudio guarda los datos de la canción (título, artista, disco…), no su estado.
func (b *Biblioteca) PonerDatosAudio(a Audio) error {
	_, err := b.bd.Exec(`UPDATE audios SET titulo = ?, artista = ?, disco = ?, anio = ?, duracion_ms = ?, portada = ?, disco_id = NULLIF(?, 0), provisorio = 0 WHERE id = ?`,
		strings.TrimSpace(a.Titulo), strings.TrimSpace(a.Artista), strings.TrimSpace(a.Disco), a.Anio, a.DuracionMs, a.Portada, a.DiscoID, a.ID)
	return err
}

func (b *Biblioteca) PonerEstadoAudio(id int64, estado, problema string, cancion int64) error {
	_, err := b.bd.Exec(`UPDATE audios SET estado = ?, problema = ?, cancion_id = NULLIF(?, 0), fecha = ? WHERE id = ?`,
		estado, problema, cancion, time.Now().Unix(), id)
	return err
}

func (b *Biblioteca) BorrarAudio(id int64) error {
	_, err := b.bd.Exec(`DELETE FROM audios WHERE id = ?`, id)
	return err
}

// VaciarHistorialAudios no borra las canciones, solo la lista.
func (b *Biblioteca) VaciarHistorialAudios() error {
	_, err := b.bd.Exec(`DELETE FROM audios WHERE estado IN ('listo', 'error')`)
	return err
}

// GuardarPortadaAudio deja las miniaturas en <datos>/portadas y devuelve su huella.
func (b *Biblioteca) GuardarPortadaAudio(imagen []byte) string {
	if len(imagen) == 0 {
		return ""
	}
	return b.procesarPortada(imagen)
}

// ---------- ¿Ya la tengo? ----------

var (
	sinTildes = strings.NewReplacer("á", "a", "é", "e", "í", "i", "ó", "o", "ú", "u", "ü", "u", "ñ", "n")
	// Lo que distingue una versión: «(En vivo)», «[Demo]», « - 2011 Remaster».
	reVersion = regexp.MustCompile(`\s*[(\[][^)\]]*[)\]]|\s+-\s+.*$`)
)

// plano compara sin fijarse en tildes, mayúsculas ni signos.
func plano(s string) string {
	return strings.Join(strings.FieldsFunc(sinTildes.Replace(strings.ToLower(s)), func(r rune) bool {
		return !unicode.IsLetter(r) && !unicode.IsDigit(r)
	}), " ")
}

func sinVersion(titulo string) string {
	if t := plano(reVersion.ReplaceAllString(titulo, "")); t != "" {
		return t
	}
	return plano(titulo)
}

// Coincidencia de un audio con una canción de la Colección.
type Coincidencia struct {
	Misma   bool   `json:"misma"` // también es el mismo artista y la misma versión
	Titulo  string `json:"titulo"`
	Artista string `json:"artista"`
	Disco   string `json:"disco"`
}

// Coincidencias busca, para cada audio, una canción que se llame igual. Si hay varias, manda la
// misma del mismo artista; después, otra versión de ese artista.
func (b *Biblioteca) Coincidencias(audios []Audio) (map[int64]Coincidencia, error) {
	r := map[int64]Coincidencia{}
	buscados := map[string][]Audio{}
	for _, a := range audios {
		if t := sinVersion(a.Titulo); t != "" {
			buscados[t] = append(buscados[t], a)
		}
	}
	if len(buscados) == 0 {
		return r, nil
	}
	filas, err := b.bd.Query(`SELECT c.titulo, c.artista, d.titulo FROM canciones c JOIN discos d ON d.id = c.disco_id WHERE c.oculta = 0 ORDER BY c.id`)
	if err != nil {
		return nil, err
	}
	defer filas.Close()
	puntos := map[int64]int{}
	for filas.Next() {
		var c Coincidencia
		if err := filas.Scan(&c.Titulo, &c.Artista, &c.Disco); err != nil {
			return nil, err
		}
		for _, a := range buscados[sinVersion(c.Titulo)] {
			p := 1
			if plano(a.Artista) == plano(c.Artista) {
				p = 2
				if plano(a.Titulo) == plano(c.Titulo) {
					p = 3
				}
			}
			if p > puntos[a.ID] {
				puntos[a.ID] = p
				c.Misma = p == 3
				r[a.ID] = c
			}
		}
	}
	return r, filas.Err()
}
