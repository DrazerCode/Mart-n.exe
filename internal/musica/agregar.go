package musica

// Sección «Agregar» (0.10.7): enlaces de YouTube y videos del PC que pasan a la Colección.
//
// La cola vive aquí y en la base (biblioteca/audios.go), no en la página: sigue corriendo aunque se
// cambie de sección. Hay dos trabajadores, que se despiertan cuando llega algo y si no hay nada
// duermen: uno mira de qué trata cada audio (así los datos aparecen pronto y se pueden corregir) y
// el otro baja y convierte, de a uno. Lo que baja y convierte está en internal/extraer.

import (
	"context"
	"errors"
	"os"
	"path/filepath"
	"strings"
	"sync"
	"time"

	"github.com/DrazerCode/Mart-n.exe/internal/biblioteca"
	"github.com/DrazerCode/Mart-n.exe/internal/extraer"
	"github.com/DrazerCode/Mart-n.exe/internal/metadatos"
	"github.com/wailsapp/wails/v3/pkg/application"
)

const (
	EventoAgregar       = "musica:agregar"        // cambió la cola o el historial: la página la pide de nuevo
	EventoAgregarAvance = "musica:agregar-avance" // AvanceAudio
	EventoAgregarFin    = "musica:agregar-fin"    // FinAudio, para avisar en cualquier sección
)

// AvanceAudio: qué se está haciendo con un audio. Fase: herramientas, mirando, bajando,
// convirtiendo o guardando.
type AvanceAudio struct {
	ID     int64   `json:"id"`
	Fase   string  `json:"fase"`
	Avance float64 `json:"avance"` // 0 a 1
}

type FinAudio struct {
	Titulo   string `json:"titulo"`
	Problema string `json:"problema"`
}

// ColaAudio: todo lo que muestra la sección.
type ColaAudio struct {
	Listo     bool               `json:"listo"` // las herramientas ya están descargadas
	Pausada   bool               `json:"pausada"`
	Cola      []biblioteca.Audio `json:"cola"`
	Historial []biblioteca.Audio `json:"historial"`
	Activos   []AvanceAudio      `json:"activos"`
	// Canciones de la Colección que se llaman igual, por id del audio en cola.
	Coincidencias map[int64]biblioteca.Coincidencia `json:"coincidencias"`
}

type activo struct {
	avance   AvanceAudio
	cancelar context.CancelFunc
	avisado  time.Time
}

type agregador struct {
	mu        sync.Mutex
	pausada   bool
	activos   map[int64]*activo
	mirar     chan struct{}
	convertir chan struct{}
}

var emitirAgregar = func(evento string, datos any) {
	if app := application.Get(); app != nil {
		app.Event.Emit(evento, datos)
	}
}

// Lo que sale a internet o corre programas; se cambia en las pruebas.
var (
	mirarVideo    = extraer.Mirar
	mirarArchivo  = extraer.MirarArchivo
	portadaVideo  = extraer.Portada
	bajarVideo    = extraer.Bajar
	convertirAMP3 = extraer.AMP3
	prepararTodo  = extraer.Preparar
	trasAgregar   = (*Servicio).avisarCambio
)

func (s *Servicio) carpetaExtractor() string {
	return filepath.Join(s.carpetaDatos, "herramientas", "extractor")
}

// iniciarAgregador deja listos los trabajadores. Si quedó algo de la vez anterior, parte en pausa:
// la app no se pone a descargar sola al abrirse.
func (s *Servicio) iniciarAgregador() {
	g := &s.agregador
	g.activos = map[int64]*activo{}
	g.mirar, g.convertir = make(chan struct{}, 1), make(chan struct{}, 1)
	cola, _ := s.bib.ColaAudios()
	g.pausada = len(cola) > 0
	go s.trabajar(g.mirar, biblioteca.AudioNuevo, s.mirarAudio)
	go s.trabajar(g.convertir, biblioteca.AudioEspera, s.convertirAudio)
}

// trabajar hace, de a uno, lo que haya en ese estado, y duerme hasta que lo despierten.
func (s *Servicio) trabajar(aviso chan struct{}, estado string, hacer func(context.Context, biblioteca.Audio) error) {
	for {
		select {
		case <-s.ctx.Done():
			return
		case <-aviso:
		}
		for a, hay := s.siguienteAudio(estado); hay; a, hay = s.siguienteAudio(estado) {
			s.atender(a, hacer)
		}
	}
}

func (s *Servicio) siguienteAudio(estado string) (biblioteca.Audio, bool) {
	s.agregador.mu.Lock()
	pausada := s.agregador.pausada
	s.agregador.mu.Unlock()
	if pausada || s.ctx.Err() != nil {
		return biblioteca.Audio{}, false
	}
	cola, _ := s.bib.ColaAudios()
	for _, a := range cola {
		if a.Estado == estado {
			return a, true
		}
	}
	return biblioteca.Audio{}, false
}

