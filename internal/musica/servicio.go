// Paquete musica: conecta la biblioteca (internal/biblioteca) con la interfaz.
// Todo método público de Servicio se puede llamar desde JavaScript como
// llamar("musica.Servicio.<Método>", ...).
package musica

import (
	"context"
	"encoding/base64"
	"encoding/binary"
	"encoding/json"
	"errors"
	"io"
	"io/fs"
	"net/http"
	"os"
	"path/filepath"
	"strconv"
	"strings"
	"sync"
	"sync/atomic"
	"time"

	"github.com/DrazerCode/Mart-n.exe/internal/biblioteca"
	"github.com/DrazerCode/Mart-n.exe/internal/metadatos"
	"github.com/DrazerCode/Mart-n.exe/internal/remoto"
	"github.com/DrazerCode/Mart-n.exe/internal/salidas"
	qrcode "github.com/skip2/go-qrcode"
	"github.com/wailsapp/wails/v3/pkg/application"
)

// Eventos que la interfaz puede escuchar.
const (
	EventoProgreso = "musica:progreso" // mientras se leen archivos: {leidos, total}
	EventoCambio   = "musica:cambio"   // la colección cambió: {canciones, discos, artistas}
	EventoListas   = "musica:listas"   // alguna lista cambió (p. ej. algo salió de Pendientes)
	EventoEntrada  = "musica:entrada"  // llegó música por la carpeta de entrada: {movidas, repetidas, fallidas}
	EventoVolumen  = "musica:volumen"  // avance de la nivelación de volumen: {listas, pendientes, fallidas}
	EventoRemoto   = "musica:remoto"   // orden desde el teléfono (v0.5): {accion, valor}
)

type Servicio struct {
	carpetaDatos string
	interfaz     fs.FS            // archivos de la interfaz (la página del teléfono sale de aquí)
	remoto       *remoto.Servidor // control desde el iPhone/iPad
	bib          *biblioteca.Biblioteca
	ctx          context.Context
	cancelar     context.CancelFunc
	nuevos       buscadorNuevos // música nueva del Descubridor (descubrir.go)
	muestras     muestrasRecientes
	mezclas      struct {
		mu      sync.Mutex
		semilla uint64
		lista   []biblioteca.Mezcla
	}
	aviso      avisoCambio    // junta los avisos de «la colección cambió» (ver avisarCambio)
	analizando atomic.Bool    // hay un análisis de volumen en curso
	otraVez    atomic.Bool    // llegaron canciones nuevas mientras se analizaba
	arreglo    arreglador     // arreglo automático de metadatos (arreglo.go)
	letras     buscadorLetras // letras automáticas (letras.go)
	portadas   mejorador      // portadas mejoradas (portadas.go)
	acordes    detector       // acordes desde el audio (acordes.go)
	separador  preparador     // IA para quitar la voz del karaoke (sinvoz.go)
	agregador  agregador      // cola de «Agregar» (agregar.go)

	muSalida    sync.Mutex
	transmision *salidas.Transmision // aparato de la red elegido como salida (nil = ninguno)
}

func NuevoServicio(carpetaDatos string, interfaz fs.FS) *Servicio {
	return &Servicio{carpetaDatos: carpetaDatos, interfaz: interfaz}
}

// ServiceStartup lo llama Wails al abrir la app: abre la base y empieza a vigilar las carpetas.
func (s *Servicio) ServiceStartup(ctx context.Context, _ application.ServiceOptions) error {
	bib, err := biblioteca.Abrir(s.carpetaDatos)
	if err != nil {
		return err
	}
	s.bib = bib
	s.remoto = remoto.Nuevo(s.carpetaDatos, s.interfaz, fuenteRemoto{bib, s}, func(o remoto.Orden) {
		application.Get().Event.Emit(EventoRemoto, o)
	})
	s.remoto.Iniciar()
	ctx, s.cancelar = context.WithCancel(ctx)
	s.ctx = ctx
	s.iniciarAgregador()
	go func() {
		s.Releer() // al abrir: leer lo que cambió mientras la app estaba cerrada
		s.analizar()
		s.arreglar()
		s.buscarLetras()
		s.mejorarPortadas()
		s.detectarAcordes()
		go s.vigilarSinVoz(ctx)
		go bib.VigilarEntrada(ctx, s.alImportar)
		bib.Vigilar(ctx, func(biblioteca.Resultado) { s.avisarCambio() })
	}()
	return nil
}

