package musica

// Arreglo automático de metadatos (v0.6, 0.5.5).
//
// En segundo plano, disco por disco: se busca en MusicBrainz (por el sonido si hay
// clave de AcoustID, si no por el nombre). Si la propuesta es SEGURA
// (metadatos.Segura) se escribe sola, guardando antes las etiquetas viejas para
// poder deshacerla. Si no, el disco queda en «Para revisar» (solo si le falta algo).
//
// Corre al abrir la app y cada vez que llegan canciones nuevas. MusicBrainz acepta
// una consulta por segundo: cada disco tarda unos segundos.

import (
	"context"
	"errors"
	"log"
	"path/filepath"
	"sync"
	"sync/atomic"
	"time"

	"github.com/DrazerCode/Mart-n.exe/internal/biblioteca"
	"github.com/DrazerCode/Mart-n.exe/internal/metadatos"
	"github.com/wailsapp/wails/v3/pkg/application"
)

// EventoArreglo avisa el avance del arreglo automático.
const EventoArreglo = "musica:arreglo"

// EstadoArreglo: cómo va el arreglo automático.
type EstadoArreglo struct {
	Activo   bool   `json:"activo"`   // el ajuste está encendido
	Andando  bool   `json:"andando"`  // está revisando discos ahora
	Hechos   int    `json:"hechos"`   // discos revisados en esta vuelta
	Total    int    `json:"total"`    // discos de esta vuelta
	Actual   string `json:"actual"`   // disco que está revisando
	Cambio   bool   `json:"cambio"`   // en esta vuelta se arregló o se agregó algo a revisar
	Problema string `json:"problema"` // por qué se detuvo (sin internet…)
}

type arreglador struct {
	mu      sync.Mutex
	estado  EstadoArreglo
	otraVez bool
	parar   context.CancelFunc

	nombres, otrosNombres atomic.Bool // artista desde el nombre: en curso, y pidieron otra pasada
	escribir              sync.Mutex  // un disco a la vez: que uno no pise las etiquetas que puso el otro
}

// emitir es una variable para que las pruebas no necesiten Wails.
var emitirArreglo = func(e EstadoArreglo) {
	if app := application.Get(); app != nil {
		app.Event.Emit(EventoArreglo, e)
	}
}

func (s *Servicio) avisarArreglo() {
	s.arreglo.mu.Lock()
	e := s.arreglo.estado
	s.arreglo.mu.Unlock()
	e.Activo = s.bib.ArregloAutomaticoActivo()
	emitirArreglo(e)
}

// arreglar empieza (o pide otra vuelta de) el arreglo automático.
func (s *Servicio) arreglar() {
	if s.ctx == nil || !s.bib.ArregloAutomaticoActivo() {
		return
	}
	s.arreglarNombres()
	a := &s.arreglo
	a.mu.Lock()
	if a.estado.Andando {
		a.otraVez = true
		a.mu.Unlock()
		return
	}
	ctx, parar := context.WithCancel(s.ctx)
	a.parar = parar
	a.estado = EstadoArreglo{Andando: true}
	a.mu.Unlock()
	go func() {
		defer parar()
		for {
			s.vueltaArreglo(ctx)
			s.vueltaCompletar(ctx)
			a.mu.Lock()
			seguir := a.otraVez && ctx.Err() == nil
			a.otraVez = false
			if !seguir {
				a.estado.Andando = false
				a.estado.Actual = ""
				a.mu.Unlock()
				s.avisarArreglo()
				return
			}
			a.mu.Unlock()
		}
	}()
}

// arreglarNombres pone el artista que dice el nombre del archivo. Va aparte de la vuelta de
// MusicBrainz, que puede tardar varios minutos, porque no necesita internet. A una canción recién
// llegada se le está midiendo el volumen y no se deja escribir: por eso reintenta un rato.
func (s *Servicio) arreglarNombres() {
	a := &s.arreglo
	if !a.nombres.CompareAndSwap(false, true) {
		a.otrosNombres.Store(true)
		return
	}
	go func() {
		defer a.nombres.Store(false)
		for intento := 0; intento < 20 && s.ctx.Err() == nil && s.bib.ArregloAutomaticoActivo(); intento++ {
			a.otrosNombres.Store(false)
			a.escribir.Lock()
			n, ocupadas, err := s.bib.ArreglarNombres()
			dudosos := 0
			if err == nil {
				dudosos, err = s.bib.MarcarOtroArtista()
			}
			a.escribir.Unlock()
			if err != nil {
				log.Printf("artista desde el nombre: %v", err)
				return
			}
			if n > 0 {
				s.avisarCambio()
			}
			if n > 0 || dudosos > 0 {
				a.mu.Lock()
				a.estado.Cambio = true
				a.mu.Unlock()
				s.avisarArreglo()
			}
			if ocupadas == 0 && !a.otrosNombres.Load() {
				return
			}
			select {
			case <-s.ctx.Done():
			case <-time.After(3 * time.Second):
			}
		}
	}()
}

