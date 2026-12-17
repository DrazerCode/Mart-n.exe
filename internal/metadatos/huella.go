package metadatos

// Huella acústica con Chromaprint (fpcalc) y búsqueda en AcoustID.
//
// fpcalc es un programa aparte (de los autores de AcoustID). No va dentro del .exe:
// la primera vez que hace falta se descarga la versión oficial 1.5.1 desde GitHub,
// se comprueba su huella SHA-256 y se guarda en la carpeta de datos. Si la app
// «Metadatos MP3» ya lo había preparado, se usa ese.

import (
	"archive/tar"
	"archive/zip"
	"bytes"
	"compress/gzip"
	"context"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"os"
	"os/exec"
	"path/filepath"
	"runtime"
	"strconv"
	"strings"
	"sync"
	"time"
)

type paqueteFpcalc struct{ url, sha256, nombre string }

// Versiones oficiales de fpcalc 1.5.1 (github.com/acoustid/chromaprint/releases).
var paquetesFpcalc = map[string]paqueteFpcalc{
	"windows": {"https://github.com/acoustid/chromaprint/releases/download/v1.5.1/chromaprint-fpcalc-1.5.1-windows-x86_64.zip",
		"36b478e16aa69f757f376645db0d436073a42c0097b6bb2677109e7835b59bbc", "fpcalc.exe"},
	"linux": {"https://github.com/acoustid/chromaprint/releases/download/v1.5.1/chromaprint-fpcalc-1.5.1-linux-x86_64.tar.gz",
		"4d7433a7f778e5946d7225230681cbcd634e153316ecac87c538c33ac32387a5", "fpcalc"},
}

var muFpcalc sync.Mutex

// PrepararFpcalc devuelve la ruta de fpcalc, descargándolo a carpeta si hace falta.
func PrepararFpcalc(ctx context.Context, carpeta string) (string, error) {
	muFpcalc.Lock()
	defer muFpcalc.Unlock()
	nombre := "fpcalc"
	if runtime.GOOS == "windows" {
		nombre = "fpcalc.exe"
	}
	propio := filepath.Join(carpeta, nombre)
	candidatos := []string{propio}
	if d, err := os.UserConfigDir(); err == nil { // el que preparó Metadatos MP3
		candidatos = append(candidatos, filepath.Join(d, "MetadatosMP3", "fpcalc-1.5.1-"+nombre))
	}
	for _, c := range candidatos {
		if st, err := os.Stat(c); err == nil && st.Size() > 0 {
			return c, nil
		}
	}
	if p, err := exec.LookPath("fpcalc"); err == nil {
		return p, nil
	}
	paq, ok := paquetesFpcalc[runtime.GOOS]
	if !ok || runtime.GOARCH != "amd64" {
		return "", errors.New("no hay fpcalc para este sistema")
	}
	datos, err := descargar(ctx, paq.url, 20<<20)
	if err != nil {
		return "", fmt.Errorf("no se pudo descargar fpcalc: %w", err)
	}
	suma := sha256.Sum256(datos)
	if hex.EncodeToString(suma[:]) != paq.sha256 {
		return "", errors.New("fpcalc descargado no coincide con la versión oficial")
	}
	bin, err := extraer(datos, paq.nombre)
	if err != nil {
		return "", err
	}
	if err := os.MkdirAll(carpeta, 0o755); err != nil {
		return "", err
	}
	tmp := propio + ".tmp"
	if err := os.WriteFile(tmp, bin, 0o755); err != nil {
		return "", err
	}
	return propio, os.Rename(tmp, propio)
}

// extraer saca un archivo (por nombre final) de un .zip o .tar.gz.
func extraer(datos []byte, nombre string) ([]byte, error) {
	if zr, err := zip.NewReader(bytes.NewReader(datos), int64(len(datos))); err == nil {
		for _, f := range zr.File {
			if filepath.Base(f.Name) == nombre {
				r, err := f.Open()
				if err != nil {
					return nil, err
				}
				defer r.Close()
				return io.ReadAll(io.LimitReader(r, 20<<20))
			}
		}
		return nil, errors.New("fpcalc no está en el paquete")
	}
	gz, err := gzip.NewReader(bytes.NewReader(datos))
	if err != nil {
		return nil, err
	}
	tr := tar.NewReader(gz)
	for {
		h, err := tr.Next()
		if err != nil {
			return nil, errors.New("fpcalc no está en el paquete")
		}
		if filepath.Base(h.Name) == nombre {
			return io.ReadAll(io.LimitReader(tr, 20<<20))
		}
	}
}

