// Paquete videojuegos: conecta el catálogo (internal/juegos) con la interfaz.
// Todo método público de Servicio se puede llamar desde JavaScript como
// llamar("videojuegos.Servicio.<Método>", ...).
package videojuegos

import (
	"errors"
	"os/exec"
	"sync"
	"time"

	"github.com/DrazerCode/Mart-n.exe/internal/juegos"
	"github.com/wailsapp/wails/v3/pkg/application"
)

// EventoFin: se cerró el emulador. Datos: Partida.
const EventoFin = "videojuegos:fin"

// Partida que acaba de terminar.
type Partida struct {
	Juego    int64  `json:"juego"`
	Segundos int64  `json:"segundos"`
	Problema string `json:"problema"` // el emulador se cerró con error al partir
}

type Servicio struct {
	carpetaDatos string

	mu       sync.Mutex
	cat      *juegos.Catalogo // se abre al usarlo por primera vez
	jugando  int64            // id del juego abierto (0 = ninguno)
	cerrando chan struct{}    // la app se cierra: anotar el tiempo y soltar
	partidas sync.WaitGroup
}

func NuevoServicio(carpetaDatos string) *Servicio {
	return &Servicio{carpetaDatos: carpetaDatos, cerrando: make(chan struct{})}
}

// catalogo abre la base la primera vez. Así no pesa al arrancar, y si algo falla solo falla
// Videojuegos, no la app entera.
func (s *Servicio) catalogo() (*juegos.Catalogo, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	if s.cat == nil {
		c, err := juegos.Abrir(s.carpetaDatos)
		if err != nil {
			return nil, err
		}
		s.cat = c
	}
	return s.cat, nil
}

// ServiceShutdown lo llama Wails al cerrar. El emulador sigue abierto; lo jugado queda anotado.
func (s *Servicio) ServiceShutdown() error {
	close(s.cerrando)
	s.partidas.Wait()
	s.mu.Lock()
	defer s.mu.Unlock()
	if s.cat != nil {
		return s.cat.Cerrar()
	}
	return nil
}

func (s *Servicio) Juegos() ([]juegos.Juego, error) {
	c, err := s.catalogo()
	if err != nil {
		return nil, err
	}
	return c.Juegos()
}

func (s *Servicio) Carpetas() ([]juegos.Carpeta, error) {
	c, err := s.catalogo()
	if err != nil {
		return nil, err
	}
	return c.Carpetas()
}

// AgregarCarpeta abre el diálogo para elegirla, la agrega y la lee. false = se canceló.
func (s *Servicio) AgregarCarpeta() (bool, error) {
	c, err := s.catalogo()
	if err != nil {
		return false, err
	}
	ruta, err := application.Get().Dialog.OpenFile().
		SetTitle("Elige una carpeta de juegos").
		CanChooseDirectories(true).
		CanChooseFiles(false).
		PromptForSingleSelection()
	if err != nil || ruta == "" {
		return false, nil
	}
	if err := c.AgregarCarpeta(ruta); errors.Is(err, juegos.ErrCarpetaRepetida) {
		return false, errors.New("Esa carpeta ya está en el catálogo.")
	} else if err != nil {
		return false, err
	}
	_, err = c.Leer()
	return true, err
}

func (s *Servicio) QuitarCarpeta(id int64) error {
	c, err := s.catalogo()
	if err != nil {
		return err
	}
	return c.QuitarCarpeta(id)
}

// Leer pone el catálogo al día y devuelve cuántos juegos cambiaron.
func (s *Servicio) Leer() (int, error) {
	c, err := s.catalogo()
	if err != nil {
		return 0, err
	}
	return c.Leer()
}

func (s *Servicio) PonerFavorito(id int64, si bool) error {
	c, err := s.catalogo()
	if err != nil {
		return err
	}
	return c.PonerFavorito(id, si)
}

// Emulador dice si está todo para jugar. Por ahora hay una sola consola.
func (s *Servicio) Emulador() (juegos.Emulador, error) {
	c, err := s.catalogo()
	if err != nil {
		return juegos.Emulador{}, err
	}
	return c.Emulador(juegos.Consolas[0]), nil
}