// ServiceShutdown lo llama Wails al cerrar.
func (s *Servicio) ServiceShutdown() error {
	s.SoltarParlante()
	if s.remoto != nil {
		s.remoto.Cerrar()
	}
	if s.cancelar != nil {
		s.cancelar()
	}
	if s.bib != nil {
		return s.bib.Cerrar()
	}
	return nil
}

// avisoCambio junta los avisos: el arreglo automático y las portadas cambian un disco
// tras otro, y cada aviso hace que la página abierta se vuelva a dibujar. El primero
// sale al tiro; los que llegan dentro de EsperaAviso se juntan en uno solo al final.
type avisoCambio struct {
	mu        sync.Mutex
	ultimo    time.Time
	pendiente bool
}

// EsperaAviso es el mínimo entre dos avisos de cambio a la interfaz.
var EsperaAviso = 2 * time.Second

func (s *Servicio) avisarCambio() {
	s.emitirCambio()
	s.analizar()     // canciones nuevas: medir su volumen
	s.arreglar()     // y arreglar sus metadatos
	s.buscarLetras() // y buscar sus letras
	s.mejorarPortadas()
	s.detectarAcordes() // y sus acordes
}

func (s *Servicio) emitirCambio() {
	a := &s.aviso
	a.mu.Lock()
	if a.pendiente {
		a.mu.Unlock()
		return // ya hay uno esperando: ese llevará el resumen al día
	}
	if falta := EsperaAviso - time.Since(a.ultimo); falta > 0 {
		a.pendiente = true
		a.mu.Unlock()
		time.AfterFunc(falta, func() {
			a.mu.Lock()
			a.pendiente = false
			a.mu.Unlock()
			s.emitirCambio()
		})
		return
	}
	a.ultimo = time.Now()
	a.mu.Unlock()
	if r, err := s.bib.Resumen(); err == nil {
		emitirAviso(r)
	}
}

// emitirAviso manda el resumen a la interfaz (variable para las pruebas).
var emitirAviso = func(r any) { application.Get().Event.Emit(EventoCambio, r) }

// analizar mide en segundo plano el volumen de las canciones que aún no lo tienen
// (ver biblioteca/nivelacion.go). Si ya hay un análisis en curso, al terminar da otra vuelta.
func (s *Servicio) analizar() {
	if s.ctx == nil {
		return
	}
	if !s.analizando.CompareAndSwap(false, true) {
		s.otraVez.Store(true)
		return
	}
	go func() {
		defer s.analizando.Store(false)
		for {
			s.otraVez.Store(false)
			s.bib.AnalizarVolumen(s.ctx, func(e biblioteca.EstadoVolumen) {
				application.Get().Event.Emit(EventoVolumen, e)
			})
			if !s.otraVez.Load() || s.ctx.Err() != nil {
				return
			}
		}
	}()
}

// ---------- Remoto (v0.5): el iPhone o el iPad como control ----------

// InfoRemoto: si está encendido, la dirección para el teléfono y su código QR (imagen PNG en data URL).
type InfoRemoto struct {
	remoto.Info
	QR string `json:"qr"`
}

func (s *Servicio) infoRemoto(i remoto.Info) InfoRemoto {
	r := InfoRemoto{Info: i}
	if i.URL != "" {
		if png, err := qrcode.Encode(i.URL, qrcode.Medium, 320); err == nil {
			r.QR = "data:image/png;base64," + base64.StdEncoding.EncodeToString(png)
		}
	}
	return r
}

