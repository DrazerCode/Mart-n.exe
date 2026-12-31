package juegos

import (
	"path/filepath"
	"slices"
	"strings"
)

// Consola: qué archivos son suyos y con qué se juegan.
type Consola struct {
	ID          string
	Nombre      string
	Extensiones []string
	Nucleos     []string // núcleos de RetroArch que sirven, del preferido al último
}

// Consolas que reconoce el catálogo. Para sumar una, se agrega aquí (y su nombre en
// frontend/js/videojuegos/catalogo.js).
var Consolas = []Consola{
	{
		ID: "snes", Nombre: "Super Nintendo",
		Extensiones: []string{".smc", ".sfc", ".swc", ".fig"},
		Nucleos:     []string{"snes9x", "bsnes", "bsnes_hd_beta", "mesen-s", "snes9x2010"},
	},
}

func buscarConsola(id string) (Consola, bool) {
	i := slices.IndexFunc(Consolas, func(c Consola) bool { return c.ID == id })
	if i < 0 {
		return Consola{}, false
	}
	return Consolas[i], true
}

// consolaDe reconoce la consola por la extensión del archivo.
func consolaDe(archivo string) (Consola, bool) {
	ext := strings.ToLower(filepath.Ext(archivo))
	for _, c := range Consolas {
		if slices.Contains(c.Extensiones, ext) {
			return c, true
		}
	}
	return Consola{}, false
}
