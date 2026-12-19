package biblioteca

// Portadas mejoradas (v0.7, 0.6.2): qué discos ya se revisaron, de dónde salió la
// portada nueva y la vieja guardada para poder deshacer. La búsqueda y la IA
// están en internal/metadatos; el trabajo en segundo plano en internal/musica.

import (
	"crypto/sha256"
	"encoding/hex"
	"errors"
	"os"
	"path/filepath"
	"time"
)

// Estados de una portada revisada.
const (
	PortadaMejorada  = "mejorada"
	PortadaSinMejora = "sin_mejora" // chica, pero no se encontró ni se pudo agrandar
	PortadaAlDia     = "al_dia"     // ya era grande
	PortadaDeshecha  = "deshecha"
)

// Mejora: una portada revisada.
type Mejora struct {
	ID          int64  `json:"id"`
	Disco       int64  `json:"disco"`
	Estado      string `json:"estado"`
	Fuente      string `json:"fuente"`
	AntesLado   int    `json:"antesLado"`
	DespuesLado int    `json:"despuesLado"`
	Nota        string `json:"nota"`
	Fecha       int64  `json:"fecha"`
	Titulo      string `json:"titulo"`
	Artista     string `json:"artista"`
	Portada     string `json:"portada"` // huella de la portada actual
	TieneVieja  bool   `json:"tieneVieja"`
}

// PortadasAutomaticasActivas: si la app mejora portadas sola (de fábrica, sí).
func (b *Biblioteca) PortadasAutomaticasActivas() bool {
	return b.ajuste("portadas.automatico") != "no"
}

func (b *Biblioteca) PonerPortadasAutomaticas(activo bool) error {
	v := "si"
	if !activo {
		v = "no"
	}
	return b.ponerAjuste("portadas.automatico", v)
}

// DiscosSinRevisarPortada: discos aún no revisados. soloRevisados: solo los que el
// arreglo automático ya vio (con el nombre corregido, para buscar bien).
func (b *Biblioteca) DiscosSinRevisarPortada(soloRevisados bool) ([]int64, error) {
	filtro := ""
	if soloRevisados {
		filtro = ` AND d.id IN (SELECT disco_id FROM arreglos)`
	}
	filas, err := b.bd.Query(`SELECT d.id FROM discos d
		WHERE EXISTS (SELECT 1 FROM canciones c WHERE c.disco_id = d.id AND c.oculta = 0)
		  AND NOT EXISTS (SELECT 1 FROM portadas_mejoradas p WHERE p.disco_id = d.id)` + filtro + ` ORDER BY d.id`)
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

// RegistrarMejora guarda cómo terminó un disco; vieja = la portada que tenía, si se cambió.
func (b *Biblioteca) RegistrarMejora(m Mejora, vieja []byte) (int64, error) {
	archivo := ""
	if m.Estado == PortadaMejorada && len(vieja) > 0 {
		suma := sha256.Sum256(vieja)
		archivo = hex.EncodeToString(suma[:12]) + ".img"
		if err := os.MkdirAll(b.carpetaRespaldos(), 0o755); err != nil {
			return 0, err
		}
		if err := os.WriteFile(filepath.Join(b.carpetaRespaldos(), archivo), vieja, 0o644); err != nil {
			return 0, err
		}
	}
	if m.Fecha == 0 {
		m.Fecha = time.Now().Unix()
	}
	r, err := b.bd.Exec(`INSERT INTO portadas_mejoradas (disco_id, estado, fuente, antes_lado, despues_lado, portada_vieja, nota, fecha)
		VALUES (?,?,?,?,?,?,?,?)`, m.Disco, m.Estado, m.Fuente, m.AntesLado, m.DespuesLado, archivo, m.Nota, m.Fecha)
	if err != nil {
		return 0, err
	}
	return r.LastInsertId()
}

// Mejoras: las portadas mejoradas, las más recientes primero.
func (b *Biblioteca) Mejoras() ([]Mejora, error) {
	filas, err := b.bd.Query(`SELECT p.id, p.disco_id, p.estado, p.fuente, p.antes_lado, p.despues_lado, p.nota, p.fecha,
		d.titulo, a.nombre, d.portada, p.portada_vieja <> ''
		FROM portadas_mejoradas p JOIN discos d ON d.id = p.disco_id JOIN artistas a ON a.id = d.artista_id
		WHERE p.estado = 'mejorada' ORDER BY p.fecha DESC, p.id DESC LIMIT 500`)
	if err != nil {
		return nil, err
	}
	defer filas.Close()
	lista := []Mejora{}
	for filas.Next() {
		var m Mejora
		if err := filas.Scan(&m.ID, &m.Disco, &m.Estado, &m.Fuente, &m.AntesLado, &m.DespuesLado, &m.Nota, &m.Fecha,
			&m.Titulo, &m.Artista, &m.Portada, &m.TieneVieja); err != nil {
			return nil, err
		}
		lista = append(lista, m)
	}
	return lista, filas.Err()
}

// PortadaVieja: la imagen que tenía el disco antes de la mejora (para el «antes»).
func (b *Biblioteca) PortadaVieja(id int64) ([]byte, error) {
	var archivo string
	if err := b.bd.QueryRow(`SELECT portada_vieja FROM portadas_mejoradas WHERE id = ?`, id).Scan(&archivo); err != nil || archivo == "" {
		return nil, err
	}
	return os.ReadFile(filepath.Join(b.carpetaRespaldos(), archivo))
}

// DeshacerMejora vuelve a poner la portada de antes (o la quita, si no tenía).
func (b *Biblioteca) DeshacerMejora(id int64) (ResultadoGuardar, error) {
	var disco int64
	var estado, archivo string
	if err := b.bd.QueryRow(`SELECT disco_id, estado, portada_vieja FROM portadas_mejoradas WHERE id = ?`, id).
		Scan(&disco, &estado, &archivo); err != nil || estado != PortadaMejorada {
		return ResultadoGuardar{}, errors.New("esta portada ya no se puede deshacer")
	}
	var vieja []byte
	if archivo != "" {
		var err error
		if vieja, err = os.ReadFile(filepath.Join(b.carpetaRespaldos(), archivo)); err != nil {
			return ResultadoGuardar{}, errors.New("no se encontró la portada de antes")
		}
	}
	ficha, err := b.FichaDisco(disco)
	if err != nil {
		return ResultadoGuardar{}, err
	}
	var cambios []CambioEtiquetas
	for _, c := range ficha.Canciones {
		if c.Editable {
			cambios = append(cambios, CambioEtiquetas{ID: c.ID, Etiquetas: c.Etiquetas})
		}
	}
	res, err := b.guardarMetadatos(disco, cambios, vieja, len(vieja) == 0)
	if err != nil || res.Guardadas == 0 {
		return res, err
	}
	_, err = b.bd.Exec(`UPDATE portadas_mejoradas SET estado = 'deshecha', disco_id = ? WHERE id = ?`, res.Disco, id)
	return res, err
}