func (s *Servicio) Remoto() InfoRemoto               { return s.infoRemoto(s.remoto.Info()) }
func (s *Servicio) ActivarRemoto(si bool) InfoRemoto { return s.infoRemoto(s.remoto.Activar(si)) }
func (s *Servicio) NuevaClaveRemoto() InfoRemoto     { return s.infoRemoto(s.remoto.NuevaClave()) }

// PublicarRemoto: la interfaz entrega su estado (lo que suena, la cola…) para los teléfonos.
// Devuelve si hay alguno mirando (si no, la interfaz deja de mandar hasta que llegue uno).
func (s *Servicio) PublicarRemoto(estado json.RawMessage) bool {
	s.remoto.Publicar(estado)
	return s.remoto.Escuchando()
}

// ---------- Salidas (v0.4): aparatos de la red (AirPlay, Google Cast, DLNA) ----------

// BuscarParlantes escucha la red 3 segundos y devuelve los aparatos que se anuncian.
func (s *Servicio) BuscarParlantes() ([]salidas.Parlante, error) {
	return salidas.Buscar(s.ctx, 3*time.Second)
}

// ProbarParlante hace sonar un «ding-dong» en el parlante (al 40 % de volumen).
func (s *Servicio) ProbarParlante(p salidas.Parlante) error {
	return salidas.Probar(s.ctx, p, 40)
}

// UsarParlante elige el parlante como salida de la app: desde ahí la interfaz le
// manda el sonido por /medios/salida. Si no responde donde estaba (cambió de IP),
// se busca de nuevo por su nombre. «retraso»: segundos de colchón del parlante
// (Sonido › Retraso; 0 = 1,5 s). Devuelve el parlante tal como quedó conectado.
func (s *Servicio) UsarParlante(p salidas.Parlante, volumen, retraso float64) (salidas.Parlante, error) {
	s.SoltarParlante()
	ctx, cancelar := context.WithTimeout(s.ctx, 15*time.Second)
	defer cancelar()
	t, err := salidas.Transmitir(s.ctx, p, volumen, retraso)
	if err != nil {
		encontrados, _ := salidas.Buscar(ctx, 3*time.Second)
		for _, otro := range encontrados {
			if otro.Nombre == p.Nombre && otro.Protocolo == p.Protocolo && (otro.IP != p.IP || otro.Puerto != p.Puerto) {
				p = otro
				t, err = salidas.Transmitir(s.ctx, p, volumen, retraso)
				break
			}
		}
	}
	if err != nil {
		return p, err
	}
	s.muSalida.Lock()
	s.transmision = t
	s.muSalida.Unlock()
	return p, nil
}

// SoltarParlante deja de mandar sonido al parlante (vuelve a sonar en el PC).
func (s *Servicio) SoltarParlante() error {
	s.muSalida.Lock()
	t := s.transmision
	s.transmision = nil
	s.muSalida.Unlock()
	if t == nil {
		return nil
	}
	return t.Cerrar()
}

// VolumenParlante cambia el volumen del parlante (0 a 100).
func (s *Servicio) VolumenParlante(pct float64) error {
	if t := s.parlante(); t != nil {
		return t.Volumen(pct)
	}
	return nil
}

// PausarParlante y ReanudarParlante: la app se pausó o volvió a sonar.
func (s *Servicio) PausarParlante() error {
	if t := s.parlante(); t != nil {
		return t.Pausar()
	}
	return nil
}

func (s *Servicio) ReanudarParlante() error {
	if t := s.parlante(); t != nil {
		return t.Reanudar()
	}
	return nil
}

// VaciarParlante bota lo que el parlante tiene guardado (al adelantar o cambiar de canción).
func (s *Servicio) VaciarParlante() error {
	if t := s.parlante(); t != nil {
		return t.Vaciar()
	}
	return nil
}

func (s *Servicio) parlante() *salidas.Transmision {
	s.muSalida.Lock()
	defer s.muSalida.Unlock()
	return s.transmision
}