// Huella es lo que entrega fpcalc.
type Huella struct {
	Duracion float64 `json:"duration"`
	Huella   string  `json:"fingerprint"`
}

// CalcularHuella corre fpcalc sobre el archivo.
func CalcularHuella(ctx context.Context, fpcalc, ruta string) (*Huella, error) {
	ctx, cancelar := context.WithTimeout(ctx, 60*time.Second)
	defer cancelar()
	cmd := exec.CommandContext(ctx, fpcalc, "-json", ruta)
	ocultarVentana(cmd)
	var salida, errores bytes.Buffer
	cmd.Stdout, cmd.Stderr = &salida, &errores
	if err := cmd.Run(); err != nil {
		msg := strings.TrimSpace(errores.String())
		if msg == "" {
			msg = err.Error()
		}
		return nil, errors.New(msg)
	}
	var h Huella
	if err := json.Unmarshal(salida.Bytes(), &h); err != nil || h.Huella == "" {
		return nil, errors.New("fpcalc no entregó una huella")
	}
	return &h, nil
}

// ErrClaveAcoustID: la clave guardada no sirve.
var ErrClaveAcoustID = errors.New("la clave de AcoustID no es válida (revísala en Ajustes)")

// grabacionAcoustID: una grabación reconocida y en qué ediciones (releases) aparece.
type grabacionAcoustID struct {
	ID        string
	Puntaje   int // 0–100
	Ediciones []string
}

var (
	muAcoustID     sync.Mutex
	ultimoAcoustID time.Time
)

// buscarHuella consulta AcoustID (máximo 3 consultas por segundo).
func (b *Buscador) buscarHuella(ctx context.Context, h *Huella) ([]grabacionAcoustID, error) {
	muAcoustID.Lock()
	if espera := 340*time.Millisecond - time.Since(ultimoAcoustID); espera > 0 {
		time.Sleep(espera)
	}
	ultimoAcoustID = time.Now()
	muAcoustID.Unlock()

	form := url.Values{}
	form.Set("client", b.ClaveAcoustID)
	form.Set("format", "json")
	form.Set("meta", "recordingids releaseids")
	form.Set("duration", strconv.Itoa(int(h.Duracion)))
	form.Set("fingerprint", h.Huella)
	req, _ := http.NewRequestWithContext(ctx, "POST", URLAcoustID, strings.NewReader(form.Encode()))
	req.Header.Set("Content-Type", "application/x-www-form-urlencoded")
	req.Header.Set("User-Agent", AgenteUsuario)
	resp, err := clienteHTTP.Do(req)
	if err != nil {
		return nil, errors.New("no se pudo conectar con AcoustID (¿hay internet?)")
	}
	defer resp.Body.Close()
	var r struct {
		Status string `json:"status"`
		Error  struct {
			Code    int    `json:"code"`
			Message string `json:"message"`
		} `json:"error"`
		Results []struct {
			Score      float64 `json:"score"`
			Recordings []struct {
				ID       string `json:"id"`
				Releases []struct {
					ID string `json:"id"`
				} `json:"releases"`
			} `json:"recordings"`
		} `json:"results"`
	}
	if err := json.NewDecoder(io.LimitReader(resp.Body, 4<<20)).Decode(&r); err != nil {
		return nil, fmt.Errorf("respuesta de AcoustID no válida (%d)", resp.StatusCode)
	}
	if r.Status != "ok" {
		if r.Error.Code == 4 {
			return nil, ErrClaveAcoustID
		}
		return nil, fmt.Errorf("AcoustID: %s", r.Error.Message)
	}
	var lista []grabacionAcoustID
	vistas := map[string]bool{}
	for _, res := range r.Results {
		for _, g := range res.Recordings {
			if vistas[g.ID] {
				continue
			}
			vistas[g.ID] = true
			ga := grabacionAcoustID{ID: g.ID, Puntaje: int(res.Score*100 + 0.5)}
			for _, e := range g.Releases {
				ga.Ediciones = append(ga.Ediciones, e.ID)
			}
			lista = append(lista, ga)
		}
	}
	return lista, nil
}
