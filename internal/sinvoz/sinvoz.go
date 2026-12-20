// Package sinvoz: lo que necesita el karaoke para quitar la voz con IA (v0.7, 0.6.5).
//
// La separación la hace la interfaz (WebView2) con ONNX Runtime Web y el modelo
// HTDemucs de Meta (vía el proyecto libre «demucs-web»), usando la tarjeta de video
// (WebGPU). Aquí está lo de Go, que no depende de Wails:
//   - Preparar: descarga una sola vez ONNX Runtime Web (del registro de npm) y el
//     modelo (de Hugging Face, fijado a una versión), comprobando su SHA-256.
//   - GuardarFLAC: guarda la pista sin voz que calcula la interfaz, en FLAC.
package sinvoz

import (
	"archive/tar"
	"compress/gzip"
	"context"
	"crypto/sha256"
	"encoding/binary"
	"encoding/hex"
	"errors"
	"fmt"
	"io"
	"net/http"
	"os"
	"path/filepath"
	"sync"
	"time"

	"github.com/mewkiz/flac"
	"github.com/mewkiz/flac/frame"
	"github.com/mewkiz/flac/meta"
)

// Descargas fijadas a una versión (se pueden cambiar en las pruebas).
var (
	URLRuntime    = "https://registry.npmjs.org/onnxruntime-web/-/onnxruntime-web-1.31.1.tgz"
	SHA256Runtime = "bdccdb9fbb9ab537247c0c734e9b1d2b1b338b4f2a09faa58f0dc1cfa27c312c"
	URLModelo     = "https://huggingface.co/timcsy/demucs-web-onnx/resolve/92e33df61cfc9eb820272aaa62d2ef6dcf4d950d/htdemucs_embedded.onnx"
	SHA256Modelo  = "e5e425c17683f163a472462eb5f5a4ffcd11c31858d57fbd0833b012d8b88077"
	AgenteUsuario = "ColeccionMusical/0.6 ( desktop music organizer )"
)

// Modelo: nombre del archivo del modelo dentro de la carpeta.
const Modelo = "htdemucs_embedded.onnx"

// Del paquete de ONNX Runtime Web solo hacen falta estos (versión WebGPU + respaldo WASM).
var delRuntime = []string{"ort.webgpu.bundle.min.mjs", "ort-wasm-simd-threaded.asyncify.mjs", "ort-wasm-simd-threaded.asyncify.wasm"}

// Archivos que la interfaz puede pedir (/medios/ia/<nombre>).
func Archivos() []string { return append(append([]string{}, delRuntime...), Modelo) }

// Listo dice si ya está todo descargado en la carpeta.
func Listo(carpeta string) bool {
	for _, n := range Archivos() {
		if st, err := os.Stat(filepath.Join(carpeta, n)); err != nil || st.Size() == 0 {
			return false
		}
	}
	return true
}

var mu sync.Mutex

// Preparar descarga lo que falte. avance(hecho, total) informa los bytes del modelo.
func Preparar(ctx context.Context, carpeta string, avance func(hecho, total int64)) error {
	mu.Lock()
	defer mu.Unlock()
	if Listo(carpeta) {
		return nil
	}
	if err := os.MkdirAll(carpeta, 0o755); err != nil {
		return err
	}
	ctx, cancelar := context.WithTimeout(ctx, 30*time.Minute)
	defer cancelar()
	// 1. ONNX Runtime Web (~35 MB).
	if _, err := os.Stat(filepath.Join(carpeta, delRuntime[2])); err != nil {
		tgz := filepath.Join(carpeta, "runtime.tgz.tmp")
		defer os.Remove(tgz)
		if err := bajar(ctx, URLRuntime, SHA256Runtime, tgz, nil); err != nil {
			return fmt.Errorf("no se pudo descargar ONNX Runtime: %w", err)
		}
		if err := extraer(tgz, carpeta); err != nil {
			return err
		}
	}
	// 2. El modelo (~180 MB).
	if st, err := os.Stat(filepath.Join(carpeta, Modelo)); err != nil || st.Size() == 0 {
		if err := bajar(ctx, URLModelo, SHA256Modelo, filepath.Join(carpeta, Modelo), avance); err != nil {
			return fmt.Errorf("no se pudo descargar el modelo: %w", err)
		}
	}
	return nil
}

