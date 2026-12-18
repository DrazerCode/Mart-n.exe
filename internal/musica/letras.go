package musica

// Letras automáticas (v0.7): en segundo plano, canción por canción, se busca la
// letra en LRCLIB y se guarda dentro del archivo. Se prefiere la sincronizada; si
// la canción ya tenía una letra sin tiempos y LRCLIB tiene la sincronizada, se
// reemplaza. Con el arreglo automático encendido, solo se buscan canciones de
// discos ya revisados (con el título y el artista corregidos).

import (
	"context"
	"sync"
	"time"

	"github.com/DrazerCode/Mart-n.exe/internal/biblioteca"
	"github.com/DrazerCode/Mart-n.exe/internal/metadatos"
	"github.com/wailsapp/wails/v3/pkg/application"
)

// EventoLetras avisa el avance de la búsqueda de letras.
const EventoLetras = "musica:letras"

// EstadoLetras: cómo va la búsqueda de letras.
type EstadoLetras struct {
	Activo      bool   `json:"activo"`
	Andando     bool   `json:"andando"`
	Hechas      int    `json:"hechas"`
	Total       int    `json:"total"`
	Encontradas int    `json:"encontradas"` // en esta vuelta
	Problema    string `json:"problema"`
	Cancion     int64  `json:"cancion"` // la última canción que recibió letra (para refrescar la pantalla)
}

type buscadorLetras struct {
	mu      sync.Mutex
	estado  EstadoLetras
	otraVez bool
	parar   context.CancelFunc
}

var emitirLetras = func(e EstadoLetras) {
	if app := application.Get(); app != nil {
		app.Event.Emit(EventoLetras, e)
	}
}

// pausaLetras entre una consulta y otra, para no cargar a LRCLIB.
var pausaLetras = 300 * time.Millisecond

func (s *Servicio) avisarLetras() { emitirLetras(s.EstadoLetras()) }

// buscarLetras empieza (o pide otra vuelta de) la búsqueda de letras.
func (s *Servicio) buscarLetras() {
	if s.ctx == nil || !s.bib.LetrasAutomaticasActivas() {
		return
	}
	l := &s.letras
	l.mu.Lock()
	if l.estado.Andando {
		l.otraVez = true
		l.mu.Unlock()
		return
	}
	ctx, parar := context.WithCancel(s.ctx)
	l.parar = parar
	l.estado = EstadoLetras{Andando: true}
	l.mu.Unlock()
	go func() {
		defer parar()
		for {
			s.vueltaLetras(ctx)
			l.mu.Lock()
			seguir := l.otraVez && ctx.Err() == nil
			l.otraVez = false
			if !seguir {
				l.estado.Andando = false
				l.mu.Unlock()
				s.avisarLetras()
				return
			}
			l.mu.Unlock()
		}
	}()
}

func (s *Servicio) vueltaLetras(ctx context.Context) {
	lista, err := s.bib.CancionesSinBuscarLetra(s.bib.ArregloAutomaticoActivo())
	if err != nil || len(lista) == 0 {
		return
	}
	l := &s.letras
	l.mu.Lock()
	l.estado.Hechas, l.estado.Total, l.estado.Problema = 0, len(lista), ""
	l.mu.Unlock()
	s.avisarLetras()
	fallas := 0
	for i, c := range lista {
		if ctx.Err() != nil {
			return
		}
		escrita, consulto, err := BuscarLetraDe(ctx, s.bib, c)
		if err != nil {
			fallas++
			if fallas >= 3 {
				l.mu.Lock()
				l.estado.Problema = "No se pudo llegar a LRCLIB: se reintentará más tarde"
				l.mu.Unlock()
				s.avisarLetras()
				go func() {
					select {
					case <-s.ctx.Done():
					case <-time.After(10 * time.Minute):
						s.buscarLetras()
					}
				}()
				return
			}
			continue
		}
		fallas = 0
		l.mu.Lock()
		l.estado.Hechas = i + 1
		if escrita {
			l.estado.Encontradas++
			l.estado.Cancion = c.ID
		}
		l.mu.Unlock()
		if escrita || i%20 == 0 || i == len(lista)-1 {
			s.avisarLetras()
		}
		if consulto {
			select {
			case <-ctx.Done():
				return
			case <-time.After(pausaLetras):
			}
		}
	}
}

// BuscarLetraDe busca y guarda la letra de una canción. escrita = se guardó una
// letra nueva; consulto = se preguntó a LRCLIB. No depende de Wails.
func BuscarLetraDe(ctx context.Context, bib *biblioteca.Biblioteca, c biblioteca.CancionParaLetra) (escrita, consulto bool, err error) {
	actual, err := bib.Letra(c.ID)
	if err != nil {
		bib.MarcarLetraBuscada(c.ID, -1) // la unidad no está o el archivo no se lee: no insistir
		return false, false, nil
	}
	if metadatos.EsSincronizada(actual) {
		return false, false, bib.MarcarLetraBuscada(c.ID, 1)
	}
	pedido, cancelar := context.WithTimeout(ctx, 30*time.Second)
	defer cancelar()
	l, err := metadatos.BuscarLetra(pedido, c.Artista, c.Titulo, c.Disco, int((c.DuracionMs+500)/1000))
	if err != nil {
		return false, true, err
	}
	switch {
	case l.Sincronizada != "":
		return true, true, bib.GuardarLetra(c.ID, l.Sincronizada)
	case actual == "" && l.Simple != "":
		return true, true, bib.GuardarLetra(c.ID, l.Simple)
	case actual != "" || l.Instrumental:
		return false, true, bib.MarcarLetraBuscada(c.ID, 1)
	default:
		return false, true, bib.MarcarLetraBuscada(c.ID, -1)
	}
}

// ---------- Lo que llama la interfaz ----------

// Letra devuelve la letra incrustada de una canción ("" si no tiene).
func (s *Servicio) Letra(id int64) (string, error) { return s.bib.Letra(id) }

// EstadoLetras: cómo va la búsqueda automática.
func (s *Servicio) EstadoLetras() EstadoLetras {
	s.letras.mu.Lock()
	e := s.letras.estado
	s.letras.mu.Unlock()
	e.Activo = s.bib.LetrasAutomaticasActivas()
	return e
}

// PonerLetrasAutomaticas enciende o apaga la búsqueda automática de letras.
func (s *Servicio) PonerLetrasAutomaticas(activo bool) error {
	if err := s.bib.PonerLetrasAutomaticas(activo); err != nil {
		return err
	}
	if activo {
		s.buscarLetras()
	} else {
		s.letras.mu.Lock()
		if s.letras.parar != nil {
			s.letras.parar()
		}
		s.letras.mu.Unlock()
	}
	s.avisarLetras()
	return nil
}