func (s *Servicio) vueltaArreglo(ctx context.Context) {
	ids, err := s.bib.DiscosSinRevisar()
	if err != nil || len(ids) == 0 {
		return
	}
	a := &s.arreglo
	a.mu.Lock()
	a.estado.Hechos, a.estado.Total, a.estado.Problema = 0, len(ids), ""
	a.mu.Unlock()
	fallasSeguidas := 0
	for _, id := range ids {
		if ctx.Err() != nil {
			return
		}
		titulo, artista := s.bib.NombreDisco(id)
		a.mu.Lock()
		a.estado.Actual = titulo + " · " + artista
		a.mu.Unlock()
		s.avisarArreglo()
		cambio, err := s.arreglarDisco(ctx, id)
		if err != nil {
			// Sin internet (o MusicBrainz caído): no se marca el disco; se reintenta en la próxima vuelta.
			fallasSeguidas++
			if fallasSeguidas >= 3 {
				a.mu.Lock()
				a.estado.Problema = "No se pudo llegar a MusicBrainz: se reintentará más tarde"
				a.mu.Unlock()
				s.avisarArreglo()
				s.reintentarArreglo()
				return
			}
			continue
		}
		fallasSeguidas = 0
		a.mu.Lock()
		a.estado.Hechos++
		a.estado.Cambio = a.estado.Cambio || cambio
		a.mu.Unlock()
		if cambio {
			s.avisarCambio()
		}
		s.avisarArreglo()
	}
}

// reintentarArreglo vuelve a probar en 10 minutos.
func (s *Servicio) reintentarArreglo() {
	go func() {
		select {
		case <-s.ctx.Done():
		case <-time.After(10 * time.Minute):
			s.arreglar()
		}
	}()
}

// errRed: la búsqueda falló por la red, no porque el disco no exista.
var errRed = errors.New("sin conexión con MusicBrainz")

func (s *Servicio) arreglarDisco(ctx context.Context, disco int64) (bool, error) {
	s.arreglo.escribir.Lock()
	defer s.arreglo.escribir.Unlock()
	return ArreglarDisco(ctx, s.bib, s.ClaveAcoustID(), filepath.Join(s.carpetaDatos, "herramientas"), disco)
}

