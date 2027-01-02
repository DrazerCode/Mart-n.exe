// Paquete videojuegos: conecta el catálogo (internal/juegos) con la interfaz.
// Todo método público de Servicio se puede llamar desde JavaScript como
// llamar("videojuegos.Servicio.<Método>", ...).
package videojuegos

import (
	"context"
	"errors"
	"net/http"
	"os/exec"
	"path"
	"regexp"
	"sync"
	"time"

	"github.com/DrazerCode/Mart-n.exe/internal/juegos"
	"github.com/wailsapp/wails/v3/pkg/application"
)

// Eventos que la interfaz puede escuchar.
const (
	EventoFin    = "videojuegos:fin"    // se cerró el emulador. Datos: Partida
	EventoAvance = "videojuegos:avance" // llegaron portadas y datos. Datos: Avance
	EventoLogros = "videojuegos:logros" // se leyó RetroAchievements. Datos: juegos.Novedades
)

// Avance de la búsqueda de portadas. Con Fin en true ya terminó.
type Avance struct {
	juegos.Avance
	Fin      bool `json:"fin"`
	Problema bool `json:"problema"` // no hubo conexión: lo que falta queda para la próxima vez
}

// Partida que acaba de terminar.
type Partida struct {
	Juego    int64  `json:"juego"`
	Segundos int64  `json:"segundos"`
	Problema string `json:"problema"` // el emulador se cerró con error al partir
}

type Servicio struct {
	// Traducir pasa textos al español. Lo pone main.go con el traductor de Música, que ya tiene la
	// clave de DeepL; así este paquete no la conoce. nil = no hay con qué.
	Traducir func([]string) ([]string, error) `json:"-"`

	carpetaDatos string

	mu       sync.Mutex
	cat      *juegos.Catalogo // se abre al usarlo por primera vez
	jugando  int64            // id del juego abierto (0 = ninguno)
	cerrando context.Context  // la app se cierra: anotar el tiempo y soltar
	cerrar   context.CancelFunc
	tareas   sync.WaitGroup

	completando, otraVez bool // hay una búsqueda de portadas en curso; al terminar, dar otra vuelta

	mirando, otraMirada bool // lo mismo, con los logros
	mirados             time.Time
}

func NuevoServicio(carpetaDatos string) *Servicio {
	s := &Servicio{carpetaDatos: carpetaDatos}
	s.cerrando, s.cerrar = context.WithCancel(context.Background())
	return s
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
	s.cerrar()
	s.tareas.Wait()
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
	s.completar(c)
	return true, err
}

func (s *Servicio) QuitarCarpeta(id int64) error {
	c, err := s.catalogo()
	if err != nil {
		return err
	}
	return c.QuitarCarpeta(id)
}

// Leer pone el catálogo al día y devuelve cuántos juegos cambiaron. Después, en segundo plano,
// se buscan las portadas y los datos que falten.
func (s *Servicio) Leer() (int, error) {
	c, err := s.catalogo()
	if err != nil {
		return 0, err
	}
	n, err := c.Leer()
	if err == nil {
		s.completar(c)
		s.logros(c, false)
	}
	return n, err
}

func (s *Servicio) PonerFavorito(id int64, si bool) error {
	c, err := s.catalogo()
	if err != nil {
		return err
	}
	return c.PonerFavorito(id, si)
}

// PonerTerminado anota cuándo se terminó un juego («» = todavía no).
func (s *Servicio) PonerTerminado(id int64, fecha string) error {
	c, err := s.catalogo()
	if err != nil {
		return err
	}
	return c.PonerTerminado(id, fecha)
}

// Vitrina: lo jugado y terminado en cada consola.
func (s *Servicio) Vitrina() ([]juegos.Repisa, error) {
	c, err := s.catalogo()
	if err != nil {
		return nil, err
	}
	return c.Vitrina()
}

// ---------- Juegos físicos ----------

func (s *Servicio) Fisicos() ([]juegos.Fisico, error) {
	c, err := s.catalogo()
	if err != nil {
		return nil, err
	}
	return c.Fisicos()
}

