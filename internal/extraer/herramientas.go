// Package extraer saca el audio de un enlace de YouTube o de un video del PC. No depende del resto
// de la app.
//
// Nace del extractor de Martin (github.com/DrazerCode/youtube-audio-extractor), pero sin Python: usa
// directo los programas que hacen el trabajo.
//   - yt-dlp    lee la página y baja el audio.
//   - Deno      lo pide yt-dlp para resolver el JavaScript de YouTube.
//   - FFmpeg    convierte a MP3.
//
// En Windows se bajan la primera vez desde sus publicaciones oficiales en GitHub, comprobando el
// SHA-256 que GitHub publica de cada archivo, y se renuevan solas. En Linux se usan los del sistema.
package extraer

import (
	"archive/zip"
	"context"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"os"
	"os/exec"
	"path"
	"path/filepath"
	"runtime"
	"strings"
	"sync"
	"time"
)

type herramienta struct {
	id, repo, archivo, programa string
	cada                        time.Duration // cada cuánto se busca una versión nueva
}

// YouTube cambia seguido y yt-dlp se pone al día en días: se revisa a diario. Lo demás casi no cambia.
var herramientas = []herramienta{
	{"yt-dlp", "yt-dlp/yt-dlp", "yt-dlp.exe", "yt-dlp.exe", 24 * time.Hour},
	{"deno", "denoland/deno", "deno-x86_64-pc-windows-msvc.zip", "deno.exe", 60 * 24 * time.Hour},
	{"ffmpeg", "yt-dlp/FFmpeg-Builds", "ffmpeg-master-latest-win64-gpl-shared.zip", "ffmpeg.exe", 180 * 24 * time.Hour},
}

// Se cambian en las pruebas.
var (
	URLGitHub  = "https://api.github.com"
	delSistema = runtime.GOOS != "windows"
)

var mu sync.Mutex // una sola preparación a la vez

// instalada queda en <carpeta>/<id>/version.json.
type instalada struct {
	Suma     string    `json:"suma"`
	Revisada time.Time `json:"revisada"`
}

func (h herramienta) ruta(carpeta string) string {
	if delSistema {
		r, _ := exec.LookPath(strings.TrimSuffix(h.programa, ".exe"))
		return r
	}
	return filepath.Join(carpeta, h.id, h.programa)
}

func (h herramienta) lista(carpeta string) bool {
	st, err := os.Stat(h.ruta(carpeta))
	return err == nil && st.Size() > 0
}

func (h herramienta) leer(carpeta string) (v instalada) {
	datos, _ := os.ReadFile(filepath.Join(carpeta, h.id, "version.json"))
	json.Unmarshal(datos, &v)
	return v
}

func (h herramienta) anotar(dir, suma string) error {
	datos, _ := json.Marshal(instalada{suma, time.Now()})
	return os.WriteFile(filepath.Join(dir, "version.json"), datos, 0o644)
}

// Listo dice si están los tres programas.
func Listo(carpeta string) bool {
	for _, h := range herramientas {
		if !h.lista(carpeta) && !(delSistema && h.id == "deno") {
			return false
		}
	}
	return true
}

type archivo struct {
	Nombre string `json:"name"`
	Tamano int64  `json:"size"`
	Suma   string `json:"digest"` // «sha256:…»
	URL    string `json:"browser_download_url"`
}

func (h herramienta) ultima(ctx context.Context) (archivo, error) {
	ctx, cancelar := context.WithTimeout(ctx, 20*time.Second)
	defer cancelar()
	resp, err := pedir(ctx, URLGitHub+"/repos/"+h.repo+"/releases/latest")
	if err != nil {
		return archivo{}, err
	}
	defer resp.Body.Close()
	var r struct {
		Assets []archivo `json:"assets"`
	}
	if err := json.NewDecoder(io.LimitReader(resp.Body, 8<<20)).Decode(&r); err != nil {
		return archivo{}, err
	}
	for _, a := range r.Assets {
		if a.Nombre == h.archivo && strings.HasPrefix(a.Suma, "sha256:") {
			return a, nil
		}
	}
	return archivo{}, errors.New("no se encontró " + h.archivo)
}

func pedir(ctx context.Context, u string) (*http.Response, error) {
	p, err := http.NewRequestWithContext(ctx, http.MethodGet, u, nil)
	if err != nil {
		return nil, err
	}
	r, err := http.DefaultClient.Do(p)
	if err != nil {
		return nil, err
	}
	if r.StatusCode != http.StatusOK {
		r.Body.Close()
		return nil, fmt.Errorf("respuesta %d", r.StatusCode)
	}
	return r, nil
}

// Preparar baja lo que falte y renueva lo que toque revisar. Si algo ya instalado no se puede
// renovar (sin internet), se sigue con lo que hay.
func Preparar(ctx context.Context, carpeta string, avance func(hecho, total int64)) error {
	return preparar(ctx, carpeta, avance, false)
}

