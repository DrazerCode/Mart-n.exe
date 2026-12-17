// Paquete musica: conecta la biblioteca (internal/biblioteca) con la interfaz.
// Todo método público de Servicio se puede llamar desde JavaScript como
// llamar("musica.Servicio.<Método>", ...).
package musica

import (
	"context"
	"errors"
	"net/http"
	"strconv"
	"strings"
	"time"

	"github.com/DrazerCode/Mart-n.exe/internal/biblioteca"
	"github.com/wailsapp/wails/v3/pkg/application"
)

// Eventos que la interfaz puede escuchar.
const (
	EventoProgreso = "musica:progreso" // mientras se leen archivos: {leidos, total}
	EventoCambio   = "musica:cambio"   // la colección cambió: {canciones, discos, artistas}
)

type Servicio struct {
	carpetaDatos string
	bib          *biblioteca.Biblioteca
	cancelar     context.CancelFunc
}

func NuevoServicio(carpetaDatos string) *Servicio {
	return &Servicio{carpetaDatos: carpetaDatos}
}

// ServiceStartup lo llama Wails al abrir la app: abre la base y empieza a vigilar las carpetas.
func (s *Servicio) ServiceStartup(ctx context.Context, _ application.ServiceOptions) error {
	bib, err := biblioteca.Abrir(s.carpetaDatos)
	if err != nil {
		return err
	}
	s.bib = bib
	ctx, s.cancelar = context.WithCancel(ctx)
	go func() {
		s.Releer() // al abrir: leer lo que cambió mientras la app estaba cerrada
		bib.Vigilar(ctx, func(biblioteca.Resultado) { s.avisarCambio() })
	}()
	return nil
}

// ServiceShutdown lo llama Wails al cerrar.
func (s *Servicio) ServiceShutdown() error {
	if s.cancelar != nil {
		s.cancelar()
	}
	if s.bib != nil {
		return s.bib.Cerrar()
	}
	return nil
}

func (s *Servicio) avisarCambio() {
	if r, err := s.bib.Resumen(); err == nil {
		application.Get().Event.Emit(EventoCambio, r)
	}
}

func (s *Servicio) avisarProgreso(p biblioteca.Progreso) {
	application.Get().Event.Emit(EventoProgreso, p)
}

// ---------- Métodos para la interfaz ----------

func (s *Servicio) Resumen() (biblioteca.Resumen, error) { return s.bib.Resumen() }

// Inicio: lo que muestra la página de inicio de Música.
func (s *Servicio) Inicio() (biblioteca.Inicio, error) { return s.bib.Inicio(time.Now()) }

// Historial: las últimas 100 canciones escuchadas (más de la mitad), la más reciente primero.
func (s *Servicio) Historial() ([]biblioteca.Escuchada, error) { return s.bib.Historial(100) }

func (s *Servicio) Carpetas() ([]biblioteca.Carpeta, error) { return s.bib.Carpetas() }

// AgregarCarpeta abre el diálogo de Windows para elegir una carpeta, la agrega y la lee.
// Devuelve false si se canceló el diálogo.
func (s *Servicio) AgregarCarpeta() (bool, error) {
	ruta, err := application.Get().Dialog.OpenFile().
		SetTitle("Elige una carpeta de música").
		CanChooseDirectories(true).
		CanChooseFiles(false).
		PromptForSingleSelection()
	if err != nil || ruta == "" {
		return false, nil
	}
	id, err := s.bib.AgregarCarpeta(ruta)
	if errors.Is(err, biblioteca.ErrCarpetaRepetida) {
		return false, errors.New("Esa carpeta ya está en la colección.")
	} else if err != nil {
		return false, err
	}
	_, err = s.bib.LeerCarpeta(id, s.avisarProgreso)
	s.avisarCambio()
	return true, err
}

func (s *Servicio) QuitarCarpeta(id int64) error {
	err := s.bib.QuitarCarpeta(id)
	s.avisarCambio()
	return err
}

// Releer vuelve a leer todas las carpetas conectadas (solo lo que cambió).
func (s *Servicio) Releer() (biblioteca.Resultado, error) {
	res, err := s.bib.Leer(s.avisarProgreso)
	s.avisarCambio()
	return res, err
}

func (s *Servicio) Discos() ([]biblioteca.Disco, error) { return s.bib.Discos() }

func (s *Servicio) Canciones(disco int64) ([]biblioteca.Cancion, error) {
	return s.bib.Canciones(disco)
}

func (s *Servicio) TodasLasCanciones() ([]biblioteca.Cancion, error) {
	return s.bib.TodasLasCanciones()
}

func (s *Servicio) BuscarDiscos(texto string) ([]int64, error) { return s.bib.BuscarDiscos(texto) }

func (s *Servicio) RegistrarEscucha(cancion int64) error { return s.bib.RegistrarEscucha(cancion) }

// ---------- Archivos para la interfaz ----------

// ServeHTTP entrega portadas y audio (main.go lo monta en /medios):
//
//	/medios/portada/<huella>/300   miniatura de 300 px (también 600)
//	/medios/audio/<id>             archivo de la canción (permite adelantar)
func (s *Servicio) ServeHTTP(w http.ResponseWriter, r *http.Request) {
	partes := strings.Split(strings.Trim(r.URL.Path, "/"), "/")
	for len(partes) > 0 && partes[0] != "portada" && partes[0] != "audio" {
		partes = partes[1:] // quitar el prefijo /medios si llega
	}
	switch {
	case len(partes) == 3 && partes[0] == "portada":
		lado, _ := strconv.Atoi(partes[2])
		if lado != 300 && lado != 600 {
			lado = 300
		}
		w.Header().Set("Cache-Control", "max-age=31536000, immutable") // la huella cambia si cambia la imagen
		http.ServeFile(w, r, s.bib.RutaPortada(limpiar(partes[1]), lado))
	case len(partes) == 2 && partes[0] == "audio":
		id, err := strconv.ParseInt(partes[1], 10, 64)
		if err != nil {
			http.NotFound(w, r)
			return
		}
		ruta, err := s.bib.RutaCancion(id)
		if err != nil {
			http.Error(w, err.Error(), http.StatusNotFound)
			return
		}
		http.ServeFile(w, r, ruta)
	default:
		http.NotFound(w, r)
	}
}

// limpiar deja solo caracteres hexadecimales (evita rutas como "../../").
func limpiar(huella string) string {
	return strings.Map(func(r rune) rune {
		if strings.ContainsRune("0123456789abcdef", r) {
			return r
		}
		return -1
	}, huella)
}
