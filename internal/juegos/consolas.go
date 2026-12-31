package juegos

import (
	"path/filepath"
	"slices"
	"strings"
)

// Consola: qué archivos son suyos, con qué se juegan y cómo la llaman las bases de RetroArch.
type Consola struct {
	ID          string
	Nombre      string
	Base        string   // el nombre de su base de datos y de su carpeta de portadas
	Extensiones []string // las que son solo de ella
	Nucleos     []Nucleo // los que sirven, del preferido al último
	Disco       bool     // juegos enormes: se reconocen por su código y no por la huella
	Logros      int      // su número en RetroAchievements (0 = no tiene logros)
}

// Nucleo de RetroArch: el archivo (sin «_libretro.dll») y el nombre con que sale en su menú.
type Nucleo struct{ Archivo, Nombre string }

// Consolas que reconoce el catálogo. Para sumar una, se agrega aquí, y su nombre y la forma de
// su caja en frontend/js/videojuegos/catalogo.js. Los .iso, .rvz, .cue y .md no van en
// Extensiones porque los usan varias: se mira el comienzo del archivo (huellas.go).
var Consolas = []Consola{
	{ID: "nes", Nombre: "Nintendo", Base: "Nintendo - Nintendo Entertainment System", Logros: 7,
		Extensiones: []string{".nes"},
		Nucleos:     []Nucleo{{"mesen", "Mesen"}, {"fceumm", "FCEUmm"}, {"nestopia", "Nestopia"}}},
	{ID: "snes", Nombre: "Super Nintendo", Base: "Nintendo - Super Nintendo Entertainment System", Logros: 3,
		Extensiones: []string{".smc", ".sfc", ".swc", ".fig"},
		Nucleos:     []Nucleo{{"snes9x", "Snes9x"}, {"bsnes", "bsnes"}, {"bsnes_hd_beta", "bsnes-hd"}, {"mesen-s", "Mesen-S"}, {"snes9x2010", "Snes9x 2010"}}},
	{ID: "n64", Nombre: "Nintendo 64", Base: "Nintendo - Nintendo 64", Logros: 2,
		Extensiones: []string{".z64", ".n64", ".v64"},
		Nucleos:     []Nucleo{{"mupen64plus_next", "Mupen64Plus-Next"}, {"parallel_n64", "ParaLLEl N64"}}},
	{ID: "gc", Nombre: "GameCube", Base: "Nintendo - GameCube", Logros: 16, Disco: true,
		Extensiones: []string{".gcm"},
		Nucleos:     []Nucleo{{"dolphin", "Dolphin"}}},
	{ID: "wii", Nombre: "Wii", Base: "Nintendo - Wii", Logros: 19, Disco: true,
		Extensiones: []string{".wbfs"},
		Nucleos:     []Nucleo{{"dolphin", "Dolphin"}}},
	{ID: "gb", Nombre: "Game Boy", Base: "Nintendo - Game Boy", Logros: 4,
		Extensiones: []string{".gb"},
		Nucleos:     []Nucleo{{"gambatte", "Gambatte"}, {"sameboy", "SameBoy"}, {"mgba", "mGBA"}, {"vbam", "VBA-M"}, {"skyemu", "SkyEmu"}}},
	{ID: "gbc", Nombre: "Game Boy Color", Base: "Nintendo - Game Boy Color", Logros: 6,
		Extensiones: []string{".gbc"},
		Nucleos:     []Nucleo{{"gambatte", "Gambatte"}, {"sameboy", "SameBoy"}, {"mgba", "mGBA"}, {"vbam", "VBA-M"}, {"skyemu", "SkyEmu"}}},
	{ID: "gba", Nombre: "Game Boy Advance", Base: "Nintendo - Game Boy Advance", Logros: 5,
		Extensiones: []string{".gba"},
		Nucleos:     []Nucleo{{"mgba", "mGBA"}, {"vbam", "VBA-M"}, {"vba_next", "VBA Next"}, {"skyemu", "SkyEmu"}}},
	{ID: "nds", Nombre: "Nintendo DS", Base: "Nintendo - Nintendo DS", Logros: 18,
		Extensiones: []string{".nds"},
		Nucleos:     []Nucleo{{"melondsds", "melonDS DS"}, {"melonds", "melonDS"}, {"desmume", "DeSmuME"}, {"skyemu", "SkyEmu"}}},
	{ID: "3ds", Nombre: "Nintendo 3DS", Base: "Nintendo - Nintendo 3DS", Disco: true,
		Extensiones: []string{".3ds", ".cci", ".cxi"},
		Nucleos:     []Nucleo{{"azahar", "Azahar"}, {"citra", "Citra"}}},
	{ID: "psx", Nombre: "PlayStation", Base: "Sony - PlayStation", Logros: 12, Disco: true,
		Nucleos: []Nucleo{{"swanstation", "SwanStation"}, {"mednafen_psx_hw", "Beetle PSX HW"}, {"mednafen_psx", "Beetle PSX"}, {"pcsx_rearmed", "PCSX ReARMed"}}},
	{ID: "psp", Nombre: "PSP", Base: "Sony - PlayStation Portable", Logros: 41, Disco: true,
		Extensiones: []string{".cso"},
		Nucleos:     []Nucleo{{"ppsspp", "PPSSPP"}}},
	{ID: "md", Nombre: "Mega Drive", Base: "Sega - Mega Drive - Genesis", Logros: 1,
		Extensiones: []string{".gen", ".smd"},
		Nucleos:     []Nucleo{{"genesis_plus_gx", "Genesis Plus GX"}, {"picodrive", "PicoDrive"}}},
}