// Renovar busca ya mismo un yt-dlp nuevo. Dice si lo había.
func Renovar(ctx context.Context, carpeta string, avance func(hecho, total int64)) bool {
	if delSistema {
		return false
	}
	antes := herramientas[0].leer(carpeta).Suma
	return preparar(ctx, carpeta, avance, true) == nil && herramientas[0].leer(carpeta).Suma != antes
}

func preparar(ctx context.Context, carpeta string, avance func(hecho, total int64), forzar bool) error {
	mu.Lock()
	defer mu.Unlock()
	if delSistema {
		if !Listo(carpeta) {
			return errors.New("faltan yt-dlp y FFmpeg: instálalos desde tu sistema")
		}
		return nil
	}
	type tarea struct {
		h herramienta
		a archivo
	}
	var tareas []tarea
	var total, hecho int64
	for i, h := range herramientas {
		lista, v := h.lista(carpeta), h.leer(carpeta)
		if lista && time.Since(v.Revisada) < h.cada && !(forzar && i == 0) {
			continue
		}
		a, err := h.ultima(ctx)
		if err != nil {
			if lista {
				continue
			}
			return fmt.Errorf("no se pudo descargar %s: %w", h.id, err)
		}
		if lista && a.Suma == v.Suma {
			h.anotar(filepath.Join(carpeta, h.id), a.Suma)
			continue
		}
		tareas = append(tareas, tarea{h, a})
		total += a.Tamano
	}
	for _, t := range tareas {
		err := t.h.instalar(ctx, carpeta, t.a, func(n int64) {
			hecho += n
			if avance != nil {
				avance(hecho, total)
			}
		})
		if err != nil && !t.h.lista(carpeta) {
			return fmt.Errorf("no se pudo descargar %s: %w", t.h.id, err)
		}
		if ctx.Err() != nil {
			return ctx.Err()
		}
	}
	return nil
}

// instalar deja todo listo en <id>.nueva y recién ahí reemplaza a la carpeta anterior.
func (h herramienta) instalar(ctx context.Context, carpeta string, a archivo, sumar func(int64)) error {
	nueva, final, vieja := filepath.Join(carpeta, h.id+".nueva"), filepath.Join(carpeta, h.id), filepath.Join(carpeta, h.id+".vieja")
	os.RemoveAll(nueva)
	if err := os.MkdirAll(nueva, 0o755); err != nil {
		return err
	}
	defer os.RemoveAll(nueva)
	bajado := filepath.Join(nueva, h.archivo)
	if err := bajar(ctx, a, bajado, sumar); err != nil {
		return err
	}
	if strings.HasSuffix(h.archivo, ".zip") {
		if err := descomprimir(bajado, nueva); err != nil {
			return err
		}
		os.Remove(bajado)
	}
	if st, err := os.Stat(filepath.Join(nueva, h.programa)); err != nil || st.Size() == 0 {
		return errors.New("la descarga no trae " + h.programa)
	}
	if err := h.anotar(nueva, a.Suma); err != nil {
		return err
	}
	os.RemoveAll(vieja)
	if err := os.Rename(final, vieja); err != nil && !os.IsNotExist(err) {
		return err
	}
	if err := os.Rename(nueva, final); err != nil {
		os.Rename(vieja, final) // que no quede sin nada
		return err
	}
	os.RemoveAll(vieja)
	return nil
}

func bajar(ctx context.Context, a archivo, destino string, sumar func(int64)) error {
	ctx, cancelar := context.WithTimeout(ctx, 30*time.Minute)
	defer cancelar()
	resp, err := pedir(ctx, a.URL)
	if err != nil {
		return err
	}
	defer resp.Body.Close()
	f, err := os.Create(destino)
	if err != nil {
		return err
	}
	suma := sha256.New()
	_, err = io.Copy(io.MultiWriter(f, suma, contador(sumar)), resp.Body)
	if e := f.Close(); err == nil {
		err = e
	}
	if err != nil {
		return err
	}
	if "sha256:"+hex.EncodeToString(suma.Sum(nil)) != a.Suma {
		return errors.New("el archivo descargado no coincide con el oficial")
	}
	return nil
}

type contador func(int64)

func (c contador) Write(p []byte) (int, error) { c(int64(len(p))); return len(p), nil }

// descomprimir saca solo ffmpeg.exe, deno.exe y las .dll, todo suelto en la carpeta. Usar solo el
// nombre final evita que un .zip escriba fuera de ella.
func descomprimir(ruta, carpeta string) error {
	z, err := zip.OpenReader(ruta)
	if err != nil {
		return err
	}
	defer z.Close()
	for _, f := range z.File {
		n := path.Base(f.Name)
		if n != "ffmpeg.exe" && n != "deno.exe" && !strings.HasSuffix(n, ".dll") {
			continue
		}
		if err := sacar(f, filepath.Join(carpeta, filepath.Base(n))); err != nil {
			return err
		}
	}
	return nil
}

func sacar(f *zip.File, destino string) error {
	r, err := f.Open()
	if err != nil {
		return err
	}
	defer r.Close()
	w, err := os.Create(destino)
	if err != nil {
		return err
	}
	_, err = io.Copy(w, r)
	if e := w.Close(); err == nil {
		err = e
	}
	return err
}
