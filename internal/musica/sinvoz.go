package musica

// Quitar la voz con IA (karaoke, 0.6.5). La separación corre en la interfaz
// (js/separar-voz.js, WebGPU); aquí se descargan las piezas (internal/sinvoz),
// se sirven a la interfaz y se guarda la pista sin voz de cada canción en
// <datos>/karaoke/<id>.flac, para no volver a calcularla.

import (
	"context"
	"errors"
	"io"
	"net/http"
	"os"
	"path/filepath"
	"slices"
	"strconv"
	"sync"
	"time"

	"github.com/DrazerCode/Mart-n.exe/internal/sinvoz"
	"github.com/wailsapp/wails/v3/pkg/application"
)

// EventoSeparador avisa cómo va la descarga de la IA.
const EventoSeparador = "musica:separador"

// EstadoSeparador: si la IA está lista o descargándose.
type EstadoSeparador struct {
	Listo       bool   `json:"listo"`
	Descargando bool   `json:"descargando"`
	Hecho       int64  `json:"hecho"`
	Total       int64  `json:"total"`
	Problema    string `json:"problema"`
}

type preparador struct {
	mu     sync.Mutex
	estado EstadoSeparador
}

var emitirSeparador = func(e EstadoSeparador) {
	if app := application.Get(); app != nil {
		app.Event.Emit(EventoSeparador, e)
	}
}

func (s *Servicio) carpetaIA() string { return filepath.Join(s.carpetaDatos, "herramientas", "demucs") }

func (s *Servicio) rutaSinVoz(id int64) string {
	return filepath.Join(s.carpetaDatos, "karaoke", strconv.FormatInt(id, 10)+".flac")
}

// EstadoSeparador: para saber si hay que descargar antes de separar.
func (s *Servicio) EstadoSeparador() EstadoSeparador {
	s.separador.mu.Lock()
	e := s.separador.estado
	s.separador.mu.Unlock()
	e.Listo = sinvoz.Listo(s.carpetaIA())
	return e
}

// PrepararSeparador descarga la IA en segundo plano (si falta) y avisa con EventoSeparador.
func (s *Servicio) PrepararSeparador() EstadoSeparador {
	p := &s.separador
	p.mu.Lock()
	if p.estado.Descargando || sinvoz.Listo(s.carpetaIA()) {
		p.mu.Unlock()
		return s.EstadoSeparador()
	}
	p.estado = EstadoSeparador{Descargando: true}
	p.mu.Unlock()
	ctx := s.ctx
	if ctx == nil {
		ctx = context.Background()
	}
	go func() {
		err := sinvoz.Preparar(ctx, s.carpetaIA(), func(hecho, total int64) {
			p.mu.Lock()
			p.estado.Hecho, p.estado.Total = hecho, total
			p.mu.Unlock()
			emitirSeparador(s.EstadoSeparador())
		})
		p.mu.Lock()
		p.estado.Descargando = false
		if err != nil {
			p.estado.Problema = err.Error()
		}
		p.mu.Unlock()
		emitirSeparador(s.EstadoSeparador())
	}()
	return s.EstadoSeparador()
}

// TieneSinVoz: si la canción ya tiene su pista sin voz (y el archivo no cambió después).
func (s *Servicio) TieneSinVoz(id int64) bool {
	st, err := os.Stat(s.rutaSinVoz(id))
	if err != nil {
		return false
	}
	ruta, err := s.bib.RutaCancion(id)
	if err != nil {
		return false
	}
	orig, err := os.Stat(ruta)
	return err == nil && !orig.ModTime().After(st.ModTime())
}

func (s *Servicio) servirIA(w http.ResponseWriter, r *http.Request, nombre string) {
	if !slices.Contains(sinvoz.Archivos(), nombre) {
		http.NotFound(w, r)
		return
	}
	switch filepath.Ext(nombre) {
	case ".mjs":
		w.Header().Set("Content-Type", "text/javascript")
	case ".wasm":
		w.Header().Set("Content-Type", "application/wasm")
	default:
		w.Header().Set("Content-Type", "application/octet-stream")
	}
	http.ServeFile(w, r, filepath.Join(s.carpetaIA(), nombre))
}

