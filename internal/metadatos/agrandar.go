package metadatos

// Agrandar portadas con IA (v0.7, 0.6.2): Real-ESRGAN (github.com/xinntao/Real-ESRGAN),
// versión ncnn-vulkan: un programa de ~6 MB + el modelo «realesrgan-x4plus» (~33 MB).
// Usa la tarjeta de video (Vulkan) y no necesita internet. No va dentro del .exe:
// la primera vez se descarga la versión oficial, se comprueba su SHA-256 y queda en
// la carpeta de herramientas, como fpcalc.

import (
	"archive/zip"
	"bytes"
	"context"
	"crypto/sha256"
	"encoding/hex"
	"errors"
	"fmt"
	"io"
	"os"
	"os/exec"
	"path/filepath"
	"runtime"
	"strings"
	"sync"
	"time"
)

type paqueteESRGAN struct{ url, sha256, programa string }

var paquetesESRGAN = map[string]paqueteESRGAN{
	"windows": {"https://github.com/xinntao/Real-ESRGAN/releases/download/v0.2.5.0/realesrgan-ncnn-vulkan-20220424-windows.zip",
		"abc02804e17982a3be33675e4d471e91ea374e65b70167abc09e31acb412802d", "realesrgan-ncnn-vulkan.exe"},
	"linux": {"https://github.com/xinntao/Real-ESRGAN/releases/download/v0.2.5.0/realesrgan-ncnn-vulkan-20220424-ubuntu.zip",
		"e5aa6eb131234b87c0c51f82b89390f5e3e642b7b70f2b9bbe95b6a285a40c96", "realesrgan-ncnn-vulkan"},
}

// ModeloESRGAN: el modelo general (fotos e ilustraciones).
const ModeloESRGAN = "realesrgan-x4plus"

var muESRGAN sync.Mutex

// PrepararAgrandador devuelve la ruta del programa, descargándolo si hace falta.
// Queda en <carpeta>/realesrgan/ con su carpeta models/.
func PrepararAgrandador(ctx context.Context, carpeta string) (string, error) {
	muESRGAN.Lock()
	defer muESRGAN.Unlock()
	paq, ok := paquetesESRGAN[runtime.GOOS]
	if !ok || runtime.GOARCH != "amd64" {
		return "", errors.New("no hay agrandador para este sistema")
	}
	dir := filepath.Join(carpeta, "realesrgan")
	programa := filepath.Join(dir, paq.programa)
	if st, err := os.Stat(filepath.Join(dir, "models", ModeloESRGAN+".bin")); err == nil && st.Size() > 0 {
		if _, err := os.Stat(programa); err == nil {
			return programa, nil
		}
	}
	descarga, cancelar := context.WithTimeout(ctx, 10*time.Minute)
	defer cancelar()
	datos, err := descargar(descarga, paq.url, 80<<20)
	if err != nil {
		return "", fmt.Errorf("no se pudo descargar el agrandador: %w", err)
	}
	suma := sha256.Sum256(datos)
	if hex.EncodeToString(suma[:]) != paq.sha256 {
		return "", errors.New("el agrandador descargado no coincide con la versión oficial")
	}
	zr, err := zip.NewReader(bytes.NewReader(datos), int64(len(datos)))
	if err != nil {
		return "", err
	}
	tmp := dir + ".tmp"
	os.RemoveAll(tmp)
	if err := os.MkdirAll(filepath.Join(tmp, "models"), 0o755); err != nil {
		return "", err
	}
	quiero := map[string]string{
		paq.programa:                        paq.programa,
		"vcomp140.dll":                      "vcomp140.dll",
		"models/" + ModeloESRGAN + ".bin":   "models/" + ModeloESRGAN + ".bin",
		"models/" + ModeloESRGAN + ".param": "models/" + ModeloESRGAN + ".param",
	}
	for _, f := range zr.File {
		destino, ok := quiero[strings.TrimPrefix(f.Name, "./")]
		if !ok {
			continue
		}
		r, err := f.Open()
		if err != nil {
			return "", err
		}
		contenido, err := io.ReadAll(io.LimitReader(r, 64<<20))
		r.Close()
		if err != nil {
			return "", err
		}
		if err := os.WriteFile(filepath.Join(tmp, filepath.FromSlash(destino)), contenido, 0o755); err != nil {
			return "", err
		}
	}
	if _, err := os.Stat(filepath.Join(tmp, paq.programa)); err != nil {
		return "", errors.New("el programa no está en el paquete")
	}
	os.RemoveAll(dir)
	if err := os.Rename(tmp, dir); err != nil {
		return "", err
	}
	return programa, nil
}

// ErrSinVideo: el PC no tiene una tarjeta de video que el agrandador pueda usar.
var ErrSinVideo = errors.New("el agrandador no encontró una tarjeta de video compatible (Vulkan)")

// Agrandar devuelve la imagen 4 veces más grande (PNG). Puede tardar unos segundos.
func Agrandar(ctx context.Context, programa string, imagen []byte) ([]byte, error) {
	dir, err := os.MkdirTemp("", "portada-")
	if err != nil {
		return nil, err
	}
	defer os.RemoveAll(dir)
	ext := ".jpg"
	if bytes.HasPrefix(imagen, []byte("\x89PNG")) {
		ext = ".png"
	}
	entrada, salida := filepath.Join(dir, "entrada"+ext), filepath.Join(dir, "salida.png")
	if err := os.WriteFile(entrada, imagen, 0o644); err != nil {
		return nil, err
	}
	trabajo, cancelar := context.WithTimeout(ctx, 5*time.Minute)
	defer cancelar()
	cmd := exec.CommandContext(trabajo, programa, "-i", entrada, "-o", salida, "-n", ModeloESRGAN,
		"-m", filepath.Join(filepath.Dir(programa), "models"), "-f", "png",
		// Trozos chicos y un hilo por paso: la tarjeta de video queda libre a ratos para
		// dibujar la app (si no, desplazarse se traba mientras se agranda una portada).
		"-t", "96", "-j", "1:1:1")
	cmd.Dir = filepath.Dir(programa)
	ocultarVentana(cmd)
	var errores bytes.Buffer
	cmd.Stderr = &errores
	if err := cmd.Run(); err != nil {
		if strings.Contains(errores.String(), "vkCreateInstance") || strings.Contains(errores.String(), "invalid gpu") {
			return nil, ErrSinVideo
		}
		return nil, fmt.Errorf("el agrandador falló: %v", err)
	}
	return os.ReadFile(salida)
}