// bajar guarda u en destino comprobando su SHA-256 (si no calza, no queda nada).
func bajar(ctx context.Context, u, suma, destino string, avance func(hecho, total int64)) error {
	req, err := http.NewRequestWithContext(ctx, "GET", u, nil)
	if err != nil {
		return err
	}
	req.Header.Set("User-Agent", AgenteUsuario)
	resp, err := http.DefaultClient.Do(req)
	if err != nil {
		return err
	}
	defer resp.Body.Close()
	if resp.StatusCode != 200 {
		return fmt.Errorf("respuesta %d", resp.StatusCode)
	}
	tmp := destino + ".parcial"
	f, err := os.Create(tmp)
	if err != nil {
		return err
	}
	h := sha256.New()
	var r io.Reader = resp.Body
	if avance != nil {
		r = &contador{r: resp.Body, total: resp.ContentLength, avance: avance}
	}
	_, err = io.Copy(io.MultiWriter(f, h), r)
	f.Close()
	if err != nil {
		os.Remove(tmp)
		return err
	}
	if hex.EncodeToString(h.Sum(nil)) != suma {
		os.Remove(tmp)
		return errors.New("el archivo descargado no coincide con la versión oficial")
	}
	return os.Rename(tmp, destino)
}

type contador struct {
	r      io.Reader
	hecho  int64
	total  int64
	ultimo time.Time
	avance func(int64, int64)
}

func (c *contador) Read(p []byte) (int, error) {
	n, err := c.r.Read(p)
	c.hecho += int64(n)
	if time.Since(c.ultimo) > 300*time.Millisecond || err != nil {
		c.ultimo = time.Now()
		c.avance(c.hecho, c.total)
	}
	return n, err
}

// extraer saca del .tgz de npm solo los archivos de delRuntime (de package/dist/).
func extraer(tgz, carpeta string) error {
	f, err := os.Open(tgz)
	if err != nil {
		return err
	}
	defer f.Close()
	gz, err := gzip.NewReader(f)
	if err != nil {
		return err
	}
	tr := tar.NewReader(gz)
	quiero := map[string]bool{}
	for _, n := range delRuntime {
		quiero["package/dist/"+n] = true
	}
	hallados := 0
	for {
		h, err := tr.Next()
		if err == io.EOF {
			break
		}
		if err != nil {
			return err
		}
		if !quiero[h.Name] {
			continue
		}
		destino := filepath.Join(carpeta, filepath.Base(h.Name))
		out, err := os.Create(destino + ".parcial")
		if err != nil {
			return err
		}
		_, err = io.Copy(out, tr)
		out.Close()
		if err != nil {
			return err
		}
		if err := os.Rename(destino+".parcial", destino); err != nil {
			return err
		}
		hallados++
	}
	if hallados != len(delRuntime) {
		return errors.New("al paquete de ONNX Runtime le faltan archivos")
	}
	return nil
}

// GuardarFLAC guarda audio de 16 bits estéreo a 44,1 kHz (little endian, intercalado) como FLAC.
func GuardarFLAC(ruta string, pcm []byte) error {
	if len(pcm)%4 != 0 || len(pcm) == 0 {
		return errors.New("audio incompleto")
	}
	if err := os.MkdirAll(filepath.Dir(ruta), 0o755); err != nil {
		return err
	}
	tmp := ruta + ".parcial"
	f, err := os.Create(tmp)
	if err != nil {
		return err
	}
	n := len(pcm) / 4
	const bloque = 4096
	info := &meta.StreamInfo{BlockSizeMin: bloque, BlockSizeMax: bloque, SampleRate: 44100, NChannels: 2, BitsPerSample: 16, NSamples: uint64(n)}
	enc, err := flac.NewEncoder(f, info)
	if err != nil {
		f.Close()
		os.Remove(tmp)
		return err
	}
	for ini := 0; ini < n; ini += bloque {
		fin := min(ini+bloque, n)
		izq := make([]int32, fin-ini)
		der := make([]int32, fin-ini)
		for i := ini; i < fin; i++ {
			izq[i-ini] = int32(int16(binary.LittleEndian.Uint16(pcm[4*i:])))
			der[i-ini] = int32(int16(binary.LittleEndian.Uint16(pcm[4*i+2:])))
		}
		fr := &frame.Frame{
			Header: frame.Header{HasFixedBlockSize: true, BlockSize: uint16(fin - ini), SampleRate: 44100,
				Channels: frame.ChannelsLR, BitsPerSample: 16},
			Subframes: []*frame.Subframe{
				{SubHeader: frame.SubHeader{Pred: frame.PredVerbatim}, Samples: izq, NSamples: fin - ini},
				{SubHeader: frame.SubHeader{Pred: frame.PredVerbatim}, Samples: der, NSamples: fin - ini},
			},
		}
		if err := enc.WriteFrame(fr); err != nil {
			enc.Close()
			os.Remove(tmp)
			return err
		}
	}
	if err := enc.Close(); err != nil {
		os.Remove(tmp)
		return err
	}
	return os.Rename(tmp, ruta)
}