// recibirSalida: POST /medios/salida con muestras de 16 bits (little endian, estéreo
// intercalado, 44,1 kHz). 410 = no hay parlante o se cortó (la interfaz vuelve al PC).
func (s *Servicio) recibirSalida(w http.ResponseWriter, r *http.Request) {
	t := s.parlante()
	if t == nil || r.Method != http.MethodPost {
		http.Error(w, "sin parlante", http.StatusGone)
		return
	}
	datos, err := io.ReadAll(io.LimitReader(r.Body, 1<<20))
	if err != nil {
		http.Error(w, err.Error(), http.StatusBadRequest)
		return
	}
	muestras := make([]int16, len(datos)/2)
	for i := range muestras {
		muestras[i] = int16(binary.LittleEndian.Uint16(datos[i*2:]))
	}
	if err := t.Escribir(muestras); err != nil {
		http.Error(w, err.Error(), http.StatusGone)
		return
	}
	w.WriteHeader(http.StatusNoContent)
}

// EstadoVolumen: cuántas canciones ya tienen su nivelación de volumen.
func (s *Servicio) EstadoVolumen() (biblioteca.EstadoVolumen, error) { return s.bib.EstadoVolumen() }

func (s *Servicio) avisarProgreso(p biblioteca.Progreso) {
	application.Get().Event.Emit(EventoProgreso, p)
}

// ---------- Métodos para la interfaz ----------

func (s *Servicio) Resumen() (biblioteca.Resumen, error) { return s.bib.Resumen() }

// Inicio: lo que muestra la página de inicio de Música.
func (s *Servicio) Inicio() (biblioteca.Inicio, error) { return s.bib.Inicio(time.Now()) }

// LoMasEscuchado: canciones, artistas y discos que más sonaron desde una fecha y antes de otra (Unix).
func (s *Servicio) LoMasEscuchado(desde, hasta int64) (biblioteca.MasEscuchado, error) {
	return s.bib.LoMasEscuchado(desde, hasta)
}

// Descubrir: la página Descubridor (v0.8). La elección cambia cada día; vuelta > 0 es
// «Actualizar» (otra elección el mismo día).
func (s *Servicio) Descubrir(vuelta int) (biblioteca.Descubrimientos, error) {
	ahora := time.Now()
	dia := uint64(ahora.Year())*1000 + uint64(ahora.YearDay())
	return s.bib.Descubrir(ahora, dia*1000+uint64(max(0, vuelta)))
}

// Mezclas: las listas que se arman solas en el Descubridor (v0.8, etapa 3). Se guardan
// por día y vuelta: así no cambian mientras escuchas (cada escucha mueve tus gustos).
func (s *Servicio) Mezclas(vuelta int) ([]biblioteca.Mezcla, error) {
	ahora := time.Now()
	dia := uint64(ahora.Year())*1000 + uint64(ahora.YearDay())
	semilla := dia*1000 + uint64(max(0, vuelta))
	s.mezclas.mu.Lock()
	defer s.mezclas.mu.Unlock()
	if s.mezclas.lista != nil && s.mezclas.semilla == semilla {
		return s.mezclas.lista, nil
	}
	l, err := s.bib.Mezclas(ahora, semilla)
	if err == nil && len(l) > 0 { // vacía (colección recién agregada): se vuelve a intentar
		s.mezclas.semilla, s.mezclas.lista = semilla, l
	}
	return l, err
}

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

// PapeleraPara dice si el archivo de esa canción podrá recuperarse de la Papelera.
func (s *Servicio) PapeleraPara(cancion int64) (bool, error) { return s.bib.PapeleraPara(cancion) }

// EliminarCancion la manda a la Papelera (definitivo = borrar para siempre) y la saca de la Colección.
func (s *Servicio) EliminarCancion(cancion int64, definitivo bool) error {
	err := s.bib.Eliminar(cancion, definitivo)
	if err == nil {
		os.Remove(s.rutaSinVoz(cancion)) // su pista de karaoke, si tenía
	}
	s.emitirCambio() // también si falló: pudo irse solo el gemelo FLAC
	return err
}