// GuardarFisico agrega el juego (id 0) o guarda sus cambios. Devuelve su id.
func (s *Servicio) GuardarFisico(f juegos.Fisico) (int64, error) {
	c, err := s.catalogo()
	if err != nil {
		return 0, err
	}
	id, err := c.GuardarFisico(f)
	if errors.Is(err, juegos.ErrFecha) {
		return 0, errors.New("Esa fecha no se entiende.")
	}
	return id, err
}

func (s *Servicio) BorrarFisico(id int64) error {
	c, err := s.catalogo()
	if err != nil {
		return err
	}
	return c.BorrarFisico(id)
}

func (s *Servicio) Anotar(fisico int64, texto string) error {
	c, err := s.catalogo()
	if err != nil {
		return err
	}
	return c.Anotar(fisico, texto)
}

func (s *Servicio) CambiarNota(id int64, texto string) error {
	c, err := s.catalogo()
	if err != nil {
		return err
	}
	return c.CambiarNota(id, texto)
}

// BuscarCaja: qué juegos de esa consola se llaman así.
func (s *Servicio) BuscarCaja(consola, que string) ([]juegos.Opcion, error) {
	c, err := s.catalogo()
	if err != nil {
		return nil, err
	}
	l, err := c.BuscarCaja(s.cerrando, consola, que)
	if err != nil {
		return nil, errors.New("No se pudo buscar: revisa la conexión.")
	}
	return l, nil
}

// PortadasFisicas baja las que falten y devuelve cuántas llegaron. Sin conexión no es un
// problema: se intenta la próxima vez que se entra.
func (s *Servicio) PortadasFisicas() int {
	c, err := s.catalogo()
	if err != nil {
		return 0
	}
	n, _ := c.PortadasFisicas(s.cerrando)
	return n
}

// ElegirImagen abre el diálogo para ponerle a un juego físico una portada propia. false = se canceló.
func (s *Servicio) ElegirImagen(id int64) (bool, error) {
	c, err := s.catalogo()
	if err != nil {
		return false, err
	}
	ruta, err := application.Get().Dialog.OpenFile().
		SetTitle("Elige la portada").
		AddFilter("Imágenes", "*.jpg;*.jpeg;*.png;*.webp").
		PromptForSingleSelection()
	if err != nil || ruta == "" {
		return false, nil
	}
	if err := c.PonerImagen(id, ruta); err != nil {
		return false, errors.New("No se pudo usar esa imagen.")
	}
	return true, nil
}

// PonerLomo guarda el lomo real de un juego físico, o lo quita si no vienen datos.
func (s *Servicio) PonerLomo(id int64, datos []byte, proporcion float64) error {
	c, err := s.catalogo()
	if err != nil {
		return err
	}
	switch err := c.PonerLomo(id, datos, proporcion); {
	case errors.Is(err, juegos.ErrNoEsLomo):
		return errors.New("Eso no parece un lomo. Sirve el lomo solo o la carátula completa extendida.")
	case err != nil:
		return errors.New("No se pudo usar esa imagen.")
	}
	return nil
}

// completar busca portadas y datos en segundo plano. Si ya hay una búsqueda, dará otra vuelta.
func (s *Servicio) completar(c *juegos.Catalogo) {
	s.mu.Lock()
	defer s.mu.Unlock()
	if s.cerrando.Err() != nil {
		return
	}
	if s.completando {
		s.otraVez = true
		return
	}
	s.completando = true
	s.tareas.Go(func() {
		for {
			var mu sync.Mutex
			var ultimo time.Time
			var a juegos.Avance
			err := c.Completar(s.cerrando, func(x juegos.Avance) {
				mu.Lock()
				defer mu.Unlock()
				a.Total, a.Hechos = x.Total, max(a.Hechos, x.Hechos)
				if time.Since(ultimo) > cadaAviso { // que la página no se redibuje a cada rato
					ultimo = time.Now()
					emitir(EventoAvance, Avance{Avance: a})
				}
			})
			s.mu.Lock()
			seguir := s.otraVez && s.cerrando.Err() == nil
			s.otraVez = false
			s.completando = seguir
			s.mu.Unlock()
			if (a.Total > 0 || err != nil) && s.cerrando.Err() == nil {
				emitir(EventoAvance, Avance{Avance: a, Fin: !seguir, Problema: err != nil})
			}
			if !seguir {
				if a.Total > 0 { // ya se sabe qué juegos son
					s.logros(c, true)
				}
				return
			}
		}
	})
}

