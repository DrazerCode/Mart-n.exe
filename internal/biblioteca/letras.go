package biblioteca

// Letras (v0.7): la letra vive dentro del archivo (internal/metadatos/letra.go).
// Aquí solo se lleva la cuenta de qué canciones ya se buscaron y se escribe la
// letra sin que el vigilante relea el archivo entero.

import (
	"os"
	"strings"

	"github.com/DrazerCode/Mart-n.exe/internal/metadatos"
)

// CancionParaLetra: lo necesario para buscar la letra de una canción.
type CancionParaLetra struct {
	ID         int64
	Titulo     string
	Artista    string
	Disco      string
	DuracionMs int64
}

// LetrasAutomaticasActivas: si la app busca letras sola (de fábrica, sí).
func (b *Biblioteca) LetrasAutomaticasActivas() bool { return b.ajuste("letras.automatico") != "no" }

func (b *Biblioteca) PonerLetrasAutomaticas(activo bool) error {
	v := "si"
	if !activo {
		v = "no"
	}
	return b.ponerAjuste("letras.automatico", v)
}

// CancionesSinBuscarLetra: las que aún no pasaron por la búsqueda de letras.
// soloRevisadas: solo de discos que el arreglo automático ya revisó (así se busca
// con el título y el artista ya corregidos).
func (b *Biblioteca) CancionesSinBuscarLetra(soloRevisadas bool) ([]CancionParaLetra, error) {
	filtro := ""
	if soloRevisadas {
		filtro = ` AND c.disco_id IN (SELECT disco_id FROM arreglos)`
	}
	filas, err := b.bd.Query(`SELECT c.id, c.titulo, c.artista, a.nombre, d.titulo, c.duracion_ms
		FROM canciones c JOIN discos d ON d.id = c.disco_id JOIN artistas a ON a.id = d.artista_id
		WHERE c.oculta = 0 AND c.letra_buscada = 0` + filtro + ` ORDER BY c.disco_id, c.num_disco, c.pista`)
	if err != nil {
		return nil, err
	}
	defer filas.Close()
	var lista []CancionParaLetra
	for filas.Next() {
		var c CancionParaLetra
		var artistaDisco string
		if err := filas.Scan(&c.ID, &c.Titulo, &c.Artista, &artistaDisco, &c.Disco, &c.DuracionMs); err != nil {
			return nil, err
		}
		if strings.TrimSpace(c.Artista) == "" {
			c.Artista = artistaDisco
		}
		lista = append(lista, c)
	}
	return lista, filas.Err()
}

// MarcarLetraBuscada: 1 = listo, -1 = no la tienen.
func (b *Biblioteca) MarcarLetraBuscada(id int64, estado int) error {
	_, err := b.bd.Exec(`UPDATE canciones SET letra_buscada = ? WHERE id = ? OR id = (SELECT flac_id FROM canciones WHERE id = ?)`, estado, id, id)
	return err
}

// Letra lee la letra incrustada en el archivo de una canción.
func (b *Biblioteca) Letra(id int64) (string, error) {
	ruta, err := b.RutaCancion(id)
	if err != nil {
		return "", err
	}
	return metadatos.LeerLetra(ruta), nil
}

// GuardarLetra escribe la letra en el archivo (y en su gemelo FLAC) y deja la base al día.
func (b *Biblioteca) GuardarLetra(id int64, letra string) error {
	b.escritor.Lock()
	defer b.escritor.Unlock()
	ids := []int64{id}
	var flac *int64
	b.bd.QueryRow(`SELECT flac_id FROM canciones WHERE id = ?`, id).Scan(&flac)
	if flac != nil {
		ids = append(ids, *flac)
	}
	tiene := strings.TrimSpace(letra) != ""
	for _, x := range ids {
		ruta, err := b.RutaCancion(x)
		if err != nil {
			return err
		}
		if err := metadatos.EscribirLetra(ruta, letra); err != nil {
			return err
		}
		// Tamaño y fecha nuevos: así el vigilante no cree que el archivo cambió por fuera.
		if info, err := os.Stat(ruta); err == nil {
			if _, err := b.bd.Exec(`UPDATE canciones SET tiene_letra = ?, letra_buscada = 1, tamano = ?, modificada = ? WHERE id = ?`,
				tiene, info.Size(), info.ModTime().Unix(), x); err != nil {
				return err
			}
		}
	}
	return nil
}