// ---------- Listas ----------

func (s *Servicio) avisarListas() { application.Get().Event.Emit(EventoListas, nil) }

func (s *Servicio) Listas() ([]biblioteca.Lista, error) { return s.bib.Listas() }

func (s *Servicio) CancionesDeLista(id int64) ([]biblioteca.Cancion, error) {
	return s.bib.CancionesDeLista(id)
}

// CrearLista crea una lista manual; si vienen canciones, las agrega de una vez.
func (s *Servicio) CrearLista(nombre string, canciones []int64) (int64, error) {
	id, err := s.bib.CrearLista(nombre)
	if err == nil && len(canciones) > 0 {
		_, err = s.bib.AgregarALista(id, canciones)
	}
	s.avisarListas()
	return id, err
}

func (s *Servicio) RenombrarLista(id int64, nombre string) error {
	defer s.avisarListas()
	return s.bib.RenombrarLista(id, nombre)
}

func (s *Servicio) BorrarLista(id int64) error {
	defer s.avisarListas()
	return s.bib.BorrarLista(id)
}

// AgregarALista devuelve cuántas canciones se agregaron (las repetidas se saltan).
func (s *Servicio) AgregarALista(id int64, canciones []int64) (int, error) {
	defer s.avisarListas()
	return s.bib.AgregarALista(id, canciones)
}

func (s *Servicio) QuitarDeLista(id int64, canciones []int64) error {
	defer s.avisarListas()
	return s.bib.QuitarDeLista(id, canciones)
}

func (s *Servicio) OrdenarLista(id int64, canciones []int64) error {
	defer s.avisarListas()
	return s.bib.OrdenarLista(id, canciones)
}

func (s *Servicio) ListasDeCancion(cancion int64) ([]int64, error) {
	return s.bib.ListasDeCancion(cancion)
}

// ---------- Marcas ----------
// Ponerlas y quitarlas es AgregarALista y QuitarDeLista: una marca es un tipo de lista.

// MarcasDe: todas las marcas, y cuántas de esas canciones tiene cada una.
func (s *Servicio) MarcasDe(canciones []int64) ([]biblioteca.MarcaDe, error) {
	return s.bib.MarcasDe(canciones)
}

func (s *Servicio) MarcasPorCancion() (map[int64][]string, error) { return s.bib.MarcasPorCancion() }

// CrearMarca crea la marca (o usa la que ya se llama así) y se la pone a esas canciones.
func (s *Servicio) CrearMarca(nombre string, canciones []int64) (int64, error) {
	defer s.avisarListas()
	id, err := s.bib.CrearMarca(nombre)
	if err == nil && len(canciones) > 0 {
		_, err = s.bib.AgregarALista(id, canciones)
	}
	return id, err
}

// ConvertirLista pasa una lista manual a marca, o de vuelta.
func (s *Servicio) ConvertirLista(id int64, aMarca bool) error {
	defer s.avisarListas()
	return s.bib.ConvertirLista(id, aMarca)
}

// QuitarDePendientes: la llama el reproductor cuando una canción se escuchó entera.
func (s *Servicio) QuitarDePendientes(cancion int64) (bool, error) {
	quitada, err := s.bib.QuitarDePendientes(cancion)
	if quitada {
		s.avisarListas()
	}
	return quitada, err
}

// ---------- Estrellas y listas inteligentes ----------

// MarcarFavoritas pone o saca canciones de la lista fija «Favoritas».
// Devuelve cuántas cambiaron.
func (s *Servicio) MarcarFavoritas(canciones []int64, si bool) (int, error) {
	defer s.avisarListas()
	return s.bib.MarcarFavoritas(canciones, si)
}

// Calificar pone de 0 a 5 estrellas (las listas inteligentes pueden cambiar).
func (s *Servicio) Calificar(cancion int64, estrellas int) error {
	defer s.avisarListas()
	return s.bib.Calificar(cancion, estrellas)
}