func (s *Servicio) atender(a biblioteca.Audio, hacer func(context.Context, biblioteca.Audio) error) {
	g := &s.agregador
	ctx, cancelar := context.WithCancel(s.ctx)
	g.mu.Lock()
	g.activos[a.ID] = &activo{avance: AvanceAudio{ID: a.ID}, cancelar: cancelar}
	g.mu.Unlock()
	_, err := s.bib.Audio(a.ID) // ¿lo quitaron justo ahora?
	if err != nil {
		cancelar()
	} else {
		err = hacer(ctx, a)
	}
	cortado := ctx.Err() != nil
	cancelar()
	if err != nil && !cortado { // si se cortó, o lo quitó Martin o se cerró la app (y queda pendiente)
		s.bib.PonerEstadoAudio(a.ID, biblioteca.AudioError, err.Error(), 0)
		emitirAgregar(EventoAgregarFin, FinAudio{a.Titulo, err.Error()})
	}
	g.mu.Lock()
	delete(g.activos, a.ID)
	g.mu.Unlock()
	s.avisarAgregar()
}

// avisarAgregar despierta a los trabajadores y pide a la página que se ponga al día.
func (s *Servicio) avisarAgregar() {
	for _, c := range []chan struct{}{s.agregador.mirar, s.agregador.convertir} {
		select {
		case c <- struct{}{}:
		default: // ya tiene un aviso esperando
		}
	}
	emitirAgregar(EventoAgregar, nil)
}

func (s *Servicio) faseAudio(id int64, fase string, avance float64) {
	g := &s.agregador
	g.mu.Lock()
	x := g.activos[id]
	if x == nil {
		g.mu.Unlock()
		return
	}
	callar := x.avance.Fase == fase && avance < 1 && time.Since(x.avisado) < 250*time.Millisecond
	x.avance.Fase, x.avance.Avance = fase, avance
	if !callar {
		x.avisado = time.Now()
	}
	e := x.avance
	g.mu.Unlock()
	if !callar {
		emitirAgregar(EventoAgregarAvance, e)
	}
}

func (s *Servicio) avanceHerramientas(id int64) func(hecho, total int64) {
	return func(hecho, total int64) {
		if total > 0 {
			s.faseAudio(id, "herramientas", float64(hecho)/float64(total))
		}
	}
}

// conYtdlp: si falla por algo que no es del video, busca un yt-dlp más nuevo y prueba otra vez.
func (s *Servicio) conYtdlp(ctx context.Context, id int64, f func() error) error {
	err := f()
	var delVideo extraer.ErrVideo
	if err == nil || ctx.Err() != nil || errors.As(err, &delVideo) || !extraer.Renovar(ctx, s.carpetaExtractor(), s.avanceHerramientas(id)) {
		return err
	}
	return f()
}

// mirarAudio averigua título, artista, duración y portada. Si falta el artista o la canción ya
// está, la deja para revisar; si no, pasa sola a la espera.
func (s *Servicio) mirarAudio(ctx context.Context, a biblioteca.Audio) error {
	s.faseAudio(a.ID, "mirando", 0)
	if err := prepararTodo(ctx, s.carpetaExtractor(), s.avanceHerramientas(a.ID)); err != nil {
		return err
	}
	s.faseAudio(a.ID, "mirando", 0)
	if a.Video != "" {
		var i extraer.Info
		if err := s.conYtdlp(ctx, a.ID, func() (err error) { i, err = mirarVideo(ctx, s.carpetaExtractor(), a.Video); return }); err != nil {
			return err
		}
		a.Titulo, a.Artista, a.Disco, a.Anio, a.DuracionMs = i.Titulo, i.Artista, i.Disco, i.Anio, i.DuracionMs
		a.Portada = s.bib.GuardarPortadaAudio(portadaVideo(ctx, a.Video))
	} else {
		ms, err := mirarArchivo(ctx, s.carpetaExtractor(), a.Ruta)
		if err != nil {
			return err
		}
		a.DuracionMs = ms
	}
	if ctx.Err() != nil {
		return ctx.Err()
	}
	if err := s.bib.PonerDatosAudio(a); err != nil {
		return err
	}
	iguales, _ := s.bib.Coincidencias([]biblioteca.Audio{a})
	estado, problema := biblioteca.AudioEspera, ""
	switch {
	case strings.TrimSpace(a.Titulo) == "":
		estado, problema = biblioteca.AudioRevisar, "Falta el título"
	case strings.TrimSpace(a.Artista) == "":
		estado, problema = biblioteca.AudioRevisar, "Falta el artista"
	case iguales[a.ID].Misma:
		estado, problema = biblioteca.AudioRevisar, "Ya está en tu Colección"
	}
	return s.bib.PonerEstadoAudio(a.ID, estado, problema, 0)
}

