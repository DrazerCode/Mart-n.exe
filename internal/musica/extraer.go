package musica

// «Agregar audio» (0.10.6): de un enlace de YouTube o de un video del PC a la Colección. Lo que baja
// y convierte está en internal/extraer; aquí se le ponen las etiquetas y se guarda ordenado.

import (
	"context"
	"encoding/base64"
	"errors"
	"os"
	"path/filepath"
	"strings"
	"sync"
	"time"

	"github.com/DrazerCode/Mart-n.exe/internal/extraer"
	"github.com/DrazerCode/Mart-n.exe/internal/metadatos"
	"github.com/wailsapp/wails/v3/pkg/application"
)

// EventoExtraccion avisa cómo va.
const EventoExtraccion = "musica:extraccion"

// EstadoExtraccion: Fase es "" (libre), herramientas, mirando, bajando, convirtiendo o guardando.
type EstadoExtraccion struct {
	Listo  bool    `json:"listo"` // las herramientas ya están
	Fase   string  `json:"fase"`
	Avance float64 `json:"avance"` // 0 a 1
}

// AudioNuevo: lo que se propone y, corregido por Martin, lo que se agrega. Lleva Enlace o Ruta.
type AudioNuevo struct {
	Enlace     string `json:"enlace"`
	Ruta       string `json:"ruta"`
	Titulo     string `json:"titulo"`
	Artista    string `json:"artista"`
	Disco      string `json:"disco"`
	Anio       int    `json:"anio"`
	DuracionMs int64  `json:"duracionMs"`
	Portada    string `json:"portada"` // data URL, para mostrarla
}

type extractor struct {
	mu       sync.Mutex
	estado   EstadoExtraccion
	cancelar context.CancelFunc
	avisado  time.Time
	video    string // el último que se miró, con su portada
	portada  []byte
}

var emitirExtraccion = func(e EstadoExtraccion) {
	if app := application.Get(); app != nil {
		app.Event.Emit(EventoExtraccion, e)
	}
}

var errCancelado = errors.New("cancelado")

func (s *Servicio) carpetaExtractor() string {
	return filepath.Join(s.carpetaDatos, "herramientas", "extractor")
}

func (s *Servicio) EstadoExtraccion() EstadoExtraccion {
	s.extraccion.mu.Lock()
	e := s.extraccion.estado
	s.extraccion.mu.Unlock()
	e.Listo = extraer.Listo(s.carpetaExtractor())
	return e
}

func (s *Servicio) faseExtraccion(fase string, avance float64) {
	x := &s.extraccion
	x.mu.Lock()
	callar := fase == x.estado.Fase && avance < 1 && time.Since(x.avisado) < 200*time.Millisecond
	x.estado.Fase, x.estado.Avance = fase, avance
	if !callar {
		x.avisado = time.Now()
	}
	x.mu.Unlock()
	if !callar {
		emitirExtraccion(s.EstadoExtraccion())
	}
}

// extrayendo corre una sola tarea a la vez, que CancelarAudio puede cortar.
func (s *Servicio) extrayendo(f func(ctx context.Context) error) error {
	x := &s.extraccion
	x.mu.Lock()
	if x.cancelar != nil {
		x.mu.Unlock()
		return errors.New("ya se está agregando otro audio")
	}
	base := s.ctx
	if base == nil {
		base = context.Background()
	}
	ctx, cancelar := context.WithCancel(base)
	x.cancelar = cancelar
	x.mu.Unlock()
	defer func() {
		cancelar()
		x.mu.Lock()
		x.cancelar = nil
		x.mu.Unlock()
		s.faseExtraccion("", 0)
	}()
	err := f(ctx)
	if ctx.Err() != nil && err != nil {
		return errCancelado
	}
	return err
}

func (s *Servicio) CancelarAudio() {
	s.extraccion.mu.Lock()
	defer s.extraccion.mu.Unlock()
	if s.extraccion.cancelar != nil {
		s.extraccion.cancelar()
	}
}

func (s *Servicio) avanceHerramientas(hecho, total int64) {
	if total > 0 {
		s.faseExtraccion("herramientas", float64(hecho)/float64(total))
	}
}

func (s *Servicio) prepararExtractor(ctx context.Context) error {
	return extraer.Preparar(ctx, s.carpetaExtractor(), s.avanceHerramientas)
}

// conYtdlp: si falla por algo que no es del video, busca un yt-dlp más nuevo y prueba otra vez.
func (s *Servicio) conYtdlp(ctx context.Context, f func() error) error {
	err := f()
	var delVideo extraer.ErrVideo
	if err == nil || ctx.Err() != nil || errors.As(err, &delVideo) || !extraer.Renovar(ctx, s.carpetaExtractor(), s.avanceHerramientas) {
		return err
	}
	return f()
}

// PrepararExtractor baja las herramientas la primera vez.
func (s *Servicio) PrepararExtractor() error {
	return s.extrayendo(func(ctx context.Context) error {
		s.faseExtraccion("herramientas", 0)
		return s.prepararExtractor(ctx)
	})
}

