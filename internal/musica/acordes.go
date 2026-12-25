package musica

// Acordes desde el audio (v0.10, 0.9.4), en segundo plano: una canción a la vez, para que no se
// note. Primero van las que alguien está esperando (la que suena, la recién agregada al
// Cancionero) y después el resto, si «Detectar acordes solos» está encendido.

import (
	"context"
	"errors"
	"math"
	"net/url"
	"sync"
	"time"

	"github.com/DrazerCode/Mart-n.exe/internal/acordes"
	"github.com/DrazerCode/Mart-n.exe/internal/biblioteca"
	"github.com/wailsapp/wails/v3/pkg/application"
)

// EventoAcordes avisa el avance y cada canción lista: {activo, andando, hechas, total, cancion}.
const EventoAcordes = "musica:acordes"

type EstadoAcordes struct {
	Activo  bool  `json:"activo"`
	Andando bool  `json:"andando"`
	Hechas  int   `json:"hechas"`
	Total   int   `json:"total"`
	Cancion int64 `json:"cancion"` // la última que quedó lista
}

type detector struct {
	mu      sync.Mutex
	estado  EstadoAcordes
	otraVez bool
	primero []int64 // las que alguien está esperando

	// La última que se ubicó, ya escuchada: al corregir un acorde no hay que esperar de nuevo.
	muUbicar sync.Mutex
	ultima   int64
	oida     *acordes.Escuchada
}

var emitirAcordes = func(e EstadoAcordes) {
	if app := application.Get(); app != nil {
		app.Event.Emit(EventoAcordes, e)
	}
}

// pausaAcordes entre dos canciones: le da un respiro al equipo.
var pausaAcordes = 300 * time.Millisecond

// detectarAcordes echa a andar el trabajo, o le pide otra vuelta si ya está andando.
func (s *Servicio) detectarAcordes() {
	if s.ctx == nil {
		return
	}
	d := &s.acordes
	d.mu.Lock()
	defer d.mu.Unlock()
	if d.estado.Andando {
		d.otraVez = true
		return
	}
	if !s.bib.AcordesAutomaticosActivos() && len(d.primero) == 0 {
		return
	}
	d.estado = EstadoAcordes{Andando: true}
	go func() {
		for {
			s.vueltaAcordes(s.ctx)
			d.mu.Lock()
			seguir := (d.otraVez || len(d.primero) > 0) && s.ctx.Err() == nil
			d.otraVez = false
			d.estado.Andando = seguir
			d.mu.Unlock()
			if !seguir {
				emitirAcordes(s.EstadoAcordes())
				return
			}
		}
	}()
}

func (s *Servicio) vueltaAcordes(ctx context.Context) {
	d := &s.acordes
	var resto []int64
	if s.bib.AcordesAutomaticosActivos() {
		resto, _ = s.bib.CancionesSinAcordes()
	}
	d.mu.Lock()
	d.estado.Hechas, d.estado.Total = 0, len(resto)
	d.mu.Unlock()
	for ctx.Err() == nil {
		d.mu.Lock()
		var id int64
		esperada := len(d.primero) > 0
		if esperada {
			id, d.primero = d.primero[0], d.primero[1:]
		}
		d.mu.Unlock()
		if !esperada {
			if len(resto) == 0 || !s.bib.AcordesAutomaticosActivos() {
				return
			}
			id, resto = resto[0], resto[1:]
		}
		// Pudo quedar lista mientras tanto, por estar en las dos filas.
		listo, err := s.bib.AcordesDetectados(id)
		if err == nil && listo.Estado == 0 {
			err = s.bib.DetectarAcordes(id, func() bool { return ctx.Err() == nil })
		}
		if ctx.Err() != nil {
			return
		}
		d.mu.Lock()
		if !esperada {
			d.estado.Hechas++
		}
		if err == nil {
			d.estado.Cancion = id
		}
		d.mu.Unlock()
		emitirAcordes(s.EstadoAcordes())
		if !esperada {
			select {
			case <-ctx.Done():
			case <-time.After(pausaAcordes):
			}
		}
	}
}