// convertirAudio baja el audio (o usa el video del PC), lo pasa a MP3 y lo guarda en la Colección.
func (s *Servicio) convertirAudio(ctx context.Context, a biblioteca.Audio) error {
	if err := prepararTodo(ctx, s.carpetaExtractor(), s.avanceHerramientas(a.ID)); err != nil {
		return err
	}
	dir, err := os.MkdirTemp("", "audio-*")
	if err != nil {
		return err
	}
	defer os.RemoveAll(dir)
	entrada := a.Ruta
	if a.Video != "" {
		s.faseAudio(a.ID, "bajando", 0)
		err := s.conYtdlp(ctx, a.ID, func() (err error) {
			entrada, err = bajarVideo(ctx, s.carpetaExtractor(), a.Video, dir, func(v float64) { s.faseAudio(a.ID, "bajando", v) })
			return
		})
		if err != nil {
			return err
		}
	}
	s.faseAudio(a.ID, "convirtiendo", 0)
	mp3 := filepath.Join(dir, "listo.mp3")
	if err := convertirAMP3(ctx, s.carpetaExtractor(), entrada, mp3, a.DuracionMs, func(v float64) { s.faseAudio(a.ID, "convirtiendo", v) }); err != nil {
		return err
	}
	if ctx.Err() != nil {
		return ctx.Err()
	}
	s.faseAudio(a.ID, "guardando", 1)
	if a, err = s.bib.Audio(a.ID); err != nil { // Martin pudo corregir los datos mientras tanto
		return err
	}
	cancion, err := s.guardarAudio(mp3, a)
	if err != nil {
		return err
	}
	if err := s.bib.PonerEstadoAudio(a.ID, biblioteca.AudioListo, "", cancion); err != nil {
		return err
	}
	emitirAgregar(EventoAgregarFin, FinAudio{Titulo: a.Titulo})
	trasAgregar(s)
	return nil
}

func (s *Servicio) guardarAudio(mp3 string, a biblioteca.Audio) (int64, error) {
	o := func(v, si string) string {
		if v = strings.TrimSpace(v); v != "" {
			return v
		}
		return si
	}
	artista := o(a.Artista, "Artista desconocido")
	e := metadatos.Etiquetas{Titulo: a.Titulo, Artista: artista, ArtistaDisco: artista, Disco: o(a.Disco, "Sin disco"), Anio: a.Anio}
	var portada []byte
	if a.Portada != "" {
		portada, _ = os.ReadFile(s.bib.RutaPortada(a.Portada, 600))
	}
	// Va a un disco que ya está: toma todo lo del disco y conserva su título y su artista.
	if a.DiscoID != 0 {
		if d, err := s.bib.DatosDisco(a.DiscoID); err == nil {
			d.Etiquetas.Titulo, d.Etiquetas.Artista = e.Titulo, e.Artista
			if d.Etiquetas.Anio == 0 {
				d.Etiquetas.Anio = e.Anio
			}
			e = d.Etiquetas
			if len(d.Portada) > 0 {
				portada = d.Portada
			}
		}
	}
	if err := metadatos.Escribir(mp3, e, portada); err != nil {
		return 0, err
	}
	return s.bib.AgregarArchivo(mp3)
}

// ---------- Lo que llama la página ----------

func (s *Servicio) ColaAudio() (ColaAudio, error) {
	c := ColaAudio{Listo: extraer.Listo(s.carpetaExtractor()), Activos: []AvanceAudio{}}
	var err error
	if c.Cola, err = s.bib.ColaAudios(); err != nil {
		return c, err
	}
	if c.Historial, err = s.bib.HistorialAudios(); err != nil {
		return c, err
	}
	if c.Coincidencias, err = s.bib.Coincidencias(c.Cola); err != nil {
		return c, err
	}
	s.agregador.mu.Lock()
	defer s.agregador.mu.Unlock()
	c.Pausada = s.agregador.pausada && len(c.Cola) > 0
	for _, x := range s.agregador.activos {
		c.Activos = append(c.Activos, x.avance)
	}
	return c, nil
}

// ResultadoAgregar: qué pasó con los enlaces o videos.
type ResultadoAgregar struct {
	Agregados int `json:"agregados"`
	EnCola    int `json:"enCola"` // ya estaban
	Malos     int `json:"malos"`  // no eran de un video de YouTube
}