// BuscarJuego: para decir a mano qué juego es.
func (s *Servicio) BuscarJuego(id int64, que string) ([]juegos.Opcion, error) {
	c, err := s.catalogo()
	if err != nil {
		return nil, err
	}
	l, err := c.Buscar(s.cerrando, id, que)
	if err != nil {
		return nil, errors.New("No se pudo buscar: revisa la conexión.")
	}
	return l, nil
}

// EsEsteJuego guarda la elección. Con «» lo vuelve a buscar la app.
func (s *Servicio) EsEsteJuego(id int64, oficial string) error {
	c, err := s.catalogo()
	if err != nil {
		return err
	}
	if err := c.EsEste(s.cerrando, id, oficial); err != nil {
		return errors.New("No se pudo bajar la portada: revisa la conexión.")
	}
	if oficial == "" {
		s.completar(c)
	}
	return nil
}

// SoltarBusqueda: se cerró la ventanita de buscar.
func (s *Servicio) SoltarBusqueda() {
	if c, err := s.catalogo(); err == nil {
		c.SoltarBusqueda()
	}
}

// ---------- RetroAchievements ----------

const cadaMirada = 10 * time.Minute

// logros lee en segundo plano lo ganado en RetroAchievements. Al entrar al Catálogo, a lo más cada
// diez minutos; al cerrar un juego (ya), siempre. Sin conexión no se avisa: se intenta la próxima vez.
func (s *Servicio) logros(c *juegos.Catalogo, ya bool) {
	if !c.Cuenta().Puesta {
		return
	}
	s.mu.Lock()
	defer s.mu.Unlock()
	if s.cerrando.Err() != nil || !ya && time.Since(s.mirados) < cadaMirada {
		return
	}
	if s.mirando {
		s.otraMirada = s.otraMirada || ya
		return
	}
	s.mirando = true
	s.tareas.Go(func() {
		for {
			n, err := c.ActualizarLogros(s.cerrando)
			s.mu.Lock()
			seguir := s.otraMirada && s.cerrando.Err() == nil
			s.mirando, s.otraMirada = seguir, false
			if err == nil {
				s.mirados = time.Now()
			}
			s.mu.Unlock()
			if err == nil && s.cerrando.Err() == nil {
				emitir(EventoLogros, n)
			}
			if !seguir {
				return
			}
		}
	})
}

func (s *Servicio) CuentaDeLogros() (juegos.Cuenta, error) {
	c, err := s.catalogo()
	if err != nil {
		return juegos.Cuenta{}, err
	}
	return c.Cuenta(), nil
}

// PonerCuentaDeLogros la prueba y la guarda. Con la clave vacía, la quita.
func (s *Servicio) PonerCuentaDeLogros(usuario, clave string) (juegos.Cuenta, error) {
	c, err := s.catalogo()
	if err != nil {
		return juegos.Cuenta{}, err
	}
	if clave == "" {
		err := c.QuitarCuenta()
		return c.Cuenta(), err
	}
	if err := c.PonerCuenta(s.cerrando, usuario, clave); errors.Is(err, juegos.ErrCuenta) {
		return juegos.Cuenta{}, errors.New("RetroAchievements no aceptó ese usuario o esa clave. Va la clave web, no la contraseña.")
	} else if err != nil {
		return juegos.Cuenta{}, errors.New("No se pudo probar la cuenta: revisa la conexión.")
	}
	s.logros(c, true)
	return c.Cuenta(), nil
}

// LogrosDe un juego, para la ventanita.
func (s *Servicio) LogrosDe(id int64) (juegos.Logros, error) {
	c, err := s.catalogo()
	if err != nil {
		return juegos.Logros{}, err
	}
	l, err := c.LogrosDe(s.cerrando, id)
	if errors.Is(err, juegos.ErrCuenta) {
		return l, errors.New("RetroAchievements ya no acepta la clave: ponla de nuevo en Ajustes.")
	} else if err != nil {
		return l, errors.New("No se pudieron leer los logros: revisa la conexión.")
	}
	return l, nil
}