// ---------- Lo que llama la interfaz ----------

// AcordesDe devuelve los acordes detectados de una canción. Si aún no se escucha (estado 0),
// la pone primera en la fila, y EventoAcordes avisa cuando está lista. pedida = Martin la
// necesita ahora; si no, solo se hace con la detección automática encendida.
func (s *Servicio) AcordesDe(cancion int64, pedida bool) (biblioteca.AcordesDetectados, error) {
	r, err := s.bib.AcordesDetectados(cancion)
	if err != nil || r.Estado != 0 || (!pedida && !s.bib.AcordesAutomaticosActivos()) {
		return r, err
	}
	d := &s.acordes
	d.mu.Lock()
	esta := false
	for _, id := range d.primero {
		esta = esta || id == cancion
	}
	if !esta {
		d.primero = append(d.primero, cancion)
	}
	d.mu.Unlock()
	s.detectarAcordes()
	return r, nil
}

func (s *Servicio) EstadoAcordes() EstadoAcordes {
	s.acordes.mu.Lock()
	e := s.acordes.estado
	s.acordes.mu.Unlock()
	e.Activo = s.bib.AcordesAutomaticosActivos()
	return e
}

// PonerAcordesAutomaticos enciende o apaga la detección en segundo plano.
func (s *Servicio) PonerAcordesAutomaticos(activo bool) error {
	if err := s.bib.PonerAcordesAutomaticos(activo); err != nil {
		return err
	}
	if activo {
		s.detectarAcordes()
	}
	emitirAcordes(s.EstadoAcordes())
	return nil
}

// Ubicados: el resultado de UbicarAcordes.
type Ubicados struct {
	Tono    int       `json:"tono"`    // semitonos (0 a 11) que hubo que subir la hoja para que calce
	Puntaje float64   `json:"puntaje"` // qué tan bien calza (0 = perfecto, más negativo = peor)
	Tiempos []float64 `json:"tiempos"` // segundo en que empieza cada acorde (−1 = no se encontró)
}

// UbicarAcordes busca en qué momento de la canción suena cada acorde de una hoja. Con
// buscarTono averigua antes si la hoja viene en otro tono. Tarda unos segundos la primera vez.
func (s *Servicio) UbicarAcordes(cancion int64, hoja []acordes.Buscado, buscarTono bool) (Ubicados, error) {
	d := &s.acordes
	d.muUbicar.Lock()
	defer d.muUbicar.Unlock()
	var u Ubicados
	if d.oida == nil || d.ultima != cancion {
		e, err := s.bib.EscucharCancion(cancion, func() bool { return s.ctx.Err() == nil })
		if err != nil {
			return u, err
		}
		d.oida, d.ultima = e, cancion
	}
	if buscarTono {
		u.Tono, _ = d.oida.Tono(hoja)
		hoja = append([]acordes.Buscado(nil), hoja...)
		for i := range hoja {
			hoja[i].Raiz = (hoja[i].Raiz + u.Tono) % 12
		}
	}
	u.Tiempos, u.Puntaje = d.oida.Ubicar(hoja)
	if math.IsInf(u.Puntaje, 0) {
		return u, errors.New("no hay acordes que ubicar")
	}
	return u, nil
}

// GuardarUbicacion guarda los tiempos de una hoja (JSON de la interfaz).
func (s *Servicio) GuardarUbicacion(hoja int64, ubicacion string) error {
	return s.bib.GuardarUbicacion(hoja, ubicacion)
}

// BuscarAcordesEnInternet abre el navegador con la búsqueda ya escrita. La app no baja los
// acordes: los sitios no lo permiten. Martin elige la página, copia y pega.
func (s *Servicio) BuscarAcordesEnInternet(que string) error {
	return application.Get().Browser.OpenURL("https://www.google.com/search?q=" + url.QueryEscape(que))
}