// ArreglarDisco revisa un disco y, si la propuesta es segura, la escribe.
// cambio = se escribió algo o quedó «para revisar». No depende de Wails: lo puede
// usar también una herramienta aparte. herramientas: carpeta donde vive fpcalc.
func ArreglarDisco(ctx context.Context, bib *biblioteca.Biblioteca, claveAcoustID, herramientas string, disco int64) (cambio bool, err error) {
	ficha, err := bib.FichaDisco(disco)
	if err != nil {
		return false, nil
	}
	antesTitulo, antesArtista := ficha.Titulo, ficha.Artista
	actuales := map[int64]metadatos.Etiquetas{}
	var pistas []metadatos.Pista
	incompleto := false
	for _, c := range ficha.Canciones {
		if !c.Editable {
			continue
		}
		actuales[c.ID] = c.Etiquetas
		incompleto = incompleto || c.Estado != "completa"
		ruta, ms, err := bib.ArchivoYDuracion(c.ID)
		if err != nil {
			continue
		}
		pistas = append(pistas, metadatos.Pista{ID: c.ID, Ruta: ruta, DuracionMs: ms, Etiquetas: c.Etiquetas})
	}
	registrar := func(estado string, coincidencia int, nota string) {
		bib.RegistrarArreglo(biblioteca.Arreglo{Disco: disco, Estado: estado, Titulo: antesTitulo, Artista: antesArtista,
			AntesTitulo: antesTitulo, AntesArtista: antesArtista, Coincidencia: coincidencia, Nota: nota}, nil, nil)
	}
	if len(pistas) == 0 {
		registrar(biblioteca.ArregloAlDia, 0, "sin canciones que se puedan editar")
		return false, nil
	}

	b := &metadatos.Buscador{ClaveAcoustID: claveAcoustID}
	if b.ClaveAcoustID != "" {
		if fp, err := metadatos.PrepararFpcalc(ctx, herramientas); err == nil {
			b.Fpcalc = fp
		}
	}
	buscarCtx, cancelar := context.WithTimeout(ctx, 2*time.Minute)
	defer cancelar()
	props, _, err := b.BuscarDisco(buscarCtx, pistas)
	if err != nil {
		if ctx.Err() != nil {
			return false, ctx.Err()
		}
		return false, errRed
	}
	if len(props) == 0 {
		if incompleto {
			registrar(biblioteca.ArregloSinResultado, 0, "")
			return true, nil
		}
		registrar(biblioteca.ArregloAlDia, 0, "")
		return false, nil
	}
	p := props[0]
	if !metadatos.Segura(p) {
		if incompleto {
			registrar(biblioteca.ArregloDudoso, p.Coincidencia, p.Disco+" · "+p.ArtistaDisco)
			return true, nil
		}
		registrar(biblioteca.ArregloAlDia, p.Coincidencia, "")
		return false, nil
	}

	nuevas, n := metadatos.AplicarPropuesta(actuales, p)

	// Portada: se pone si el disco no tiene o la encontrada es más grande.
	var portada, vieja []byte
	anchoActual := 0
	tenia := false
	for _, e := range actuales {
		if e.Portada {
			tenia = true
			if e.PortadaAncho > anchoActual {
				anchoActual = e.PortadaAncho
			}
		}
	}
	if datos, err := metadatos.DescargarPortada(buscarCtx, p.EdicionID, p.GrupoID); err == nil {
		if lista, ancho, _, err := metadatos.PrepararPortada(datos); err == nil && (!tenia || ancho > anchoActual) {
			portada = lista
			if tenia {
				for _, pi := range pistas {
					if actuales[pi.ID].Portada {
						vieja = metadatos.LeerPortada(pi.Ruta)
						break
					}
				}
			}
		}
	}
	if n == 0 && portada == nil {
		registrar(biblioteca.ArregloAlDia, p.Coincidencia, "")
		return false, nil
	}

	cambios := make([]biblioteca.CambioEtiquetas, 0, len(nuevas))
	for _, pi := range pistas {
		cambios = append(cambios, biblioteca.CambioEtiquetas{ID: pi.ID, Etiquetas: nuevas[pi.ID]})
	}
	res, err := bib.GuardarMetadatos(disco, cambios, portada)
	if err != nil || res.Guardadas == 0 {
		nota := "no se pudo escribir"
		if len(res.Errores) > 0 {
			nota = res.Errores[0]
		} else if err != nil {
			nota = err.Error()
		}
		registrar(biblioteca.ArregloDudoso, p.Coincidencia, nota)
		return true, nil
	}
	titulo, artista := bib.NombreDisco(res.Disco)
	cuenta := n
	if portada != nil {
		cuenta++
	}
	bib.RegistrarArreglo(biblioteca.Arreglo{Disco: res.Disco, Estado: biblioteca.ArregloHecho, Titulo: titulo, Artista: artista,
		AntesTitulo: antesTitulo, AntesArtista: antesArtista, Coincidencia: p.Coincidencia, Cambios: cuenta,
		PortadaCambiada: portada != nil}, actuales, vieja)
	return true, nil
}

// ---------- Lo que llama la interfaz ----------

// EstadoArregloAutomatico: cómo va (para pintar al abrir el inicio de Música).
func (s *Servicio) EstadoArregloAutomatico() EstadoArreglo {
	s.arreglo.mu.Lock()
	e := s.arreglo.estado
	s.arreglo.mu.Unlock()
	e.Activo = s.bib.ArregloAutomaticoActivo()
	return e
}

// Arreglos: los discos arreglados (con deshacer) y los que quedaron para revisar.
func (s *Servicio) Arreglos() (biblioteca.ResumenArreglos, error) { return s.bib.Arreglos() }

// PonerArregloAutomatico enciende o apaga el arreglo automático.
func (s *Servicio) PonerArregloAutomatico(activo bool) error {
	if err := s.bib.PonerArregloAutomatico(activo); err != nil {
		return err
	}
	if activo {
		s.arreglar()
	} else {
		s.arreglo.mu.Lock()
		if s.arreglo.parar != nil {
			s.arreglo.parar()
		}
		s.arreglo.mu.Unlock()
	}
	s.avisarArreglo()
	return nil
}

// DeshacerArreglo devuelve un disco a como estaba antes del arreglo automático.
func (s *Servicio) DeshacerArreglo(id int64) (biblioteca.ResultadoGuardar, error) {
	res, err := s.bib.DeshacerArreglo(id)
	if res.Guardadas > 0 {
		s.avisarCambio()
	}
	return res, err
}

// IgnorarArreglo quita un disco de «Para revisar».
func (s *Servicio) IgnorarArreglo(id int64) error { return s.bib.IgnorarArreglo(id) }
