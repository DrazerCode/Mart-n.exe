package biblioteca

import (
	"os"
	"path/filepath"
	"strings"

	"github.com/DrazerCode/Mart-n.exe/internal/metadatos"
	"github.com/dhowden/tag"
)

// Extensiones de audio que se leen.
var extensiones = map[string]bool{".mp3": true, ".flac": true, ".m4a": true, ".ogg": true}

func esAudio(ruta string) bool { return extensiones[strings.ToLower(filepath.Ext(ruta))] }

// ficha es todo lo que se saca de un archivo de audio.
type ficha struct {
	titulo, album, artistaDisco, artista, genero string
	anio, pista, numDisco                        int
	duracionMs                                   int64
	tieneLetra                                   bool
	imagen                                       []byte // portada incrustada (se suelta tras procesarla)
	portada                                      string // huella de la portada
	rg                                           replayGain
}

// leerFicha abre un archivo y lee sus etiquetas. Si no tiene etiquetas usa
// el nombre del archivo como título y el de la carpeta como disco.
func leerFicha(ruta string) ficha {
	f := ficha{
		titulo:       strings.TrimSuffix(filepath.Base(ruta), filepath.Ext(ruta)),
		album:        filepath.Base(filepath.Dir(ruta)),
		artistaDisco: "Artista desconocido",
	}
	archivo, err := os.Open(ruta)
	if err != nil {
		return f
	}
	defer archivo.Close()

	f.duracionMs = duracion(archivo, strings.ToLower(filepath.Ext(ruta)))
	archivo.Seek(0, 0)

	m, err := tag.ReadFrom(archivo)
	if err != nil {
		return leerDeRespaldo(f, ruta)
	}
	limpio := strings.TrimSpace
	if v := limpio(m.Title()); v != "" {
		f.titulo = v
	}
	if v := limpio(m.Album()); v != "" {
		f.album = v
	}
	f.artista = limpio(m.Artist())
	// El disco se agrupa por "artista del álbum"; si no está, por el artista de la canción.
	if v := limpio(m.AlbumArtist()); v != "" {
		f.artistaDisco = v
	} else if f.artista != "" {
		f.artistaDisco = f.artista
	}
	f.genero = limpio(m.Genre())
	f.anio = m.Year()
	f.pista, _ = m.Track()
	f.numDisco, _ = m.Disc()
	f.tieneLetra = limpio(m.Lyrics()) != ""
	f.rg = leerReplayGain(m)
	if p := m.Picture(); p != nil && len(p.Data) > 0 {
		f.imagen = p.Data
	}
	return f
}

// leerDeRespaldo usa el lector del editor de metadatos, que es más tolerante. dhowden/tag
// rechaza el archivo entero si un solo texto viene mal armado (hasta la 0.10.12 los dejaba así
// la propia app al guardar una letra): sin esto, la canción perdía su título, artista y disco.
func leerDeRespaldo(f ficha, ruta string) ficha {
	e, err := metadatos.Leer(ruta)
	if err != nil {
		return f
	}
	if e.Titulo != "" {
		f.titulo = e.Titulo
	}
	f.artista = e.Artista
	f.artistaDisco, f.album = claveDisco(e, ruta)
	f.genero, f.anio, f.pista, f.numDisco = e.Genero, e.Anio, e.Pista, e.NumDisco
	f.tieneLetra = metadatos.LeerLetra(ruta) != ""
	if e.Portada {
		f.imagen = metadatos.LeerPortada(ruta)
	}
	return f // sin ReplayGain: el volumen se mide solo
}

// nombreOrden: "The Beatles" → "Beatles, The"; "Los Prisioneros" → "Prisioneros, Los".
func nombreOrden(nombre string) string {
	for _, art := range []string{"The ", "Los ", "Las ", "El ", "La "} {
		if len(nombre) > len(art) && strings.EqualFold(nombre[:len(art)], art) {
			return nombre[len(art):] + ", " + strings.TrimSpace(nombre[:len(art)])
		}
	}
	return nombre
}