// SoloFisicas son las que la app no abre, pero de las que Martin puede tener juegos (fisicos.go).
// Sin Base, el servidor de portadas no tiene las suyas.
var SoloFisicas = []Consola{
	{ID: "wiiu", Nombre: "Wii U", Base: "Nintendo - Wii U"},
	{ID: "switch", Nombre: "Switch"},
	{ID: "switch2", Nombre: "Switch 2"},
	{ID: "ps2", Nombre: "PlayStation 2", Base: "Sony - PlayStation 2"},
	{ID: "ps3", Nombre: "PlayStation 3", Base: "Sony - PlayStation 3"},
	{ID: "ps4", Nombre: "PlayStation 4", Base: "Sony - PlayStation 4"},
	{ID: "ps5", Nombre: "PlayStation 5"},
	{ID: "vita", Nombre: "PS Vita", Base: "Sony - PlayStation Vita"},
}

// cualquierConsola busca también entre las que no se emulan.
func cualquierConsola(id string) (Consola, bool) {
	if i := slices.IndexFunc(SoloFisicas, func(c Consola) bool { return c.ID == id }); i >= 0 {
		return SoloFisicas[i], true
	}
	return buscarConsola(id)
}

func buscarConsola(id string) (Consola, bool) {
	i := slices.IndexFunc(Consolas, func(c Consola) bool { return c.ID == id })
	if i < 0 {
		return Consola{}, false
	}
	return Consolas[i], true
}

// puedeSerJuego descarta por la extensión, sin abrir nada.
func puedeSerJuego(archivo string) bool {
	_, ok := consolaPorExtension(archivo)
	return ok || slices.Contains(compartidas, strings.ToLower(filepath.Ext(archivo)))
}

func consolaPorExtension(archivo string) (Consola, bool) {
	ext := strings.ToLower(filepath.Ext(archivo))
	for _, c := range Consolas {
		if slices.Contains(c.Extensiones, ext) {
			return c, true
		}
	}
	return Consola{}, false
}

// consolaDe reconoce la consola por la extensión o, si la comparten varias, por el contenido.
func consolaDe(ruta string) (Consola, bool) {
	if c, ok := consolaPorExtension(ruta); ok {
		return c, true
	}
	return buscarConsola(consolaPorContenido(ruta))
}
