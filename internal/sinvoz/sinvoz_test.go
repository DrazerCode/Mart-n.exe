package sinvoz

import (
	"archive/tar"
	"bytes"
	"compress/gzip"
	"context"
	"crypto/sha256"
	"encoding/binary"
	"encoding/hex"
	"io"
	"math"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"testing"

	"github.com/mewkiz/flac"
)

func TestGuardarFLAC(t *testing.T) {
	n := 44100 + 123
	pcm := make([]byte, 4*n)
	for i := 0; i < n; i++ {
		binary.LittleEndian.PutUint16(pcm[4*i:], uint16(int16(8000*math.Sin(float64(i)/20))))
		binary.LittleEndian.PutUint16(pcm[4*i+2:], uint16(int16(-i%3000)))
	}
	ruta := filepath.Join(t.TempDir(), "k", "1.flac")
	if err := GuardarFLAC(ruta, pcm); err != nil {
		t.Fatal(err)
	}
	f, err := os.Open(ruta) // el Close() de mewkiz/flac no cierra el archivo
	if err != nil {
		t.Fatal(err)
	}
	defer f.Close()
	s, err := flac.New(f)
	if err != nil {
		t.Fatal(err)
	}
	i := 0
	for {
		fr, err := s.ParseNext()
		if err == io.EOF {
			break
		}
		if err != nil {
			t.Fatal(err)
		}
		for k := 0; k < int(fr.BlockSize); k++ {
			iz := int16(binary.LittleEndian.Uint16(pcm[4*i:]))
			de := int16(binary.LittleEndian.Uint16(pcm[4*i+2:]))
			if fr.Subframes[0].Samples[k] != int32(iz) || fr.Subframes[1].Samples[k] != int32(de) {
				t.Fatalf("muestra %d distinta", i)
			}
			i++
		}
	}
	if i != n {
		t.Fatalf("muestras: %d de %d", i, n)
	}
}

func suma(b []byte) string { s := sha256.Sum256(b); return hex.EncodeToString(s[:]) }

func TestPreparar(t *testing.T) {
	var tgz bytes.Buffer
	gz := gzip.NewWriter(&tgz)
	tw := tar.NewWriter(gz)
	for _, n := range append(delRuntime, "ort.min.js") {
		datos := []byte("// " + n)
		tw.WriteHeader(&tar.Header{Name: "package/dist/" + n, Mode: 0o644, Size: int64(len(datos))})
		tw.Write(datos)
	}
	tw.Close()
	gz.Close()
	modelo := bytes.Repeat([]byte("onnx"), 50000)
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		switch r.URL.Path {
		case "/ort.tgz":
			w.Write(tgz.Bytes())
		case "/modelo":
			w.Write(modelo)
		}
	}))
	defer srv.Close()
	viejo := [4]string{URLRuntime, SHA256Runtime, URLModelo, SHA256Modelo}
	defer func() { URLRuntime, SHA256Runtime, URLModelo, SHA256Modelo = viejo[0], viejo[1], viejo[2], viejo[3] }()
	URLRuntime, SHA256Runtime, URLModelo = srv.URL+"/ort.tgz", suma(tgz.Bytes()), srv.URL+"/modelo"
	SHA256Modelo = "0000" // no calza: no debe quedar nada
	dir := t.TempDir()
	if err := Preparar(context.Background(), dir, nil); err == nil || Listo(dir) {
		t.Fatal("con la suma mala no debía quedar listo")
	}
	if _, err := os.Stat(filepath.Join(dir, Modelo)); err == nil {
		t.Error("el modelo malo no debía quedar")
	}
	SHA256Modelo = suma(modelo)
	var visto int64
	if err := Preparar(context.Background(), dir, func(h, _ int64) { visto = h }); err != nil || !Listo(dir) {
		t.Fatalf("preparar: %v", err)
	}
	if visto != int64(len(modelo)) {
		t.Errorf("avance: %d", visto)
	}
	if _, err := os.Stat(filepath.Join(dir, "ort.min.js")); err == nil {
		t.Error("solo se sacan los archivos necesarios")
	}
}
