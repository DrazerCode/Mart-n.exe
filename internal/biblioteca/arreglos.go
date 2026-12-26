package biblioteca

// Arreglo automático de metadatos (v0.6, 0.5.5): la búsqueda en MusicBrainz y la
// decisión de qué es «seguro» viven en internal/musica (necesita red) e
// internal/metadatos; aquí solo se guarda qué disco se revisó, cómo terminó y las
// etiquetas de antes, para poder deshacerlo.

import (
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"errors"
	"os"
	"path/filepath"
	"strings"
	"time"

	"github.com/DrazerCode/Mart-n.exe/internal/metadatos"
)

// Estados de un arreglo.
const (
	ArregloHecho        = "arreglado"     // se aplicó una propuesta segura
	ArregloDudoso       = "dudoso"        // hubo propuesta, pero no segura: Martin decide
	ArregloSinResultado = "sin_resultado" // MusicBrainz no lo conoce
	ArregloAlDia        = "al_dia"        // ya tenía todo (o no había nada seguro que cambiar)
	ArregloDeshecho     = "deshecho"      // Martin lo deshizo
	ArregloRevisado     = "revisado"      // Martin lo guardó a mano después
	ArregloIgnorado     = "ignorado"      // Martin lo quitó de «Para revisar»
)

// Arreglo: un disco revisado por el arreglo automático.
type Arreglo struct {
	ID              int64  `json:"id"`
	Disco           int64  `json:"disco"`
	Estado          string `json:"estado"`
	Titulo          string `json:"titulo"`
	Artista         string `json:"artista"`
	AntesTitulo     string `json:"antesTitulo"`
	AntesArtista    string `json:"antesArtista"`
	Coincidencia    int    `json:"coincidencia"`
	Cambios         int    `json:"cambios"`
	PortadaCambiada bool   `json:"portadaCambiada"`
	Nota            string `json:"nota"`
	Fecha           int64  `json:"fecha"`
	Portada         string `json:"portada"` // huella de la portada actual del disco (para mostrar)
}

// ArregloAutomaticoActivo: si la app arregla sola (de fábrica, sí).
func (b *Biblioteca) ArregloAutomaticoActivo() bool { return b.ajuste("metadatos.automatico") != "no" }

func (b *Biblioteca) PonerArregloAutomatico(activo bool) error {
	v := "si"
	if !activo {
		v = "no"
	}
	return b.ponerAjuste("metadatos.automatico", v)
}

