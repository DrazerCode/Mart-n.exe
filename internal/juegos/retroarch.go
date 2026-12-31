package juegos

import (
	"bufio"
	"os"
	"os/exec"
	"path/filepath"
	"runtime"
	"strings"
)

// Emulador dice si se puede jugar y, si no, qué falta.
type Emulador struct {
	Ruta     string `json:"ruta"`     // el programa RetroArch ("" si no se encontró)
	Nucleo   string `json:"nucleo"`   // el archivo del núcleo (la parte que imita a la consola)
	Falta    string `json:"falta"`    // "" | "retroarch" | "nucleo"
	Sugerido string `json:"sugerido"` // el núcleo que conviene bajar
}

// Emulador busca RetroArch y un núcleo para esa consola. Se mira de nuevo cada vez: así
// basta con instalarlo para que aparezca.
func (c *Catalogo) Emulador(consola Consola) Emulador {
	e := Emulador{Ruta: c.retroArch(), Sugerido: consola.Nucleos[0].Nombre}
	if e.Ruta == "" {
		e.Falta = "retroarch"
		return e
	}
	for _, n := range consola.Nucleos {
		for _, carpeta := range carpetasDeNucleos(e.Ruta) {
			if e.Nucleo = primeroQueExista([]string{filepath.Join(carpeta, n.Archivo+"_libretro"+extensionNucleo())}); e.Nucleo != "" {
				return e
			}
		}
	}
	e.Falta = "nucleo"
	return e
}

// retroArch es dónde está el programa: donde dijo Martin o donde suele estar.
func (c *Catalogo) retroArch() string {
	if r := primeroQueExista(append([]string{c.ajuste("retroarch")}, lugaresRetroArch()...)); r != "" {
		return r
	}
	r, _ := exec.LookPath("retroarch")
	return r
}

// PonerRetroArch guarda dónde está el programa, si no se encontró solo.
func (c *Catalogo) PonerRetroArch(ruta string) error { return c.ponerAjuste("retroarch", ruta) }

// Orden es el comando que abre el juego a pantalla completa.
func (e Emulador) Orden(juego string) *exec.Cmd {
	cmd := exec.Command(e.Ruta, "-f", "-L", e.Nucleo, juego)
	cmd.Dir = filepath.Dir(e.Ruta)
	return cmd
}

func primeroQueExista(rutas []string) string {
	for _, r := range rutas {
		if r == "" {
			continue
		}
		if info, err := os.Stat(r); err == nil && !info.IsDir() {
			return r
		}
	}
	return ""
}

// lugaresRetroArch: donde lo dejan su instalador, el .7z y Steam.
func lugaresRetroArch() []string {
	if runtime.GOOS != "windows" {
		return []string{"/usr/bin/retroarch", "/usr/local/bin/retroarch"}
	}
	var l []string
	for _, base := range []string{`C:\`, os.Getenv("ProgramFiles"), os.Getenv("ProgramFiles(x86)"), os.Getenv("AppData"), os.Getenv("LocalAppData")} {
		if base == "" {
			continue
		}
		for _, carpeta := range []string{"RetroArch-Win64", "RetroArch"} {
			l = append(l, filepath.Join(base, carpeta, "retroarch.exe"))
		}
	}
	return append(l, filepath.Join(os.Getenv("ProgramFiles(x86)"), "Steam", "steamapps", "common", "RetroArch", "retroarch.exe"))
}

func extensionNucleo() string {
	if runtime.GOOS == "windows" {
		return ".dll"
	}
	return ".so"
}

// carpetasDeNucleos: la que diga la configuración de RetroArch y las de costumbre.
func carpetasDeNucleos(retroarch string) []string {
	base := filepath.Dir(retroarch)
	otras := []string{filepath.Join(base, "cores")}
	if runtime.GOOS != "windows" {
		if c, err := os.UserConfigDir(); err == nil {
			otras = append(otras, filepath.Join(c, "retroarch", "cores"))
		}
		otras = append(otras, "/usr/lib/libretro", "/usr/lib/x86_64-linux-gnu/libretro")
	}
	if r := carpetaConfigurada(configDe(retroarch), base); r != "" {
		return append([]string{r}, otras...)
	}
	return otras
}

// configDe es el archivo de configuración de RetroArch.
func configDe(retroarch string) string {
	carpeta := filepath.Dir(retroarch)
	if runtime.GOOS != "windows" {
		if c, err := os.UserConfigDir(); err == nil {
			carpeta = filepath.Join(c, "retroarch")
		}
	}
	return filepath.Join(carpeta, "retroarch.cfg")
}

// valorDeConfig lee una línea «clave = "valor"» ("" si no está).
func valorDeConfig(cfg, cual string) string {
	f, err := os.Open(cfg)
	if err != nil {
		return ""
	}
	defer f.Close()
	for s := bufio.NewScanner(f); s.Scan(); {
		if clave, valor, ok := strings.Cut(s.Text(), "="); ok && strings.TrimSpace(clave) == cual {
			return strings.Trim(strings.TrimSpace(valor), `"`)
		}
	}
	return ""
}

// carpetaConfigurada lee libretro_directory = ":\cores" (los dos puntos son la carpeta de RetroArch).
func carpetaConfigurada(cfg, base string) string {
	valor := valorDeConfig(cfg, "libretro_directory")
	if resto, propia := strings.CutPrefix(valor, ":"); propia {
		return filepath.Join(base, filepath.FromSlash(strings.ReplaceAll(resto, `\`, "/")))
	}
	return valor
}
