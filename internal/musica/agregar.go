package musica

// Sección «Agregar» (0.10.7): enlaces de YouTube y archivos del PC que pasan a la Colección.
//
// La cola vive aquí y en la base (biblioteca/audios.go), no en la página: sigue corriendo aunque se
// cambie de sección. Hay dos trabajadores, que se despiertan cuando llega algo y si no hay nada
// duermen: uno mira de qué trata cada audio (así los datos aparecen pronto y se pueden corregir) y
// el otro baja y convierte, de a uno. Lo que baja y convierte está en internal/extraer.

import (
	"context"
	"errors"
	"io"
	"os"
	"path/filepath"
	"regexp"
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
	Pausa    string `json:"pausa"` // no terminó ninguno: la cola se pausó sola por esto
}

// ColaAudio: todo lo que muestra la sección.
type ColaAudio struct {
	Listo     bool               `json:"listo"` // las herramientas ya están descargadas
	Pausada   bool               `json:"pausada"`
	Motivo    string             `json:"motivo"` // por qué se pausó sola ("" = la pausó Martin)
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
	motivo    string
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
	mirarLista    = extraer.MirarLista
	portadaVideo  = extraer.Portada
	bajarVideo    = extraer.Bajar
	convertirAMP3 = extraer.AMP3
	prepararTodo  = extraer.Preparar
	trasAgregar   = (*Servicio).avisarCambio
)

// Con muchos videos en la cola se descansa entre uno y otro: pedirlos de corrido hace que YouTube
// sospeche y los frene todos. Se cambia en las pruebas.
var descanso = 4 * time.Second

const muchosVideos = 10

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
			if a.Video != "" && s.videosEnCola() >= muchosVideos {
				select {
				case <-s.ctx.Done():
				case <-time.After(descanso):
				}
			}
		}
	}
}

func (s *Servicio) videosEnCola() (n int) {
	cola, _ := s.bib.ColaAudios()
	for _, a := range cola {
		if a.Video != "" {
			n++
		}
	}
	return n
}

