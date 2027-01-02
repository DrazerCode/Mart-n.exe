package musica

import (
	"bytes"
	"errors"
	"os"
	"path/filepath"
	"strings"
	"time"

	"github.com/DrazerCode/Mart-n.exe/internal/biblioteca"
	"github.com/wailsapp/wails/v3/pkg/application"
)

// Presentacion: los datos del recital del semestre o del año (ver biblioteca/presentacion.go).
func (s *Servicio) Presentacion(desde, hasta int64) (biblioteca.Presentacion, error) {
	return s.bib.Presentacion(desde, hasta, time.Local)
}

var errAfiche = errors.New("el afiche no es una imagen PNG")

// GuardarAfiche pregunta dónde dejar el afiche y lo escribe. Devuelve "" si se canceló.
func (s *Servicio) GuardarAfiche(nombre string, png []byte) (string, error) {
	if !esPNG(png) {
		return "", errAfiche
	}
	ruta, err := application.Get().Dialog.SaveFile().
		SetFilename(filepath.Base(nombre)+".png").
		AddFilter("Imagen PNG", "*.png").
		PromptForSingleSelection()
	if err != nil || ruta == "" {
		return "", nil
	}
	return escribirAfiche(ruta, png)
}

func esPNG(datos []byte) bool { return bytes.HasPrefix(datos, []byte("\x89PNG\r\n\x1a\n")) }

func escribirAfiche(ruta string, png []byte) (string, error) {
	if !strings.EqualFold(filepath.Ext(ruta), ".png") {
		ruta += ".png"
	}
	return ruta, os.WriteFile(ruta, png, 0o644)
}