// MirarEnlace propone los datos de un video de YouTube, sin bajarlo.
func (s *Servicio) MirarEnlace(enlace string) (a AudioNuevo, err error) {
	id, err := extraer.Video(enlace)
	if err != nil {
		return a, err
	}
	if err := s.bib.PuedeAgregar(); err != nil {
		return a, err
	}
	err = s.extrayendo(func(ctx context.Context) error {
		s.faseExtraccion("mirando", 0)
		if err := s.prepararExtractor(ctx); err != nil {
			return err
		}
		s.faseExtraccion("mirando", 0)
		var i extraer.Info
		if err := s.conYtdlp(ctx, func() (err error) { i, err = extraer.Mirar(ctx, s.carpetaExtractor(), id); return }); err != nil {
			return err
		}
		a = AudioNuevo{Enlace: enlace, Titulo: i.Titulo, Artista: i.Artista, Disco: i.Disco, Anio: i.Anio, DuracionMs: i.DuracionMs}
		p := extraer.Portada(ctx, id)
		if p != nil {
			a.Portada = "data:image/jpeg;base64," + base64.StdEncoding.EncodeToString(p)
		}
		s.extraccion.mu.Lock()
		s.extraccion.video, s.extraccion.portada = id, p
		s.extraccion.mu.Unlock()
		return nil
	})
	return a, err
}

// ElegirVideo abre el diálogo para elegir un video o audio del PC. Vacío si se canceló.
func (s *Servicio) ElegirVideo() (AudioNuevo, error) {
	if err := s.bib.PuedeAgregar(); err != nil {
		return AudioNuevo{}, err
	}
	ruta, err := application.Get().Dialog.OpenFile().
		SetTitle("Elige un video").
		CanChooseFiles(true).
		AddFilter("Video o audio", "*.mp4;*.mkv;*.mov;*.webm;*.avi;*.m4v;*.wmv;*.mpg;*.mpeg;*.3gp;*.ts;*.m4a;*.aac;*.opus;*.ogg;*.wav;*.wma").
		PromptForSingleSelection()
	if err != nil || ruta == "" {
		return AudioNuevo{}, nil
	}
	return s.mirarVideo(ruta)
}

func (s *Servicio) mirarVideo(ruta string) (a AudioNuevo, err error) {
	err = s.extrayendo(func(ctx context.Context) error {
		s.faseExtraccion("mirando", 0)
		ms, err := extraer.MirarArchivo(ctx, s.carpetaExtractor(), ruta)
		artista, titulo := extraer.DelTitulo(strings.TrimSuffix(filepath.Base(ruta), filepath.Ext(ruta)), "")
		a = AudioNuevo{Ruta: ruta, Titulo: titulo, Artista: artista, DuracionMs: ms}
		return err
	})
	return a, err
}

// AgregarAudio saca el audio, le pone las etiquetas y lo guarda en la Colección. Devuelve la canción.
func (s *Servicio) AgregarAudio(a AudioNuevo) (id int64, err error) {
	if strings.TrimSpace(a.Titulo) == "" {
		return 0, errors.New("falta el título")
	}
	if err := s.bib.PuedeAgregar(); err != nil {
		return 0, err
	}
	err = s.extrayendo(func(ctx context.Context) error {
		dir, err := os.MkdirTemp("", "audio-*")
		if err != nil {
			return err
		}
		defer os.RemoveAll(dir)
		entrada, portada := a.Ruta, []byte(nil)
		if a.Ruta == "" {
			video, err := extraer.Video(a.Enlace)
			if err != nil {
				return err
			}
			s.faseExtraccion("bajando", 0)
			err = s.conYtdlp(ctx, func() (err error) {
				entrada, err = extraer.Bajar(ctx, s.carpetaExtractor(), video, dir, func(v float64) { s.faseExtraccion("bajando", v) })
				return
			})
			if err != nil {
				return err
			}
			s.extraccion.mu.Lock()
			if s.extraccion.video == video {
				portada = s.extraccion.portada
			}
			s.extraccion.mu.Unlock()
		}
		s.faseExtraccion("convirtiendo", 0)
		mp3 := filepath.Join(dir, "listo.mp3")
		if err := extraer.AMP3(ctx, s.carpetaExtractor(), entrada, mp3, a.DuracionMs, func(v float64) { s.faseExtraccion("convirtiendo", v) }); err != nil {
			return err
		}
		s.faseExtraccion("guardando", 1)
		id, err = s.guardarAudio(mp3, a, portada)
		return err
	})
	if err == nil {
		s.avisarCambio()
	}
	return id, err
}

func (s *Servicio) guardarAudio(mp3 string, a AudioNuevo, portada []byte) (int64, error) {
	o := func(v, si string) string {
		if v = strings.TrimSpace(v); v != "" {
			return v
		}
		return si
	}
	artista := o(a.Artista, "Artista desconocido")
	e := metadatos.Etiquetas{Titulo: a.Titulo, Artista: artista, ArtistaDisco: artista, Disco: o(a.Disco, "Sin disco"), Anio: a.Anio}
	if len(portada) > 0 {
		if p, _, _, err := metadatos.PrepararPortada(portada); err == nil {
			portada = p
		}
	}
	if err := metadatos.Escribir(mp3, e, portada); err != nil {
		return 0, err
	}
	return s.bib.AgregarArchivo(mp3)
}