// frenarCola la pausa porque YouTube bloqueó las descargas. Lo que se estaba haciendo queda
// pendiente: al continuar se intenta de nuevo.
func (s *Servicio) frenarCola(motivo string) {
	g := &s.agregador
	g.mu.Lock()
	primera := g.motivo == ""
	g.pausada, g.motivo = true, motivo
	g.mu.Unlock()
	if primera { // los dos trabajadores pueden toparse con lo mismo
		emitirAgregar(EventoAgregarFin, FinAudio{Pausa: motivo})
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
	if errors.Is(err, extraer.ErrBloqueo) && !cortado {
		s.frenarCola(err.Error())
	} else if err != nil && !cortado { // si se cortó, o lo quitó Martin o se cerró la app (y queda pendiente)
		s.bib.PonerEstadoAudio(a.ID, biblioteca.AudioError, err.Error(), 0)
		emitirAgregar(EventoAgregarFin, FinAudio{Titulo: a.Titulo, Problema: err.Error()})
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
	if !esDirecto(a) {
		if err := prepararTodo(ctx, s.carpetaExtractor(), s.avanceHerramientas(a.ID)); err != nil {
			return err
		}
		s.faseAudio(a.ID, "mirando", 0)
	}
	if esDirecto(a) {
		if _, err := os.Stat(a.Ruta); err != nil {
			return errors.New("no se encuentra el archivo")
		}
	} else if a.Video != "" {
		var i extraer.Info
		if err := s.conYtdlp(ctx, a.ID, func() (err error) { i, err = mirarVideo(ctx, s.carpetaExtractor(), a.Video); return }); err != nil {
			return err
		}
		if a.Provisorio { // lo de la lista solo sirve si el video no dice nada mejor
			a.Titulo, a.Artista = primero(i.Titulo, a.Titulo), primero(i.Artista, a.Artista)
		}
		// Lo que ya venía (de una recomendación del Descubridor) manda.
		a.Titulo, a.Artista, a.Disco = primero(a.Titulo, i.Titulo), primero(a.Artista, i.Artista), primero(a.Disco, i.Disco)
		if a.Anio == 0 {
			a.Anio = i.Anio
		}
		a.DuracionMs = i.DuracionMs
		if a.Portada == "" {
			a.Portada = s.bib.GuardarPortadaAudio(portadaVideo(ctx, a.Video))
		}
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
	if !esDirecto(a) {
		if err := prepararTodo(ctx, s.carpetaExtractor(), s.avanceHerramientas(a.ID)); err != nil {
			return err
		}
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
	archivo := filepath.Join(dir, "listo.mp3")
	if esDirecto(a) { // una copia: el original se queda donde está
		archivo = filepath.Join(dir, "listo"+strings.ToLower(filepath.Ext(a.Ruta)))
		if err := copiarArchivo(a.Ruta, archivo); err != nil {
			return err
		}
	} else {
		s.faseAudio(a.ID, "convirtiendo", 0)
		if err := convertirAMP3(ctx, s.carpetaExtractor(), entrada, archivo, a.DuracionMs, func(v float64) { s.faseAudio(a.ID, "convirtiendo", v) }); err != nil {
			return err
		}
	}
	if ctx.Err() != nil {
		return ctx.Err()
	}
	s.faseAudio(a.ID, "guardando", 1)
	if a, err = s.bib.Audio(a.ID); err != nil { // Martin pudo corregir los datos mientras tanto
		return err
	}
	cancion, err := s.guardarAudio(archivo, a)
	if err != nil {
		return err
	}
	if a.MarcaID != 0 { // si la marca se borró justo ahora, la canción igual quedó bien
		if _, err := s.bib.AgregarALista(a.MarcaID, []int64{cancion}); err == nil {
			emitirAgregar(EventoListas, nil)
		}
	}
	if err := s.bib.PonerEstadoAudio(a.ID, biblioteca.AudioListo, "", cancion); err != nil {
		return err
	}
	emitirAgregar(EventoAgregarFin, FinAudio{Titulo: a.Titulo})
	trasAgregar(s)
	return nil
}

func primero(v ...string) string {
	for _, x := range v {
		if x = strings.TrimSpace(x); x != "" {
			return x
		}
	}
	return ""
}

func copiarArchivo(de, a string) error {
	in, err := os.Open(de)
	if err != nil {
		return errors.New("no se encuentra el archivo")
	}
	defer in.Close()
	out, err := os.Create(a)
	if err != nil {
		return err
	}
	_, err = io.Copy(out, in)
	if e := out.Close(); err == nil {
		err = e
	}
	return err
}

// guardarAudio le pone las etiquetas y lo mueve a la Colección. Un MP3 o FLAC que ya traía las
// suyas conserva lo demás: número de pista, género, su portada…
func (s *Servicio) guardarAudio(archivo string, a biblioteca.Audio) (int64, error) {
	antes, err := metadatos.Leer(archivo)
	if err != nil {
		return 0, err
	}
	e := antes
	e.Titulo, e.Artista, e.Disco = a.Titulo, primero(a.Artista, "Artista desconocido"), primero(a.Disco, "Sin disco")
	if antes.ArtistaDisco == "" || antes.Disco != e.Disco {
		e.ArtistaDisco = e.Artista
	}
	if a.Anio != 0 {
		e.Anio = a.Anio
	}
	var portada []byte
	if a.Portada != "" && !antes.Portada {
		portada, _ = os.ReadFile(s.bib.RutaPortada(a.Portada, 600))
	}
	// Va a un disco que ya está: toma todo lo del disco y conserva lo de la canción.
	if a.DiscoID != 0 {
		if d, err := s.bib.DatosDisco(a.DiscoID); err == nil {
			de := d.Etiquetas
			e.Disco, e.ArtistaDisco = de.Disco, de.ArtistaDisco
			e.Genero, e.Sello = primero(de.Genero, e.Genero), primero(de.Sello, e.Sello)
			if de.Anio != 0 {
				e.Anio = de.Anio
			}
			if de.TotalDiscos != 0 {
				e.TotalDiscos = de.TotalDiscos
			}
			if len(d.Portada) > 0 {
				portada = d.Portada
			}
		}
	}
	if err := metadatos.Escribir(archivo, e, portada); err != nil {
		return 0, err
	}
	return s.bib.AgregarArchivo(archivo)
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
	if c.Pausada {
		c.Motivo = s.agregador.motivo
	}
	for _, x := range s.agregador.activos {
		c.Activos = append(c.Activos, x.avance)
	}
	return c, nil
}

// ResultadoAgregar: qué pasó con los enlaces o archivos.
type ResultadoAgregar struct {
	Agregados int `json:"agregados"`
	EnCola    int `json:"enCola"` // ya estaban
	Malos     int `json:"malos"`  // no eran de un video de YouTube
}

// AgregarEnlaces recibe uno o varios enlaces, separados por espacios, comas o renglones.
// para: la recomendación del Descubridor que se está consiguiendo (0 = ninguna).
func (s *Servicio) AgregarEnlaces(texto string, para int64) (r ResultadoAgregar, err error) {
	if err := s.bib.PuedeAgregar(); err != nil {
		return r, err
	}
	var lista []biblioteca.Audio
	for _, e := range partirEnlaces(texto) {
		id, err := extraer.Video(e)
		if err != nil {
			r.Malos++
			continue
		}
		lista = append(lista, biblioteca.Audio{Video: id})
	}
	return r, s.encolar(&r, lista, para)
}

// ElegirArchivos abre el diálogo para elegir audios o videos del PC.
func (s *Servicio) ElegirArchivos(para int64) (r ResultadoAgregar, err error) {
	if err := s.bib.PuedeAgregar(); err != nil {
		return r, err
	}
	rutas, err := application.Get().Dialog.OpenFile().
		SetTitle("Elige los archivos").
		CanChooseFiles(true).
		AddFilter("Audio o video", "*.mp3;*.flac;*.m4a;*.aac;*.opus;*.ogg;*.wav;*.wma;*.mp4;*.mkv;*.mov;*.webm;*.avi;*.m4v;*.wmv;*.mpg;*.mpeg;*.3gp;*.ts").
		PromptForMultipleSelection()
	if err != nil {
		return r, nil
	}
	return s.agregarArchivos(rutas, para)
}

// esDirecto: MP3 y FLAC entran tal cual, con sus etiquetas; convertirlos solo les quitaría calidad.
func esDirecto(a biblioteca.Audio) bool { return a.Video == "" && metadatos.SePuedeEditar(a.Ruta) }

var numeroDePista = regexp.MustCompile(`^\d{1,3}[\s._-]+`)

func (s *Servicio) agregarArchivos(rutas []string, para int64) (r ResultadoAgregar, err error) {
	var lista []biblioteca.Audio
	for _, ruta := range rutas {
		a := biblioteca.Audio{Ruta: ruta}
		if esDirecto(a) {
			if e, err := metadatos.Leer(ruta); err == nil {
				a.Titulo, a.Artista, a.Disco, a.Anio = e.Titulo, e.Artista, e.Disco, e.Anio
				a.Portada = s.bib.GuardarPortadaAudio(metadatos.LeerPortada(ruta))
			}
		}
		// Lo que no diga el archivo, de su nombre: «01 Artista - Título».
		nombre := strings.TrimSuffix(filepath.Base(ruta), filepath.Ext(ruta))
		if n := numeroDePista.ReplaceAllString(nombre, ""); n != "" {
			nombre = n
		}
		artista, titulo := extraer.DelTitulo(nombre, "")
		if a.Titulo == "" {
			a.Titulo = titulo
		}
		if a.Artista == "" {
			a.Artista = artista
		}
		lista = append(lista, a)
	}
	return r, s.encolar(&r, lista, para)
}

// encolar pone los audios en la cola. Si son para una recomendación, llevan sus datos: de una
// canción, todos; de un disco, el artista, el disco, el año y la portada.
func (s *Servicio) encolar(r *ResultadoAgregar, lista []biblioteca.Audio, para int64) error {
	if para != 0 && len(lista) > 0 {
		d, err := s.bib.Descubrimiento(para)
		if err != nil {
			return errors.New("esa recomendación ya no está")
		}
		portada := s.bib.GuardarPortadaAudio(portadaApple(s.ctx, d.Portada))
		for i := range lista {
			a := &lista[i]
			if a.Provisorio { // el título lo dirá el video; el artista ya se sabe
				a.Titulo, a.Provisorio = "", false
			}
			a.Artista, a.Disco = d.Artista, d.Disco
			if d.Tipo == "disco" {
				a.Disco = d.Titulo
			} else if len(lista) == 1 {
				a.Titulo = d.Titulo
			}
			if d.Anio != 0 {
				a.Anio = d.Anio
			}
			if portada != "" {
				a.Portada = portada
			}
		}
	}
	for _, a := range lista {
		nuevo, err := s.bib.AgregarAudio(a)
		if err != nil {
			return err
		}
		if nuevo {
			r.Agregados++
		} else {
			r.EnCola++
		}
	}
	s.arrancar(*r)
	return nil
}

func (s *Servicio) arrancar(r ResultadoAgregar) {
	if r.Agregados > 0 {
		s.PausarCola(false)
	}
}

// PausarCola: en pausa se termina lo que está en curso y no empieza nada más.
func (s *Servicio) PausarCola(si bool) {
	s.agregador.mu.Lock()
	s.agregador.pausada, s.agregador.motivo = si, ""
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