// TraducirLogros devuelve, por cada descripción de los logros de ese juego, su traducción.
func (s *Servicio) TraducirLogros(id int64) (map[string]string, error) {
	c, err := s.catalogo()
	if err != nil {
		return nil, err
	}
	if s.Traducir == nil {
		return nil, errors.New("No hay con qué traducir.")
	}
	return c.TraducirLogros(id, s.Traducir)
}

// Traducciones: para el aviso de la mascota y su logro.
func (s *Servicio) Traducciones() (juegos.Traducciones, error) {
	c, err := s.catalogo()
	if err != nil {
		return juegos.Traducciones{}, err
	}
	return c.Traducciones()
}

var (
	rePortada  = regexp.MustCompile("/portada/([0-9a-f]{16})$")
	reInsignia = regexp.MustCompile("/insignia/([0-9]+)$")
)

// ServeHTTP entrega los dibujos (main.go lo monta en /juegos): /juegos/portada/<huella> y
// /juegos/insignia/<número>
func (s *Servicio) ServeHTTP(w http.ResponseWriter, r *http.Request) {
	p := path.Clean("/" + r.URL.Path)
	m := rePortada.FindStringSubmatch(p)
	c, err := s.catalogo()
	if i := reInsignia.FindStringSubmatch(p); i != nil && err == nil {
		if ruta, err := c.Insignia(r.Context(), i[1]); err == nil {
			w.Header().Set("Cache-Control", "max-age=31536000, immutable")
			http.ServeFile(w, r, ruta)
			return
		}
	}
	if m == nil || err != nil {
		http.NotFound(w, r)
		return
	}
	w.Header().Set("Cache-Control", "max-age=31536000, immutable") // la huella cambia si cambia la portada
	http.ServeFile(w, r, c.RutaPortada(m[1]))
}

// Emuladores dice, por consola, si está todo para jugar.
func (s *Servicio) Emuladores() (map[string]juegos.Emulador, error) {
	c, err := s.catalogo()
	if err != nil {
		return nil, err
	}
	m := map[string]juegos.Emulador{}
	for _, x := range juegos.Consolas {
		m[x.ID] = c.Emulador(x)
	}
	return m, nil
}

// ElegirRetroArch: Martin dice dónde está el programa. Devuelve cómo quedó.
func (s *Servicio) ElegirRetroArch() (map[string]juegos.Emulador, error) {
	c, err := s.catalogo()
	if err != nil {
		return nil, err
	}
	ruta, err := application.Get().Dialog.OpenFile().
		SetTitle("Elige el programa RetroArch").
		AddFilter("RetroArch", "retroarch*").
		PromptForSingleSelection()
	if err == nil && ruta != "" {
		if err := c.PonerRetroArch(ruta); err != nil {
			return nil, err
		}
	}
	return s.Emuladores()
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
		return errors.New("A RetroArch le falta el núcleo " + e.Sugerido + ".")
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
	s.tareas.Go(func() { s.acompanar(c, id, orden) })
	return nil
}

// Cada cuánto se guarda el tiempo jugado, y cuánto debe durar abierto el emulador para que
// cerrarse con error no sea «no pudo abrir el juego» (variables para las pruebas).
var (
	cadaCuanto   = time.Minute
	minimoValido = 5 * time.Second
	cadaAviso    = 1500 * time.Millisecond
)

// acompanar espera a que se cierre el emulador. El tiempo se guarda cada minuto, así un corte
// de luz pierde poco; y un tramo nunca suma más de lo que dura, por si el PC se suspende.
func (s *Servicio) acompanar(c *juegos.Catalogo, id int64, orden *exec.Cmd) {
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
		case <-s.cerrando.Done():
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
			emitir(EventoFin, p)
			s.logros(c, true)
			return
		}
	}
}

// emitir avisa a la interfaz (variable para las pruebas).
var emitir = func(evento string, datos any) { application.Get().Event.Emit(evento, datos) }
