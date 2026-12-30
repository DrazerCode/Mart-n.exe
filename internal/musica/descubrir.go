package musica

// Música nueva del Descubridor (v0.8, etapa 2). Una vez al día (canciones) y una vez a la
// semana (discos) se buscan en segundo plano artistas parecidos a tus favoritos que no
// tienes (paquete descubrir) y se guardan en la base: la página solo los lee.

import (
	"bytes"
	"context"
	"errors"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"slices"
	"strings"
	"sync"
	"time"

	"github.com/DrazerCode/Mart-n.exe/internal/biblioteca"
	"github.com/DrazerCode/Mart-n.exe/internal/descubrir"
	"github.com/DrazerCode/Mart-n.exe/internal/metadatos"
	"github.com/wailsapp/wails/v3/pkg/application"
)

// EventoDescubridor avisa que hay música nueva (o que cambió el estado de la búsqueda).
const EventoDescubridor = "musica:descubridor"

const (
	cancionesDelDia  = 4
	discosDeSemana   = 3
	noRepetirArtista = 60 * 24 * time.Hour
)

// NuevaMusica: lo que muestra la parte «Música nueva» del Descubridor.
type NuevaMusica struct {
	Hoy       []biblioteca.Descubrimiento `json:"hoy"`
	Semana    []biblioteca.Descubrimiento `json:"semana"`
	Guardados []biblioteca.Descubrimiento `json:"guardados"`
	Buscando  bool                        `json:"buscando"`
	Problema  string                      `json:"problema"`
	SinGustos bool                        `json:"sinGustos"` // aún no hay escuchas para saber qué buscar
}

type buscadorNuevos struct {
	mu        sync.Mutex
	andando   bool
	problema  string
	sinGustos bool
	reintento time.Time
}

var emitirDescubridor = func() {
	if app := application.Get(); app != nil {
		app.Event.Emit(EventoDescubridor, nil)
	}
}

func periodos(t time.Time) (dia, semana string) {
	a, s := t.ISOWeek()
	return t.Format("2006-01-02"), fmt.Sprintf("%d-W%02d", a, s)
}

// MusicaNueva devuelve lo encontrado para hoy y esta semana; si falta algo, lo busca
// en segundo plano y avisa con EventoDescubridor al terminar.
func (s *Servicio) MusicaNueva() (NuevaMusica, error) {
	dia, semana := periodos(time.Now())
	var r NuevaMusica
	var err error
	if r.Hoy, err = s.bib.DescubrimientosDe(dia); err != nil {
		return r, err
	}
	if r.Semana, err = s.bib.DescubrimientosDe(semana); err != nil {
		return r, err
	}
	if r.Guardados, err = s.bib.DescubrimientosGuardados(); err != nil {
		return r, err
	}
	if err = s.bib.MarcarConseguidos(r.Hoy, r.Semana, r.Guardados); err != nil {
		return r, err
	}
	r.Guardados = slices.DeleteFunc(r.Guardados, func(d biblioteca.Descubrimiento) bool { return d.Tengo })
	if !s.bib.HayDescubrimientos(dia) || !s.bib.HayDescubrimientos(semana) {
		s.buscarNuevos()
	}
	n := &s.nuevos
	n.mu.Lock()
	r.Buscando, r.Problema, r.SinGustos = n.andando, n.problema, n.sinGustos
	n.mu.Unlock()
	return r, nil
}

// MarcarDescubrimiento: «Guardar» (guardado), «No me interesa» (descartado) o deshacer (”).
func (s *Servicio) MarcarDescubrimiento(id int64, estado string) error {
	err := s.bib.MarcarDescubrimiento(id, estado)
	emitirDescubridor()
	return err
}

// Sitios que se pueden abrir en el navegador desde el Descubridor.
var sitiosPermitidos = []string{"www.youtube.com", "music.youtube.com", "music.apple.com", "bandcamp.com", "musicbrainz.org", "listenbrainz.org"}

// AbrirEnlace abre en el navegador una página para escuchar o conseguir la música.
func (s *Servicio) AbrirEnlace(u string) error {
	p, err := url.Parse(u)
	if err != nil || p.Scheme != "https" {
		return errors.New("enlace no válido")
	}
	permitido := false
	for _, sitio := range sitiosPermitidos {
		if p.Host == sitio || strings.HasSuffix(p.Host, "."+sitio) {
			permitido = true
		}
	}
	if !permitido {
		return errors.New("ese sitio no se abre desde aquí")
	}
	return application.Get().Browser.OpenURL(u)
}