// CamposInteligentes: campos y operaciones para el editor de reglas.
func (s *Servicio) CamposInteligentes() []biblioteca.CampoRegla { return biblioteca.CamposInteligentes }

func (s *Servicio) CrearListaInteligente(nombre string, r biblioteca.Reglas) (int64, error) {
	defer s.avisarListas()
	return s.bib.CrearListaInteligente(nombre, r)
}

func (s *Servicio) CambiarReglas(id int64, r biblioteca.Reglas) error {
	defer s.avisarListas()
	return s.bib.CambiarReglas(id, r)
}

func (s *Servicio) ReglasDeLista(id int64) (biblioteca.Reglas, error) { return s.bib.ReglasDeLista(id) }

// ProbarReglas: vista previa mientras se editan las reglas (no guarda nada).
func (s *Servicio) ProbarReglas(r biblioteca.Reglas) ([]biblioteca.Cancion, error) {
	return s.bib.ProbarReglas(r)
}

// ---------- Carpeta de entrada ----------

// ---------- Editar metadatos (v0.6) ----------

// FichaDisco: el disco y las etiquetas de sus canciones, leídas de los archivos.
func (s *Servicio) FichaDisco(disco int64) (biblioteca.FichaDisco, error) {
	return s.bib.FichaDisco(disco)
}

// DatosDeDisco: los datos y la portada de un disco de la Colección, para ponérselos a otras canciones.
type DatosDeDisco struct {
	Etiquetas metadatos.Etiquetas `json:"etiquetas"`
	Portada   *PortadaElegida     `json:"portada"`
}

func (s *Servicio) DatosDeDisco(disco int64) (r DatosDeDisco, err error) {
	d, err := s.bib.DatosDisco(disco)
	if err != nil {
		return r, err
	}
	r.Etiquetas = d.Etiquetas
	if len(d.Portada) > 0 {
		if lista, ancho, alto, err := metadatos.PrepararPortada(d.Portada); err == nil {
			r.Portada = &PortadaElegida{Datos: lista, Tipo: http.DetectContentType(lista), Ancho: ancho, Alto: alto}
		}
	}
	return r, nil
}

// PortadaElegida: imagen lista para incrustar (en JSON, Datos viaja en base64).
type PortadaElegida struct {
	Datos []byte `json:"datos"`
	Tipo  string `json:"tipo"`
	Ancho int    `json:"ancho"`
	Alto  int    `json:"alto"`
}

// ElegirPortada abre el diálogo para elegir una imagen. nil si se canceló.
func (s *Servicio) ElegirPortada() (*PortadaElegida, error) {
	ruta, err := application.Get().Dialog.OpenFile().
		SetTitle("Elige la portada").
		AddFilter("Imágenes", "*.jpg;*.jpeg;*.png;*.webp;*.gif").
		CanChooseFiles(true).
		PromptForSingleSelection()
	if err != nil || ruta == "" {
		return nil, nil
	}
	datos, err := os.ReadFile(ruta)
	if err != nil {
		return nil, err
	}
	lista, ancho, alto, err := metadatos.PrepararPortada(datos)
	if err != nil {
		return nil, err
	}
	return &PortadaElegida{Datos: lista, Tipo: http.DetectContentType(lista), Ancho: ancho, Alto: alto}, nil
}

// GuardarMetadatos escribe en los archivos y actualiza la Colección.
func (s *Servicio) GuardarMetadatos(disco int64, cambios []biblioteca.CambioEtiquetas, portada []byte) (biblioteca.ResultadoGuardar, error) {
	res, err := s.bib.GuardarMetadatos(disco, cambios, portada)
	if res.Guardadas > 0 {
		// Lo guardó Martin a mano: sale de «Para revisar» del arreglo automático.
		// Vale para cada disco al que haya ido una canción, o el arreglo la podría devolver.
		s.bib.MarcarRevisado(disco)
		for _, c := range cambios {
			if d, err := s.bib.DiscoDeCancion(c.ID); err == nil && d != disco {
				s.bib.MarcarRevisado(d)
			}
		}
		s.avisarCambio()
	}
	return res, err
}