// AgregarEnlaces recibe uno o varios enlaces, separados por espacios, comas o renglones.
func (s *Servicio) AgregarEnlaces(texto string) (r ResultadoAgregar, err error) {
	if err := s.bib.PuedeAgregar(); err != nil {
		return r, err
	}
	for _, e := range strings.FieldsFunc(texto, func(c rune) bool { return strings.ContainsRune(" ,;\t\r\n", c) }) {
		id, err := extraer.Video(e)
		if err != nil {
			r.Malos++
			continue
		}
		if err := s.encolar(&r, id, "", "", ""); err != nil {
			return r, err
		}
	}
	s.arrancar(r)
	return r, nil
}

// ElegirVideos abre el diálogo para elegir videos o audios del PC.
func (s *Servicio) ElegirVideos() (r ResultadoAgregar, err error) {
	if err := s.bib.PuedeAgregar(); err != nil {
		return r, err
	}
	rutas, err := application.Get().Dialog.OpenFile().
		SetTitle("Elige los videos").
		CanChooseFiles(true).
		AddFilter("Video o audio", "*.mp4;*.mkv;*.mov;*.webm;*.avi;*.m4v;*.wmv;*.mpg;*.mpeg;*.3gp;*.ts;*.m4a;*.aac;*.opus;*.ogg;*.wav;*.wma").
		PromptForMultipleSelection()
	if err != nil {
		return r, nil
	}
	return s.agregarVideos(rutas)
}

func (s *Servicio) agregarVideos(rutas []string) (r ResultadoAgregar, err error) {
	for _, ruta := range rutas {
		artista, titulo := extraer.DelTitulo(strings.TrimSuffix(filepath.Base(ruta), filepath.Ext(ruta)), "")
		if err := s.encolar(&r, "", ruta, titulo, artista); err != nil {
			return r, err
		}
	}
	s.arrancar(r)
	return r, nil
}

func (s *Servicio) encolar(r *ResultadoAgregar, video, ruta, titulo, artista string) error {
	nuevo, err := s.bib.AgregarAudio(video, ruta, titulo, artista)
	if nuevo {
		r.Agregados++
	} else if err == nil {
		r.EnCola++
	}
	return err
}

func (s *Servicio) arrancar(r ResultadoAgregar) {
	if r.Agregados > 0 {
		s.PausarCola(false)
	}
}

// PausarCola: en pausa se termina lo que está en curso y no empieza nada más.
func (s *Servicio) PausarCola(si bool) {
	s.agregador.mu.Lock()
	s.agregador.pausada = si
	s.agregador.mu.Unlock()
	s.avisarAgregar()
}

// EditarAudio guarda los datos corregidos. Si estaba para revisar, pasa a la espera tal cual.
// discoID: el disco de la Colección elegido de la lista (0 = el nombre se escribió a mano).
func (s *Servicio) EditarAudio(id int64, titulo, artista, disco string, discoID int64) error {
	if strings.TrimSpace(titulo) == "" {
		return errors.New("falta el título")
	}
	a, err := s.bib.Audio(id)
	if err != nil {
		return err
	}
	if a.Estado != biblioteca.AudioRevisar && a.Estado != biblioteca.AudioEspera {
		return errors.New("ya no se puede cambiar aquí: hazlo desde Editar metadatos")
	}
	a.Titulo, a.Artista, a.Disco, a.DiscoID = titulo, artista, disco, discoID
	if err := s.bib.PonerDatosAudio(a); err != nil {
		return err
	}
	if a.Estado == biblioteca.AudioRevisar {
		if err := s.bib.PonerEstadoAudio(id, biblioteca.AudioEspera, "", 0); err != nil {
			return err
		}
	}
	s.avisarAgregar()
	return nil
}

// QuitarAudio lo saca de la cola (y corta lo que se esté haciendo) o del historial.
func (s *Servicio) QuitarAudio(id int64) error {
	err := s.bib.BorrarAudio(id) // primero esto: ver atender
	s.agregador.mu.Lock()
	if x := s.agregador.activos[id]; x != nil {
		x.cancelar()
	}
	s.agregador.mu.Unlock()
	s.avisarAgregar()
	return err
}

// ReintentarAudio vuelve a poner en la cola uno que falló.
func (s *Servicio) ReintentarAudio(id int64) error {
	a, err := s.bib.Audio(id)
	if err != nil {
		return err
	}
	if a.Estado != biblioteca.AudioError {
		return nil
	}
	estado := biblioteca.AudioNuevo
	if a.DuracionMs > 0 { // ya se había mirado: no se pisan los datos corregidos
		estado = biblioteca.AudioEspera
	}
	if err := s.bib.PonerEstadoAudio(id, estado, "", 0); err != nil {
		return err
	}
	s.PausarCola(false)
	return nil
}

func (s *Servicio) VaciarHistorialAudio() error {
	err := s.bib.VaciarHistorialAudios()
	s.avisarAgregar()
	return err
}
