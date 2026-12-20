package musica

// Quitar la voz con IA (karaoke, 0.6.5). La separación corre en la interfaz
// (js/separar-voz.js, WebGPU); aquí se descargan las piezas (internal/sinvoz),
// se sirven a la interfaz y se guarda la pista sin voz de cada canción en
// <datos>/karaoke/<id>.flac, para no volver a calcularla.

import (
	"context"
	"io"
	"net/http"
	"os"
	"path/filepath"
	"slices"
	"strconv"
	"sync"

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
	http.ServeFile(w, r, s.rutaSinVoz(id))
}
