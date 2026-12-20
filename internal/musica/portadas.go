package musica

// Mejorar portadas (v0.7, 0.6.2), en segundo plano, disco por disco:
//   - Si la portada mide menos de 600 px de lado (o no hay), se busca la original
//     en grande (Cover Art Archive o Apple Music).
//   - Si no aparece y hay una chica, se agranda x4 con IA en este PC (Real-ESRGAN).
// Antes de cambiarla se guarda la vieja para poder deshacer.

import (
	"context"
	"errors"
	"net/http"
	"path/filepath"
	"sync"
	"time"

	"github.com/DrazerCode/Mart-n.exe/internal/biblioteca"
	"github.com/DrazerCode/Mart-n.exe/internal/metadatos"
	"github.com/wailsapp/wails/v3/pkg/application"
)

// EventoPortadas avisa el avance.
const EventoPortadas = "musica:portadas"

// LadoMinimo: desde aquí una portada se considera buena.
const LadoMinimo = 600

// EstadoPortadas: cómo va la mejora de portadas.
type EstadoPortadas struct {
	Activo    bool   `json:"activo"`
	Andando   bool   `json:"andando"`
	Hechos    int    `json:"hechos"`
	Total     int    `json:"total"`
	Mejoradas int    `json:"mejoradas"`
	Problema  string `json:"problema"`
}

type mejorador struct {
	mu       sync.Mutex
	estado   EstadoPortadas
	otraVez  bool
	parar    context.CancelFunc
	sinVideo bool // la IA no puede correr en este PC: no se reintenta en esta sesión
}

var emitirPortadas = func(e EstadoPortadas) {
	if app := application.Get(); app != nil {
		app.Event.Emit(EventoPortadas, e)
	}
}

func (s *Servicio) avisarPortadas() { emitirPortadas(s.EstadoPortadas()) }

func (s *Servicio) mejorarPortadas() {
	if s.ctx == nil || !s.bib.PortadasAutomaticasActivas() {
		return
	}
	m := &s.portadas
	m.mu.Lock()
	if m.estado.Andando {
		m.otraVez = true
		m.mu.Unlock()
		return
	}
	ctx, parar := context.WithCancel(s.ctx)
	m.parar = parar
	m.estado = EstadoPortadas{Andando: true}
	m.mu.Unlock()
	go func() {
		defer parar()
		for {
			s.vueltaPortadas(ctx)
			m.mu.Lock()
			seguir := m.otraVez && ctx.Err() == nil
			m.otraVez = false
			if !seguir {
				m.estado.Andando = false
				m.mu.Unlock()
				s.avisarPortadas()
				return
			}
			m.mu.Unlock()
		}
	}()
}

func (s *Servicio) vueltaPortadas(ctx context.Context) {
	ids, err := s.bib.DiscosSinRevisarPortada(s.bib.ArregloAutomaticoActivo())
	if err != nil || len(ids) == 0 {
		return
	}
	m := &s.portadas
	m.mu.Lock()
	m.estado.Hechos, m.estado.Total, m.estado.Problema = 0, len(ids), ""
	m.mu.Unlock()
	s.avisarPortadas()
	fallas := 0
	for i, id := range ids {
		if ctx.Err() != nil {
			return
		}
		m.mu.Lock()
		conIA := !m.sinVideo
		m.mu.Unlock()
		mejorada, err := MejorarPortadaDe(ctx, s.bib, filepath.Join(s.carpetaDatos, "herramientas"), id, conIA)
		if errors.Is(err, metadatos.ErrSinVideo) {
			m.mu.Lock()
			m.sinVideo = true
			m.mu.Unlock()
			err = nil
		}
		if err != nil {
			fallas++
			if fallas >= 3 {
				m.mu.Lock()
				m.estado.Problema = "Sin conexión para buscar portadas: se reintentará más tarde"
				m.mu.Unlock()
				s.avisarPortadas()
				go func() {
					select {
					case <-s.ctx.Done():
					case <-time.After(10 * time.Minute):
						s.mejorarPortadas()
					}
				}()
				return
			}
			continue
		}
		fallas = 0
		m.mu.Lock()
		m.estado.Hechos = i + 1
		if mejorada {
			m.estado.Mejoradas++
		}
		m.mu.Unlock()
		if mejorada {
			s.avisarCambio()
		}
		s.avisarPortadas()
		// Un respiro entre discos: agrandar ocupa la tarjeta de video, que también dibuja la app.
		if mejorada {
			select {
			case <-ctx.Done():
				return
			case <-time.After(PausaPortadas):
			}
		}
	}
}

// PausaPortadas es el descanso tras mejorar una portada (variable para las pruebas).
var PausaPortadas = 4 * time.Second