// ---------- Autocompletar metadatos (v0.6, etapa 2) ----------

// ClaveAcoustID devuelve la clave guardada. Si no hay, toma la de la app «Metadatos MP3»
// (%AppData%\MetadatosMP3\config.json), que es la misma clave de Martin.
func (s *Servicio) ClaveAcoustID() string {
	if c := s.bib.ClaveAcoustID(); c != "" {
		return c
	}
	if d, err := os.UserConfigDir(); err == nil {
		var cfg struct {
			Clave string `json:"acoustid_key"`
		}
		if b, err := os.ReadFile(filepath.Join(d, "MetadatosMP3", "config.json")); err == nil && json.Unmarshal(b, &cfg) == nil && cfg.Clave != "" {
			s.bib.PonerClaveAcoustID(cfg.Clave)
			return strings.TrimSpace(cfg.Clave)
		}
	}
	return ""
}

func (s *Servicio) PonerClaveAcoustID(clave string) error { return s.bib.PonerClaveAcoustID(clave) }

// ResultadoAutocompletar: las ediciones encontradas (la mejor primero) y avisos.
type ResultadoAutocompletar struct {
	Propuestas []metadatos.Propuesta `json:"propuestas"`
	Notas      []string              `json:"notas"`
}

// AutocompletarDisco reconoce el disco con las etiquetas que hay en pantalla (aunque
// aún no se hayan guardado). No escribe nada: la interfaz muestra las sugerencias.
func (s *Servicio) AutocompletarDisco(pistas []metadatos.Pista) (ResultadoAutocompletar, error) {
	ctx, cancelar := context.WithTimeout(s.ctx, 2*time.Minute)
	defer cancelar()
	res := ResultadoAutocompletar{Propuestas: []metadatos.Propuesta{}, Notas: []string{}}
	var listas []metadatos.Pista
	for _, p := range pistas {
		ruta, ms, err := s.bib.ArchivoYDuracion(p.ID)
		if err != nil {
			continue
		}
		p.Ruta, p.DuracionMs = ruta, ms
		listas = append(listas, p)
	}
	b := &metadatos.Buscador{ClaveAcoustID: s.ClaveAcoustID()}
	if b.ClaveAcoustID != "" {
		fp, err := metadatos.PrepararFpcalc(ctx, filepath.Join(s.carpetaDatos, "herramientas"))
		if err != nil {
			res.Notas = append(res.Notas, err.Error())
		}
		b.Fpcalc = fp
	}
	props, notas, err := b.BuscarDisco(ctx, listas)
	res.Notas = append(res.Notas, notas...)
	if props != nil {
		res.Propuestas = props
	}
	return res, err
}

// PortadaSugerida descarga la portada de una edición de MusicBrainz (Cover Art Archive),
// lista para incrustar. nil si no hay.
func (s *Servicio) PortadaSugerida(edicion, grupo string) (*PortadaElegida, error) {
	ctx, cancelar := context.WithTimeout(s.ctx, time.Minute)
	defer cancelar()
	datos, err := metadatos.DescargarPortada(ctx, edicion, grupo)
	if err != nil {
		return nil, nil
	}
	lista, ancho, alto, err := metadatos.PrepararPortada(datos)
	if err != nil {
		return nil, nil
	}
	return &PortadaElegida{Datos: lista, Tipo: http.DetectContentType(lista), Ancho: ancho, Alto: alto}, nil
}

// ---------- Ordenar y renombrar (v0.6, etapa 3) ----------

// InfoPatrones: los patrones que se ofrecen y el elegido la última vez.
type InfoPatrones struct {
	Patrones []string `json:"patrones"`
	Elegido  string   `json:"elegido"`
}

func (s *Servicio) Patrones() InfoPatrones {
	return InfoPatrones{Patrones: biblioteca.Patrones, Elegido: s.bib.Patron()}
}