func (s *Servicio) Descubrimiento(id int64) (biblioteca.Descubrimiento, error) {
	return s.bib.Descubrimiento(id)
}

// AbrirGratis abre la descarga gratis que el artista ofrece, según MusicBrainz. Puede ser cualquier
// sitio, por eso no pasa por AbrirEnlace: solo se abre la que está guardada en la recomendación.
func (s *Servicio) AbrirGratis(id int64) error {
	d, err := s.bib.Descubrimiento(id)
	if err != nil {
		return err
	}
	p, err := url.Parse(d.Enlaces["gratis"])
	if err != nil || (p.Scheme != "https" && p.Scheme != "http") || p.Host == "" {
		return errors.New("enlace no válido")
	}
	return application.Get().Browser.OpenURL(p.String())
}

// BuscarEnGoogle abre el navegador con la búsqueda ya escrita; imagenes = Google Imágenes, para
// las carátulas (Martin, 30-12-2026). Lo que encuentre lo copia o lo guarda él.
func (s *Servicio) BuscarEnGoogle(que string, imagenes bool) error {
	return application.Get().Browser.OpenURL(urlGoogle(que, imagenes))
}

func urlGoogle(que string, imagenes bool) string {
	v := url.Values{"q": {que}}
	if imagenes {
		v.Set("udm", "2")
	}
	return "https://www.google.com/search?" + v.Encode()
}

// portadaApple baja la portada de una recomendación, en 600 px. nil si no se puede.
var portadaApple = func(ctx context.Context, u string) []byte {
	p, err := url.Parse(u)
	if err != nil || p.Scheme != "https" || !strings.HasSuffix(p.Host, ".mzstatic.com") {
		return nil
	}
	ctx, fin := context.WithTimeout(ctx, 15*time.Second)
	defer fin()
	req, err := http.NewRequestWithContext(ctx, "GET", strings.Replace(u, "300x300", "600x600", 1), nil)
	if err != nil {
		return nil
	}
	resp, err := http.DefaultClient.Do(req)
	if err != nil {
		return nil
	}
	defer resp.Body.Close()
	datos, err := io.ReadAll(io.LimitReader(resp.Body, 10<<20))
	if err != nil || resp.StatusCode != http.StatusOK {
		return nil
	}
	return datos
}

// servirMuestra: /medios/muestra?u=<muestra de Apple>. Go la descarga y la entrega
// desde la misma dirección que la app: así puede pasar por el motor de audio (Web Audio
// no deja usar sonido de otro sitio) y sonar donde suena todo, también en AirPlay o Cast.
func (s *Servicio) servirMuestra(w http.ResponseWriter, r *http.Request) {
	u := r.URL.Query().Get("u")
	p, err := url.Parse(u)
	if err != nil || p.Scheme != "https" || !(strings.HasSuffix(p.Host, ".apple.com") || strings.HasSuffix(p.Host, ".mzstatic.com")) {
		http.Error(w, "muestra no válida", http.StatusBadRequest)
		return
	}
	s.muestras.mu.Lock()
	datos, ok := s.muestras.guardadas[u]
	s.muestras.mu.Unlock()
	if !ok {
		ctx, fin := context.WithTimeout(r.Context(), 20*time.Second)
		defer fin()
		req, _ := http.NewRequestWithContext(ctx, "GET", u, nil)
		resp, err := http.DefaultClient.Do(req)
		if err != nil {
			http.Error(w, "sin conexión", http.StatusBadGateway)
			return
		}
		defer resp.Body.Close()
		if resp.StatusCode != 200 {
			http.Error(w, resp.Status, http.StatusBadGateway)
			return
		}
		if datos, err = io.ReadAll(io.LimitReader(resp.Body, 8<<20)); err != nil {
			http.Error(w, err.Error(), http.StatusBadGateway)
			return
		}
		s.muestras.mu.Lock()
		if s.muestras.guardadas == nil || len(s.muestras.guardadas) >= 12 {
			s.muestras.guardadas = map[string][]byte{} // se guardan pocas: son de un rato
		}
		s.muestras.guardadas[u] = datos
		s.muestras.mu.Unlock()
	}
	w.Header().Set("Content-Type", "audio/mp4")
	http.ServeContent(w, r, "muestra.m4a", time.Time{}, bytes.NewReader(datos))
}