// ElegirRetroArch: Martin dice dónde está el programa. Devuelve cómo quedó.
func (s *Servicio) ElegirRetroArch() (juegos.Emulador, error) {
	c, err := s.catalogo()
	if err != nil {
		return juegos.Emulador{}, err
	}
	ruta, err := application.Get().Dialog.OpenFile().
		SetTitle("Elige el programa RetroArch").
		AddFilter("RetroArch", "retroarch*").
		PromptForSingleSelection()
	if err == nil && ruta != "" {
		if err := c.PonerRetroArch(ruta); err != nil {
			return juegos.Emulador{}, err
		}
	}
	return s.Emulador()
}

// Jugando devuelve el juego abierto (0 = ninguno).
func (s *Servicio) Jugando() int64 {
	s.mu.Lock()
	defer s.mu.Unlock()
	return s.jugando
}

// Jugar abre el juego en RetroArch y anota el tiempo hasta que se cierra.
func (s *Servicio) Jugar(id int64) error {
	c, err := s.catalogo()
	if err != nil {
		return err
	}
	ruta, consola, err := c.Archivo(id)
	if errors.Is(err, juegos.ErrNoEsta) {
		return errors.New("El archivo de este juego ya no está en su carpeta.")
	} else if err != nil {
		return err
	}
	e := c.Emulador(consola)
	switch e.Falta {
	case "retroarch":
		return errors.New("Falta RetroArch.")
	case "nucleo":
		return errors.New("A RetroArch le falta el núcleo de " + consola.Nombre + ".")
	}

	s.mu.Lock()
	defer s.mu.Unlock()
	if s.jugando != 0 {
		return errors.New("Ya hay un juego abierto.")
	}
	orden := e.Orden(ruta)
	if err := orden.Start(); err != nil {
		return errors.New("No se pudo abrir RetroArch: " + err.Error())
	}
	s.jugando = id
	s.partidas.Add(1)
	go s.acompanar(c, id, orden)
	return nil
}

// Cada cuánto se guarda el tiempo jugado, y cuánto debe durar abierto el emulador para que
// cerrarse con error no sea «no pudo abrir el juego» (variables para las pruebas).
var (
	cadaCuanto   = time.Minute
	minimoValido = 5 * time.Second
)

// acompanar espera a que se cierre el emulador. El tiempo se guarda cada minuto, así un corte
// de luz pierde poco; y un tramo nunca suma más de lo que dura, por si el PC se suspende.
func (s *Servicio) acompanar(c *juegos.Catalogo, id int64, orden *exec.Cmd) {
	defer s.partidas.Done()
	fin := make(chan error, 1)
	go func() { fin <- orden.Wait() }()

	sesion, errSesion := c.EmpezarSesion(id)
	inicio, tramo := time.Now(), time.Now()
	var total time.Duration
	sumar := func() {
		d := min(time.Since(tramo), cadaCuanto)
		tramo = time.Now()
		total += d
		if errSesion == nil {
			c.SumarTiempo(sesion, d)
		}
	}
	reloj := time.NewTicker(cadaCuanto)
	defer reloj.Stop()
	for {
		select {
		case <-reloj.C:
			sumar()
		case <-s.cerrando:
			sumar()
			return
		case err := <-fin:
			p := Partida{Juego: id}
			if err != nil && time.Since(inicio) < minimoValido {
				p.Problema = "RetroArch no pudo abrir el juego"
				if errSesion == nil {
					c.BorrarSesion(sesion)
				}
			} else {
				sumar()
				p.Segundos = int64(total.Seconds())
			}
			s.mu.Lock()
			s.jugando = 0
			s.mu.Unlock()
			emitirFin(p)
			return
		}
	}
}

// emitirFin avisa a la interfaz (variable para las pruebas).
var emitirFin = func(p Partida) { application.Get().Event.Emit(EventoFin, p) }