// PlanRenombrar muestra dónde quedaría cada archivo, sin mover nada.
func (s *Servicio) PlanRenombrar(disco int64, patron string, solo []int64) ([]biblioteca.Renombre, error) {
	return s.bib.PlanRenombrar(disco, patron, solo...)
}

// Renombrar mueve los archivos del disco (o solo esas canciones) y recuerda el patrón.
func (s *Servicio) Renombrar(disco int64, patron string, solo []int64) (biblioteca.ResultadoRenombrar, error) {
	s.bib.PonerPatron(patron)
	res, err := s.bib.Renombrar(disco, patron, solo...)
	if res.Movidas > 0 {
		s.avisarCambio()
	}
	return res, err
}

// alImportar: se movió música desde la carpeta de entrada → leerla y avisar.
func (s *Servicio) alImportar(res biblioteca.Importacion) {
	s.Releer()
	application.Get().Event.Emit(EventoEntrada, res)
}

func (s *Servicio) Entrada() (biblioteca.Entrada, error) { return s.bib.LeerEntrada() }

// ElegirEntrada abre el diálogo para elegir la carpeta de entrada. false si se canceló.
func (s *Servicio) ElegirEntrada() (bool, error) {
	ruta, err := application.Get().Dialog.OpenFile().
		SetTitle("Elige la carpeta de entrada").
		CanChooseDirectories(true).
		CanChooseFiles(false).
		CanCreateDirectories(true).
		PromptForSingleSelection()
	if err != nil || ruta == "" {
		return false, nil
	}
	e, err := s.bib.LeerEntrada()
	if err != nil {
		return false, err
	}
	e.Ruta = ruta
	if err := s.bib.PonerEntrada(e); err != nil {
		return false, err
	}
	go s.ImportarAhora() // lo que ya haya ahí
	return true, nil
}

func (s *Servicio) QuitarEntrada() error { return s.bib.PonerEntrada(biblioteca.Entrada{}) }

// PonerDestino: a qué carpeta de la Colección se mueve lo que llega.
func (s *Servicio) PonerDestino(carpeta int64) error {
	e, err := s.bib.LeerEntrada()
	if err != nil {
		return err
	}
	e.Destino = carpeta
	return s.bib.PonerEntrada(e)
}

// ImportarAhora revisa la carpeta de entrada sin esperar al vigilante.
func (s *Servicio) ImportarAhora() (biblioteca.Importacion, error) {
	res, err := s.bib.ImportarAhora()
	if err == nil && res.Movidas > 0 {
		s.alImportar(res)
	}
	return res, err
}

// ---------- Archivos para la interfaz ----------

// ServeHTTP entrega portadas y audio (main.go lo monta en /medios):
//
//	/medios/portada/<huella>/300   miniatura de 300 px (también 600)
//	/medios/audio/<id>             archivo de la canción (permite adelantar)
//	/medios/salida                 (POST) sonido de la app hacia el aparato de la red
//	/medios/ia/<archivo>           ONNX Runtime y el modelo para quitar la voz (sinvoz.go)
//	/medios/sinvoz/<id>            pista sin voz del karaoke (GET) o guardarla (POST)
func (s *Servicio) ServeHTTP(w http.ResponseWriter, r *http.Request) {
	partes := strings.Split(strings.Trim(r.URL.Path, "/"), "/")
	for len(partes) > 0 && partes[0] != "portada" && partes[0] != "audio" && partes[0] != "salida" &&
		partes[0] != "ia" && partes[0] != "sinvoz" && partes[0] != "muestra" {
		partes = partes[1:] // quitar el prefijo /medios si llega
	}
	switch {
	case len(partes) == 1 && partes[0] == "salida":
		s.recibirSalida(w, r)
	case len(partes) == 2 && partes[0] == "ia":
		s.servirIA(w, r, partes[1])
	case len(partes) == 1 && partes[0] == "muestra":
		s.servirMuestra(w, r)
	case len(partes) == 2 && partes[0] == "sinvoz":
		s.servirSinVoz(w, r, partes[1])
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