// muestrasRecientes: las últimas muestras descargadas (para volver a oírlas al tiro).
type muestrasRecientes struct {
	mu        sync.Mutex
	guardadas map[string][]byte
}

func (s *Servicio) buscarNuevos() {
	if s.ctx == nil {
		return
	}
	n := &s.nuevos
	n.mu.Lock()
	if n.andando || time.Now().Before(n.reintento) {
		n.mu.Unlock()
		return
	}
	n.andando, n.problema = true, ""
	n.mu.Unlock()
	emitirDescubridor()
	go func() {
		err := BuscarMusicaNueva(s.ctx, s.bib, time.Now())
		n.mu.Lock()
		n.andando, n.sinGustos = false, errors.Is(err, ErrSinGustos)
		switch {
		case err == nil || errors.Is(err, ErrSinGustos):
			// Si no salió nada (sin parecidos que no tengas), no se insiste hasta en un rato.
			n.reintento = time.Now().Add(2 * time.Hour)
		case errors.Is(err, descubrir.ErrSinConexion):
			n.problema = "Sin conexión: se volverá a intentar más tarde"
			n.reintento = time.Now().Add(30 * time.Minute)
		default:
			n.problema = err.Error()
			n.reintento = time.Now().Add(30 * time.Minute)
		}
		n.mu.Unlock()
		emitirDescubridor()
	}()
}

// ErrSinGustos: todavía no hay escuchas para saber qué recomendar.
var ErrSinGustos = errors.New("sin gustos")

// BuscarMusicaNueva busca lo que falte de hoy y de esta semana. No depende de Wails.
func BuscarMusicaNueva(ctx context.Context, bib *biblioteca.Biblioteca, ahora time.Time) error {
	dia, semana := periodos(ahora)
	pedido := descubrir.Pedido{PeriodoC: dia, PeriodoD: semana, Semilla: uint64(ahora.Year()*1000 + ahora.YearDay())}
	if !bib.HayDescubrimientos(dia) {
		pedido.Canciones = cancionesDelDia
	}
	if !bib.HayDescubrimientos(semana) {
		pedido.Discos = discosDeSemana
	}
	if pedido.Canciones == 0 && pedido.Discos == 0 {
		return nil
	}
	gustos, err := bib.Descubrir(ahora, 0)
	if err != nil {
		return err
	}
	for _, g := range gustos.Artistas {
		mbid, ok := bib.ArtistaMB(g.Nombre)
		if !ok {
			if mbid, err = metadatos.BuscarArtista(ctx, g.Nombre); err != nil {
				if ctx.Err() != nil {
					return ctx.Err()
				}
				continue // sin conexión: se intenta la próxima vez
			}
			bib.PonerArtistaMB(g.Nombre, mbid)
		}
		if mbid != "" {
			pedido.Gustos = append(pedido.Gustos, descubrir.Gusto{Nombre: g.Nombre, MBID: mbid, Peso: g.Peso})
		}
	}
	if len(pedido.Gustos) == 0 {
		if len(gustos.Artistas) == 0 {
			return ErrSinGustos
		}
		return descubrir.ErrSinConexion
	}
	if pedido.Tienes, err = bib.ArtistasDeLaColeccion(); err != nil {
		return err
	}
	if pedido.Evitar, err = bib.ArtistasYaRecomendados(ahora.Add(-noRepetirArtista)); err != nil {
		return err
	}
	// Los parecidos se guardan (con nombre) para armar las Mezclas con tus artistas que se parecen.
	pedido.AlParecidos = func(origen string, l []descubrir.Parecido) {
		mayor := 1
		for _, x := range l {
			mayor = max(mayor, x.Puntaje)
		}
		m := make(map[string]float64, len(l))
		for _, x := range l {
			m[x.Nombre] = float64(x.Puntaje) / float64(mayor)
		}
		bib.GuardarParecidos(origen, m)
	}
	canciones, discos, err := descubrir.Generar(ctx, pedido)
	if err != nil {
		return err
	}
	return bib.AgregarDescubrimientos(append(canciones, discos...))
}