// servirSinVoz: GET entrega la pista; POST la guarda (16 bits estéreo 44,1 kHz, intercalado).
func (s *Servicio) servirSinVoz(w http.ResponseWriter, r *http.Request, crudo string) {
	id, err := strconv.ParseInt(crudo, 10, 64)
	if err != nil {
		http.NotFound(w, r)
		return
	}
	if r.Method == http.MethodPost {
		pcm, err := io.ReadAll(io.LimitReader(r.Body, 400<<20))
		if err == nil {
			err = sinvoz.GuardarFLAC(s.rutaSinVoz(id), pcm)
		}
		if err != nil {
			http.Error(w, err.Error(), http.StatusBadRequest)
			return
		}
		w.WriteHeader(http.StatusNoContent)
		return
	}
	if !s.TieneSinVoz(id) {
		http.NotFound(w, r)
		return
	}
	w.Header().Set("Content-Type", "audio/flac")
	ahora := time.Now()
	os.Chtimes(s.rutaSinVoz(id), ahora, ahora) // usada ahora: las 24 horas corren desde aquí
	http.ServeFile(w, r, s.rutaSinVoz(id))
}

// DuracionSinVoz: una pista sin voz se borra sola si no se usa en este tiempo (pedido de Martin).
const DuracionSinVoz = 24 * time.Hour

// limpiarSinVoz borra las pistas sin voz que no se usan hace más de DuracionSinVoz.
func (s *Servicio) limpiarSinVoz() int {
	dir := filepath.Join(s.carpetaDatos, "karaoke")
	entradas, _ := os.ReadDir(dir)
	borradas := 0
	for _, e := range entradas {
		info, err := e.Info()
		if err != nil || e.IsDir() || time.Since(info.ModTime()) < DuracionSinVoz {
			continue
		}
		if os.Remove(filepath.Join(dir, e.Name())) == nil {
			borradas++
		}
	}
	return borradas
}

// vigilarSinVoz limpia al iniciar y luego cada hora.
func (s *Servicio) vigilarSinVoz(ctx context.Context) {
	s.limpiarSinVoz()
	t := time.NewTicker(time.Hour)
	defer t.Stop()
	for {
		select {
		case <-ctx.Done():
			return
		case <-t.C:
			s.limpiarSinVoz()
		}
	}
}

// EspacioKaraoke: cuánto ocupan las pistas sin voz guardadas y la IA descargada.
type EspacioKaraoke struct {
	Pistas      int   `json:"pistas"`
	BytesPistas int64 `json:"bytesPistas"`
	BytesIA     int64 `json:"bytesIA"`
}

func tamanoCarpeta(dir, ext string) (n int, total int64) {
	entradas, _ := os.ReadDir(dir)
	for _, e := range entradas {
		if e.IsDir() || (ext != "" && filepath.Ext(e.Name()) != ext) {
			continue
		}
		if info, err := e.Info(); err == nil {
			n++
			total += info.Size()
		}
	}
	return n, total
}

func (s *Servicio) EspacioKaraoke() EspacioKaraoke {
	n, b := tamanoCarpeta(filepath.Join(s.carpetaDatos, "karaoke"), ".flac")
	_, ia := tamanoCarpeta(s.carpetaIA(), "")
	return EspacioKaraoke{Pistas: n, BytesPistas: b, BytesIA: ia}
}

// BorrarPistasSinVoz libera el espacio de las pistas sin voz (se vuelven a calcular si se piden).
func (s *Servicio) BorrarPistasSinVoz() (EspacioKaraoke, error) {
	err := os.RemoveAll(filepath.Join(s.carpetaDatos, "karaoke"))
	return s.EspacioKaraoke(), err
}

// BorrarIA quita también la IA descargada (~215 MB); se vuelve a descargar si se usa.
func (s *Servicio) BorrarIA() (EspacioKaraoke, error) {
	s.separador.mu.Lock()
	ocupada := s.separador.estado.Descargando
	s.separador.mu.Unlock()
	if ocupada {
		return s.EspacioKaraoke(), errors.New("la IA se está descargando")
	}
	err := os.RemoveAll(s.carpetaIA())
	return s.EspacioKaraoke(), err
}