// MejorarPortadaDe revisa la portada de un disco y, si es chica, la mejora.
// conIA = se puede agrandar con IA si no hay original. No depende de Wails.
// Devuelve ErrSinVideo (sin marcar el disco) si la IA no puede correr en este PC.
func MejorarPortadaDe(ctx context.Context, bib *biblioteca.Biblioteca, herramientas string, disco int64, conIA bool) (bool, error) {
	ficha, err := bib.FichaDisco(disco)
	if err != nil {
		return false, nil
	}
	var cambios []biblioteca.CambioEtiquetas
	lado, rutaConPortada := 0, ""
	for _, c := range ficha.Canciones {
		if !c.Editable {
			continue
		}
		cambios = append(cambios, biblioteca.CambioEtiquetas{ID: c.ID, Etiquetas: c.Etiquetas})
		if c.Etiquetas.Portada {
			l := min(c.Etiquetas.PortadaAncho, c.Etiquetas.PortadaAlto)
			if rutaConPortada == "" || l > lado {
				lado = l
				rutaConPortada, _ = bib.RutaCancion(c.ID)
			}
		}
	}
	registrar := func(estado, nota string) {
		bib.RegistrarMejora(biblioteca.Mejora{Disco: disco, Estado: estado, AntesLado: lado, Nota: nota}, nil)
	}
	if len(cambios) == 0 {
		registrar(biblioteca.PortadaAlDia, "sin canciones que se puedan editar")
		return false, nil
	}
	if rutaConPortada != "" && lado >= LadoMinimo {
		registrar(biblioteca.PortadaAlDia, "")
		return false, nil
	}
	artista, titulo := bib.NombreDisco(disco)
	minimo := LadoMinimo
	if lado*3/2 > minimo {
		minimo = lado * 3 / 2 // que valga la pena el cambio
	}
	nueva, err := metadatos.BuscarPortadaGrande(ctx, artista, titulo, minimo)
	if err != nil {
		return false, err
	}
	var vieja []byte
	if rutaConPortada != "" {
		vieja = metadatos.LeerPortada(rutaConPortada)
	}
	if nueva == nil && len(vieja) > 0 && conIA {
		prog, err := metadatos.PrepararAgrandador(ctx, herramientas)
		if err != nil {
			return false, err // sin internet para bajarlo: se reintenta
		}
		grande, err := metadatos.Agrandar(ctx, prog, vieja)
		if errors.Is(err, metadatos.ErrSinVideo) {
			return false, err
		}
		if err == nil {
			nueva = &metadatos.PortadaGrande{Datos: grande, Fuente: "IA"}
		}
	}
	if nueva == nil {
		nota := "no se encontró una más grande"
		if rutaConPortada == "" {
			nota = "no se encontró portada"
		}
		registrar(biblioteca.PortadaSinMejora, nota)
		return false, nil
	}
	lista, ancho, alto, err := metadatos.PrepararPortada(nueva.Datos)
	if err != nil {
		registrar(biblioteca.PortadaSinMejora, "la imagen no sirvió")
		return false, nil
	}
	res, err := bib.GuardarMetadatos(disco, cambios, lista)
	if err != nil || res.Guardadas == 0 {
		registrar(biblioteca.PortadaSinMejora, "no se pudo escribir")
		return false, nil
	}
	_, err = bib.RegistrarMejora(biblioteca.Mejora{Disco: res.Disco, Estado: biblioteca.PortadaMejorada, Fuente: nueva.Fuente,
		AntesLado: lado, DespuesLado: min(ancho, alto)}, vieja)
	return true, err
}

// ---------- Lo que llama la interfaz ----------

func (s *Servicio) EstadoPortadas() EstadoPortadas {
	s.portadas.mu.Lock()
	e := s.portadas.estado
	s.portadas.mu.Unlock()
	e.Activo = s.bib.PortadasAutomaticasActivas()
	return e
}

// Mejoras: las portadas mejoradas (con deshacer).
func (s *Servicio) Mejoras() ([]biblioteca.Mejora, error) { return s.bib.Mejoras() }

// PortadaVieja: la portada de antes de una mejora, lista para mostrar.
func (s *Servicio) PortadaVieja(id int64) (*PortadaElegida, error) {
	datos, err := s.bib.PortadaVieja(id)
	if err != nil || len(datos) == 0 {
		return nil, nil
	}
	return &PortadaElegida{Datos: datos, Tipo: http.DetectContentType(datos)}, nil
}

func (s *Servicio) DeshacerMejora(id int64) (biblioteca.ResultadoGuardar, error) {
	res, err := s.bib.DeshacerMejora(id)
	if res.Guardadas > 0 {
		s.avisarCambio()
	}
	return res, err
}

func (s *Servicio) PonerPortadasAutomaticas(activo bool) error {
	if err := s.bib.PonerPortadasAutomaticas(activo); err != nil {
		return err
	}
	if activo {
		s.mejorarPortadas()
	} else {
		s.portadas.mu.Lock()
		if s.portadas.parar != nil {
			s.portadas.parar()
		}
		s.portadas.mu.Unlock()
	}
	s.avisarPortadas()
	return nil
}
