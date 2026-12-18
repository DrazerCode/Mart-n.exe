// Paquete metadatos: leer y escribir las etiquetas de un archivo de música
// (título, artista, disco, año, portada…).
//
// Nace de la app «Metadatos MP3» (github.com/DrazerCode/Metadatos-MP3) y, como
// ella, escribe ID3v2.3 en los MP3 (lo que mejor lee el Explorador de Windows).
// En los FLAC escribe comentarios Vorbis. No sabe nada de ventanas ni de la base
// de datos: así la herramienta independiente puede usar este mismo código.
package metadatos

import (
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"strconv"
	"strings"

	"github.com/bogem/id3v2/v2"
	"github.com/go-flac/flacpicture"
	"github.com/go-flac/go-flac"
)

// Etiquetas son los datos de una canción que se pueden editar.
// En los números, 0 significa «vacío».
type Etiquetas struct {
	Titulo       string `json:"titulo"`
	Artista      string `json:"artista"`
	Disco        string `json:"disco"`
	ArtistaDisco string `json:"artistaDisco"`
	Anio         int    `json:"anio"`
	Genero       string `json:"genero"`
	Pista        int    `json:"pista"`
	TotalPistas  int    `json:"totalPistas"`
	NumDisco     int    `json:"numDisco"`
	TotalDiscos  int    `json:"totalDiscos"`
	Sello        string `json:"sello"`
	Compositor   string `json:"compositor"`
	BPM          int    `json:"bpm"`
	Tono         string `json:"tono"`
	// Solo lectura: si el archivo trae portada y de qué tamaño.
	Portada      bool `json:"portada"`
	PortadaAncho int  `json:"portadaAncho"`
	PortadaAlto  int  `json:"portadaAlto"`
}

// ErrFormato: el archivo no es MP3 ni FLAC.
var ErrFormato = errors.New("por ahora solo se editan MP3 y FLAC")

// SePuedeEditar dice si el formato del archivo se sabe escribir.
func SePuedeEditar(ruta string) bool {
	switch strings.ToLower(filepath.Ext(ruta)) {
	case ".mp3", ".flac":
		return true
	}
	return false
}

// Leer abre el archivo y devuelve sus etiquetas.
func Leer(ruta string) (Etiquetas, error) {
	switch strings.ToLower(filepath.Ext(ruta)) {
	case ".mp3":
		return leerMP3(ruta)
	case ".flac":
		return leerFLAC(ruta)
	}
	return Etiquetas{}, ErrFormato
}

// Escribir guarda las etiquetas en el archivo. portada == nil deja la que tenga;
// si trae datos, reemplaza la portada (usar PrepararPortada antes).
// Los demás datos del archivo (letra, nivelación de volumen…) se conservan.
func Escribir(ruta string, e Etiquetas, portada []byte) error {
	return escribir(ruta, e, portada, false)
}

// EscribirSinPortada escribe las etiquetas y además QUITA la portada incrustada
// (para deshacer un arreglo que le puso portada a un disco que no tenía).
func EscribirSinPortada(ruta string, e Etiquetas) error {
	return escribir(ruta, e, nil, true)
}

func escribir(ruta string, e Etiquetas, portada []byte, quitar bool) error {
	st, err := os.Stat(ruta)
	if err != nil {
		return fmt.Errorf("no se encuentra el archivo %s", filepath.Base(ruta))
	}
	if st.Mode().Perm()&0o200 == 0 {
		return fmt.Errorf("%s es de solo lectura", filepath.Base(ruta))
	}
	e = e.limpias()
	switch strings.ToLower(filepath.Ext(ruta)) {
	case ".mp3":
		err = escribirMP3(ruta, e, portada, quitar)
	case ".flac":
		err = escribirFLAC(ruta, e, portada, quitar)
	default:
		return ErrFormato
	}
	if err != nil {
		low := strings.ToLower(err.Error())
		if os.IsPermission(err) || strings.Contains(low, "being used") || strings.Contains(low, "access is denied") {
			return fmt.Errorf("no se pudo guardar %s: el archivo está abierto en otro programa", filepath.Base(ruta))
		}
		return fmt.Errorf("no se pudo guardar %s: %v", filepath.Base(ruta), err)
	}
	return nil
}

// limpias quita espacios sobrantes y números negativos.
func (e Etiquetas) limpias() Etiquetas {
	for _, s := range []*string{&e.Titulo, &e.Artista, &e.Disco, &e.ArtistaDisco, &e.Genero, &e.Sello, &e.Compositor, &e.Tono} {
		*s = strings.TrimSpace(*s)
	}
	for _, n := range []*int{&e.Anio, &e.Pista, &e.TotalPistas, &e.NumDisco, &e.TotalDiscos, &e.BPM} {
		if *n < 0 {
			*n = 0
		}
	}
	return e
}

// ---------- ayudas para números ----------

// numero lee "2023", "2023-05-01", "3/10" (devuelve el 3) o "" (0).
func numero(s string) int {
	s = strings.TrimSpace(s)
	fin := 0
	for fin < len(s) && s[fin] >= '0' && s[fin] <= '9' {
		fin++
	}
	n, _ := strconv.Atoi(s[:fin])
	return n
}

// deTotal lee "3/10" → (3, 10).
func deTotal(s string) (n, total int) {
	parte, resto, _ := strings.Cut(s, "/")
	return numero(parte), numero(resto)
}

// conTotal escribe (3, 10) → "3/10"; (3, 0) → "3"; (0, x) → "".
func conTotal(n, total int) string {
	if n <= 0 {
		return ""
	}
	if total > 0 {
		return fmt.Sprintf("%d/%d", n, total)
	}
	return strconv.Itoa(n)
}

func texto(n int) string {
	if n <= 0 {
		return ""
	}
	return strconv.Itoa(n)
}

// LeerPortada devuelve la imagen de portada incrustada en el archivo (nil si no tiene).
func LeerPortada(ruta string) []byte {
	switch strings.ToLower(filepath.Ext(ruta)) {
	case ".mp3":
		t, err := id3v2.Open(ruta, id3v2.Options{Parse: true, ParseFrames: []string{"APIC"}})
		if err != nil {
			return nil
		}
		defer t.Close()
		return portadaMP3(t)
	case ".flac":
		f, err := flac.ParseFile(ruta)
		if err != nil {
			return nil
		}
		var elegida []byte
		for _, m := range f.Meta {
			if m.Type == flac.Picture {
				if p, err := flacpicture.ParseFromMetaDataBlock(*m); err == nil {
					if elegida == nil || p.PictureType == flacpicture.PictureTypeFrontCover {
						elegida = p.ImageData
					}
				}
			}
		}
		return elegida
	}
	return nil
}