// DiscosSinRevisar: discos (con canciones visibles) que el arreglo automático aún
// no ha visto. Los que tienen más faltas van primero.
func (b *Biblioteca) DiscosSinRevisar() ([]int64, error) {
	filas, err := b.bd.Query(`SELECT d.id FROM discos d JOIN artistas a ON a.id = d.artista_id
		WHERE EXISTS (SELECT 1 FROM canciones c WHERE c.disco_id = d.id AND c.oculta = 0)
		  AND NOT EXISTS (SELECT 1 FROM arreglos r WHERE r.disco_id = d.id)
		ORDER BY (d.portada = '') + (d.anio = 0) + (d.genero = '') + (a.nombre = 'Artista desconocido') DESC, d.id`)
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

// RegistrarArreglo guarda cómo terminó un disco. antes: las etiquetas de cada
// canción antes del cambio (vacío si no se cambió nada). portadaVieja: la imagen
// que tenía, si el arreglo se la cambió.
func (b *Biblioteca) RegistrarArreglo(a Arreglo, antes map[int64]metadatos.Etiquetas, portadaVieja []byte) (int64, error) {
	archivo := ""
	if a.PortadaCambiada && len(portadaVieja) > 0 {
		suma := sha256.Sum256(portadaVieja)
		archivo = hex.EncodeToString(suma[:12]) + ".img"
		carpeta := b.carpetaRespaldos()
		if err := os.MkdirAll(carpeta, 0o755); err != nil {
			return 0, err
		}
		if err := os.WriteFile(filepath.Join(carpeta, archivo), portadaVieja, 0o644); err != nil {
			return 0, err
		}
	}
	tx, err := b.bd.Begin()
	if err != nil {
		return 0, err
	}
	defer tx.Rollback()
	if a.Fecha == 0 {
		a.Fecha = time.Now().Unix()
	}
	r, err := tx.Exec(`INSERT INTO arreglos (disco_id, estado, titulo, artista, antes_titulo, antes_artista,
		coincidencia, cambios, portada_cambiada, portada_vieja, nota, fecha) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`,
		a.Disco, a.Estado, a.Titulo, a.Artista, a.AntesTitulo, a.AntesArtista,
		a.Coincidencia, a.Cambios, a.PortadaCambiada, archivo, a.Nota, a.Fecha)
	if err != nil {
		return 0, err
	}
	id, _ := r.LastInsertId()
	for cancion, e := range antes {
		j, _ := json.Marshal(e)
		if _, err := tx.Exec(`INSERT INTO respaldo_etiquetas (arreglo_id, cancion_id, etiquetas) VALUES (?,?,?)`, id, cancion, string(j)); err != nil {
			return 0, err
		}
	}
	return id, tx.Commit()
}

func (b *Biblioteca) carpetaRespaldos() string {
	return filepath.Join(filepath.Dir(b.portadas), "respaldos")
}

// ResumenArreglos: lo que muestra la app del arreglo automático.
type ResumenArreglos struct {
	Arreglados []Arreglo `json:"arreglados"` // los más recientes primero
	Revisar    []Arreglo `json:"revisar"`    // dudosos y sin resultado, de discos aún incompletos
	Revisados  int       `json:"revisados"`  // discos que ya pasaron por el arreglo
	Total      int       `json:"total"`      // discos de la colección
}

func (b *Biblioteca) Arreglos() (ResumenArreglos, error) {
	res := ResumenArreglos{Arreglados: []Arreglo{}, Revisar: []Arreglo{}}
	b.bd.QueryRow(`SELECT count(*) FROM discos d WHERE EXISTS (SELECT 1 FROM canciones c WHERE c.disco_id = d.id AND c.oculta = 0)`).Scan(&res.Total)
	b.bd.QueryRow(`SELECT count(DISTINCT r.disco_id) FROM arreglos r JOIN discos d ON d.id = r.disco_id`).Scan(&res.Revisados)
	leer := func(donde string) ([]Arreglo, error) {
		filas, err := b.bd.Query(`SELECT r.id, r.disco_id, r.estado, d.titulo, a.nombre, r.antes_titulo, r.antes_artista,
			r.coincidencia, r.cambios, r.portada_cambiada, r.nota, r.fecha, d.portada
			FROM arreglos r JOIN discos d ON d.id = r.disco_id JOIN artistas a ON a.id = d.artista_id
			WHERE ` + donde + ` ORDER BY r.fecha DESC, r.id DESC LIMIT 500`)
		if err != nil {
			return nil, err
		}
		defer filas.Close()
		lista := []Arreglo{}
		for filas.Next() {
			var x Arreglo
			if err := filas.Scan(&x.ID, &x.Disco, &x.Estado, &x.Titulo, &x.Artista, &x.AntesTitulo, &x.AntesArtista,
				&x.Coincidencia, &x.Cambios, &x.PortadaCambiada, &x.Nota, &x.Fecha, &x.Portada); err != nil {
				return nil, err
			}
			lista = append(lista, x)
		}
		return lista, filas.Err()
	}
	var err error
	if res.Arreglados, err = leer(`r.estado = 'arreglado'`); err != nil {
		return res, err
	}
	res.Revisar, err = leer(`r.estado IN ('dudoso', 'sin_resultado')`)
	return res, err
}

// DiscoDeCancion: en qué disco está ahora.
func (b *Biblioteca) DiscoDeCancion(cancion int64) (disco int64, err error) {
	err = b.bd.QueryRow(`SELECT disco_id FROM canciones WHERE id = ?`, cancion).Scan(&disco)
	return disco, err
}

// MarcarRevisado: Martin guardó el disco a mano; sale de «Para revisar».
// Si el arreglo automático aún no lo veía, ya no lo verá: no se pisa lo que él decidió.
func (b *Biblioteca) MarcarRevisado(disco int64) error {
	_, err := b.bd.Exec(`UPDATE arreglos SET estado = 'revisado' WHERE disco_id = ? AND estado IN ('dudoso', 'sin_resultado')`, disco)
	if err != nil {
		return err
	}
	_, err = b.bd.Exec(`INSERT INTO arreglos (disco_id, estado, fecha) SELECT ?, 'revisado', ?
		WHERE NOT EXISTS (SELECT 1 FROM arreglos WHERE disco_id = ?)`, disco, time.Now().Unix(), disco)
	return err
}

// IgnorarArreglo quita un disco de «Para revisar» sin tocarlo.
func (b *Biblioteca) IgnorarArreglo(id int64) error {
	_, err := b.bd.Exec(`UPDATE arreglos SET estado = 'ignorado' WHERE id = ? AND estado IN ('dudoso', 'sin_resultado')`, id)
	return err
}

// ErrNoSePuedeDeshacer: el arreglo ya no está o no fue un cambio.
var ErrNoSePuedeDeshacer = errors.New("este arreglo ya no se puede deshacer")

// DeshacerArreglo vuelve a escribir en los archivos las etiquetas (y la portada) de antes.
func (b *Biblioteca) DeshacerArreglo(id int64) (ResultadoGuardar, error) {
	var disco int64
	var estado, vieja string
	var cambiada bool
	err := b.bd.QueryRow(`SELECT disco_id, estado, portada_cambiada, portada_vieja FROM arreglos WHERE id = ?`, id).
		Scan(&disco, &estado, &cambiada, &vieja)
	if err != nil || estado != ArregloHecho {
		return ResultadoGuardar{}, ErrNoSePuedeDeshacer
	}
	filas, err := b.bd.Query(`SELECT r.cancion_id, r.etiquetas FROM respaldo_etiquetas r
		JOIN canciones c ON c.id = r.cancion_id WHERE r.arreglo_id = ?`, id)
	if err != nil {
		return ResultadoGuardar{}, err
	}
	var cambios []CambioEtiquetas
	for filas.Next() {
		var c CambioEtiquetas
		var j string
		if err := filas.Scan(&c.ID, &j); err != nil {
			filas.Close()
			return ResultadoGuardar{}, err
		}
		if json.Unmarshal([]byte(j), &c.Etiquetas) == nil {
			cambios = append(cambios, c)
		}
	}
	filas.Close()
	if len(cambios) == 0 {
		return ResultadoGuardar{}, ErrNoSePuedeDeshacer
	}
	// Las canciones pueden estar ahora en otro disco (si el arreglo las unió a uno existente).
	b.bd.QueryRow(`SELECT disco_id FROM canciones WHERE id = ?`, cambios[0].ID).Scan(&disco)
	var portada []byte
	quitar := false
	if cambiada {
		if vieja != "" {
			portada, _ = os.ReadFile(filepath.Join(b.carpetaRespaldos(), vieja))
		}
		quitar = len(portada) == 0 && vieja == ""
	}
	res, err := b.guardarMetadatos(disco, cambios, portada, quitar)
	if err != nil || res.Guardadas == 0 {
		return res, err
	}
	_, err = b.bd.Exec(`UPDATE arreglos SET estado = 'deshecho', disco_id = ? WHERE id = ?`, res.Disco, id)
	if vieja != "" {
		// Si ningún otro arreglo usa esa imagen, ya no hace falta.
		var otros int
		b.bd.QueryRow(`SELECT count(*) FROM arreglos WHERE portada_vieja = ? AND estado = 'arreglado'`, vieja).Scan(&otros)
		if otros == 0 {
			os.Remove(filepath.Join(b.carpetaRespaldos(), vieja))
		}
	}
	return res, err
}

// Para mostrar «antes» en la lista: el título y artista con que el escáner agrupó el disco.
func (b *Biblioteca) NombreDisco(disco int64) (titulo, artista string) {
	b.bd.QueryRow(`SELECT d.titulo, a.nombre FROM discos d JOIN artistas a ON a.id = d.artista_id WHERE d.id = ?`, disco).Scan(&titulo, &artista)
	return strings.TrimSpace(titulo), strings.TrimSpace(artista)
}
