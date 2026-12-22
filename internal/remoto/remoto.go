// Paquete remoto: la página para usar Martín.exe desde el iPhone o el iPad (v0.5).
//
// La app abre un servidor en la red de la casa (puerto 47810). El teléfono entra a
// http://<ip del PC>:47810/<clave>/ (la dirección va en el código QR de Ajustes) y
// recibe una página hecha para pantallas chicas (frontend/remoto/).
//
//   - Lo que suena llega en vivo por /<clave>/estado (Server-Sent Events): la app de
//     escritorio publica su estado (Publicar) y aquí se reparte a los teléfonos.
//   - Las órdenes (play, siguiente, volumen…) llegan por POST /<clave>/orden y se
//     entregan a la app (alOrden), que las ejecuta como si fueran clics.
//   - Lo que se lee de la biblioteca (listas, letra, Descubridor…) sale por
//     GET /<clave>/leer/<qué>[/<número>], y lo que cambia y necesita respuesta (agregar a
//     una lista…) entra por POST /<clave>/hacer/<acción>. Este paquete solo los pasa a Fuente.
//
// La clave (aleatoria, se guarda en remoto.json) evita que otro aparato de la red
// entre sin haber visto el QR. No depende de Wails: podrá ser una herramienta aparte.
package remoto

import (
	"crypto/rand"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"io/fs"
	"net"
	"net/http"
	"os"
	"path"
	"path/filepath"
	"slices"
	"strconv"
	"strings"
	"sync"
	"time"
)

// Puerto fijo, para que el ícono en la pantalla de inicio del teléfono siga sirviendo.
const Puerto = 47810

// Lo más que puede pesar un pedido del teléfono: alcanza para los ids de toda la colección.
const maxPedido = 1 << 20

// Orden que llega desde el teléfono.
type Orden struct {
	Accion string          `json:"accion"` // alternar, pausar, siguiente, anterior, volumen, buscar, irA, aleatorio, repetir, discos, salidas, escucha…
	Valor  json.RawMessage `json:"valor,omitempty"`
}

// Fuente: lo que el servidor le pide a la biblioteca. Discos y Canciones devuelven
// cualquier cosa que se pueda pasar a JSON (así este paquete no depende de biblioteca).
type Fuente interface {
	RutaPortada(huella string, lado int) string
	Discos() (any, error)
	Canciones(disco int64) (any, error)
	RutaCancion(id int64) (string, error) // archivo para escuchar en el teléfono
	// Leer: el resto de las lecturas (v0.9). n es un id o un número, según lo pedido (0 si no viene).
	Leer(que string, n int64) (any, error)
	// Hacer: un cambio que el teléfono necesita saber cómo salió.
	Hacer(accion string, valor json.RawMessage) (any, error)
}

// ErrNoExiste: Leer o Hacer no conocen lo que se pidió (el teléfono recibe un 404).
var ErrNoExiste = errors.New("no existe")

type Servidor struct {
	archivo  string // remoto.json
	archivos fs.FS  // la interfaz (frontend/): se sirve remoto/, css, fuentes e iconos
	fuente   Fuente
	alOrden  func(Orden)

	mu       sync.Mutex
	ajustes  ajustes
	escucha  net.Listener
	estado   []byte
	clientes map[chan []byte]bool
	// Última vez que un teléfono preguntó por /ahora.
	ultimaPregunta time.Time
}

type ajustes struct {
	Activo bool   `json:"activo"`
	Clave  string `json:"clave"`
}

// Info para la página de Ajustes.
type Info struct {
	Activo bool   `json:"activo"`
	URL    string `json:"url"`   // dirección para el teléfono (vacía si está apagado)
	Error  string `json:"error"` // por qué no se pudo encender
}

func Nuevo(carpetaDatos string, archivos fs.FS, fuente Fuente, alOrden func(Orden)) *Servidor {
	s := &Servidor{archivo: filepath.Join(carpetaDatos, "remoto.json"), archivos: archivos, fuente: fuente,
		alOrden: alOrden, clientes: map[chan []byte]bool{}}
	if b, err := os.ReadFile(s.archivo); err == nil {
		json.Unmarshal(b, &s.ajustes)
	}
	if s.ajustes.Clave == "" {
		s.ajustes.Clave = nuevaClave()
	}
	return s
}

// Iniciar enciende el servidor si quedó encendido la última vez.
func (s *Servidor) Iniciar() Info {
	s.mu.Lock()
	activo := s.ajustes.Activo
	s.mu.Unlock()
	if activo {
		return s.Activar(true)
	}
	return s.Info()
}

// Activar enciende o apaga el remoto (y lo recuerda).
func (s *Servidor) Activar(si bool) Info {
	s.mu.Lock()
	s.ajustes.Activo = si
	s.guardar()
	var err error
	if si && s.escucha == nil {
		s.escucha, err = net.Listen("tcp4", fmt.Sprintf(":%d", Puerto))
		if err == nil {
			go http.Serve(s.escucha, s)
		}
	}
	if !si {
		s.apagar()
	}
	s.mu.Unlock()
	info := s.Info()
	if err != nil {
		info.Error = err.Error()
	}
	return info
}

// apagar deja de atender (con s.mu tomado).
func (s *Servidor) apagar() {
	if s.escucha == nil {
		return
	}
	s.escucha.Close()
	s.escucha = nil
	for c := range s.clientes {
		close(c)
		delete(s.clientes, c)
	}
}

// Cerrar apaga el servidor al cerrar la app, SIN cambiar lo que Martin eligió en Ajustes:
// la próxima vez se enciende solo.
func (s *Servidor) Cerrar() {
	s.mu.Lock()
	defer s.mu.Unlock()
	s.apagar()
}

// NuevaClave cambia la clave: los teléfonos que ya tenían la dirección dejan de entrar.
func (s *Servidor) NuevaClave() Info {
	s.mu.Lock()
	s.ajustes.Clave = nuevaClave()
	s.guardar()
	for c := range s.clientes {
		close(c)
		delete(s.clientes, c)
	}
	s.mu.Unlock()
	return s.Info()
}

func (s *Servidor) Info() Info {
	s.mu.Lock()
	defer s.mu.Unlock()
	i := Info{Activo: s.ajustes.Activo && s.escucha != nil}
	if i.Activo {
		i.URL = fmt.Sprintf("http://%s:%d/%s/", ipLocal(), Puerto, s.ajustes.Clave)
	}
	return i
}

// Escuchando: ¿hay algún teléfono conectado? (la app solo publica si alguien mira)
// También cuenta un teléfono que preguntó por /ahora hace poco (iOS corta la conexión en
// vivo cuando el teléfono está bloqueado, pero sigue preguntando mientras suena música).
func (s *Servidor) Escuchando() bool {
	s.mu.Lock()
	defer s.mu.Unlock()
	return len(s.clientes) > 0 || time.Since(s.ultimaPregunta) < 20*time.Second
}

// servirAhora: el último estado, de una vez (sin conexión en vivo).
func (s *Servidor) servirAhora(w http.ResponseWriter) {
	s.mu.Lock()
	dormido := len(s.clientes) == 0 && time.Since(s.ultimaPregunta) > 20*time.Second
	s.ultimaPregunta = time.Now()
	estado := s.estado
	s.mu.Unlock()
	if dormido {
		s.alOrden(Orden{Accion: "hola"}) // la app vuelve a publicar
	}
	if estado == nil {
		estado = []byte("null")
	}
	w.Header().Set("Content-Type", "application/json")
	w.Header().Set("Cache-Control", "no-store")
	w.Write(estado)
}

// Publicar reparte el estado de la app (JSON) a los teléfonos conectados.
func (s *Servidor) Publicar(estado []byte) {
	s.mu.Lock()
	defer s.mu.Unlock()
	s.estado = estado
	for c := range s.clientes {
		select {
		case c <- estado:
		default: // ese teléfono va atrasado: se salta este estado
		}
	}
}

func (s *Servidor) guardar() {
	b, _ := json.MarshalIndent(s.ajustes, "", "  ")
	os.WriteFile(s.archivo, b, 0o600)
}

func nuevaClave() string {
	b := make([]byte, 9)
	rand.Read(b)
	return hex.EncodeToString(b)
}

// ipLocal: la IP de este PC en la red de la casa (la de la salida hacia internet).
func ipLocal() string {
	c, err := net.Dial("udp4", "192.0.2.1:9") // no envía nada: solo elige la interfaz
	if err != nil {
		return "127.0.0.1"
	}
	defer c.Close()
	return c.LocalAddr().(*net.UDPAddr).IP.String()
}

// Archivos de la interfaz que el teléfono puede pedir (nada más).
func permitido(ruta string) bool {
	for _, carpeta := range []string{"remoto/", "fuentes/", "img/", "js/ensayo/"} {
		if strings.HasPrefix(ruta, carpeta) {
			return true
		}
	}
	return slices.Contains([]string{
		"css/paleta.css", "css/fuentes.css", "css/medidor.css",
		"js/iconos.js", "js/formato.js", "js/tono.js",
		"js/coleccion/ordenes.js", "js/coleccion/letra.js",
		"js/motor-audio/cola.js", "js/motor-audio/continuar.js",
	}, ruta)
}

func (s *Servidor) ServeHTTP(w http.ResponseWriter, r *http.Request) {
	s.mu.Lock()
	clave := s.ajustes.Clave
	s.mu.Unlock()
	// fuentes.css pide las tipografías con ruta absoluta (/fuentes/…): se sirven sin
	// clave porque son públicas (licencia OFL) y no dicen nada de la colección.
	if f, ok := strings.CutPrefix(r.URL.Path, "/fuentes/"); ok && !strings.Contains(f, "/") {
		s.servirArchivo(w, r, "fuentes/"+f)
		return
	}
	resto, ok := strings.CutPrefix(r.URL.Path, "/"+clave)
	if !ok {
		http.NotFound(w, r)
		return
	}
	if resto == "" {
		http.Redirect(w, r, "/"+clave+"/", http.StatusFound)
		return
	}
	resto = strings.TrimPrefix(resto, "/")
	switch {
	case resto == "":
		s.servirArchivo(w, r, "remoto/index.html")
	case resto == "remoto" || resto == "remoto/" || resto == "remoto/index.html":
		// El ícono de la pantalla de inicio de la 0.4.1 abría esta dirección (start_url del
		// manifest mal puesto): se manda a la página.
		http.Redirect(w, r, "/"+clave+"/", http.StatusFound)
	case resto == "estado":
		s.servirEstado(w, r)
	case resto == "orden":
		s.recibirOrden(w, r)
	case resto == "ahora":
		s.servirAhora(w)
	case strings.HasPrefix(resto, "audio/"):
		// El archivo tal cual (ServeFile responde los pedidos por partes que hace Safari
		// para adelantar).
		id, err := strconv.ParseInt(strings.TrimPrefix(resto, "audio/"), 10, 64)
		if err != nil {
			http.NotFound(w, r)
			return
		}
		ruta, err := s.fuente.RutaCancion(id)
		if err != nil {
			http.NotFound(w, r)
			return
		}
		http.ServeFile(w, r, ruta)
	case resto == "discos":
		s.servirJSON(w, s.fuente.Discos)
	case strings.HasPrefix(resto, "disco/"):
		id, err := strconv.ParseInt(strings.TrimPrefix(resto, "disco/"), 10, 64)
		if err != nil {
			http.NotFound(w, r)
			return
		}
		s.servirJSON(w, func() (any, error) { return s.fuente.Canciones(id) })
	case strings.HasPrefix(resto, "leer/"):
		que, numero, hay := strings.Cut(strings.TrimPrefix(resto, "leer/"), "/")
		var n int64
		if hay {
			var err error
			if n, err = strconv.ParseInt(numero, 10, 64); err != nil {
				http.NotFound(w, r)
				return
			}
		}
		s.servirJSON(w, func() (any, error) { return s.fuente.Leer(que, n) })
	case strings.HasPrefix(resto, "hacer/"):
		if r.Method != http.MethodPost {
			http.Error(w, "solo POST", http.StatusMethodNotAllowed)
			return
		}
		valor, err := io.ReadAll(io.LimitReader(r.Body, maxPedido))
		if err != nil || !json.Valid(valor) {
			http.Error(w, "pedido inválido", http.StatusBadRequest)
			return
		}
		s.servirJSON(w, func() (any, error) { return s.fuente.Hacer(strings.TrimPrefix(resto, "hacer/"), valor) })
	case strings.HasPrefix(resto, "portada/"):
		partes := strings.Split(resto, "/")
		if len(partes) != 3 {
			http.NotFound(w, r)
			return
		}
		lado := 300
		if partes[2] == "600" {
			lado = 600
		}
		w.Header().Set("Cache-Control", "max-age=31536000, immutable")
		http.ServeFile(w, r, s.fuente.RutaPortada(soloHex(partes[1]), lado))
	default:
		ruta := path.Clean(resto)
		if !permitido(ruta) {
			http.NotFound(w, r)
			return
		}
		s.servirArchivo(w, r, ruta)
	}
}

func (s *Servidor) servirArchivo(w http.ResponseWriter, r *http.Request, ruta string) {
	f, err := s.archivos.Open(ruta)
	if err != nil {
		http.NotFound(w, r)
		return
	}
	defer f.Close()
	datos, err := io.ReadAll(f)
	if err != nil {
		http.Error(w, err.Error(), http.StatusInternalServerError)
		return
	}
	w.Header().Set("Cache-Control", "no-cache")
	http.ServeContent(w, r, path.Base(ruta), time.Time{}, strings.NewReader(string(datos)))
}

// servirEstado: Server-Sent Events. Manda el último estado al tiro y luego cada cambio.
func (s *Servidor) servirEstado(w http.ResponseWriter, r *http.Request) {
	fl, ok := w.(http.Flusher)
	if !ok {
		http.Error(w, "sin streaming", http.StatusInternalServerError)
		return
	}
	w.Header().Set("Content-Type", "text/event-stream")
	w.Header().Set("Cache-Control", "no-cache")
	w.WriteHeader(http.StatusOK)
	fl.Flush() // el teléfono sabe al tiro que quedó conectado
	c := make(chan []byte, 8)
	s.mu.Lock()
	s.clientes[c] = true
	ultimo := s.estado
	s.mu.Unlock()
	// Un teléfono nuevo: la app publica de inmediato (alOrden «hola»).
	s.alOrden(Orden{Accion: "hola"})
	defer func() {
		s.mu.Lock()
		if s.clientes[c] {
			delete(s.clientes, c)
		}
		s.mu.Unlock()
	}()
	enviar := func(b []byte) error {
		if _, err := fmt.Fprintf(w, "data: %s\n\n", b); err != nil {
			return err
		}
		fl.Flush()
		return nil
	}
	if ultimo != nil && enviar(ultimo) != nil {
		return
	}
	latido := time.NewTicker(20 * time.Second)
	defer latido.Stop()
	for {
		select {
		case <-r.Context().Done():
			return
		case b, ok := <-c:
			if !ok || enviar(b) != nil {
				return
			}
		case <-latido.C:
			if _, err := io.WriteString(w, ": sigo\n\n"); err != nil {
				return
			}
			fl.Flush()
		}
	}
}

func (s *Servidor) recibirOrden(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodPost {
		http.Error(w, "solo POST", http.StatusMethodNotAllowed)
		return
	}
	var o Orden
	if err := json.NewDecoder(io.LimitReader(r.Body, maxPedido)).Decode(&o); err != nil || o.Accion == "" {
		http.Error(w, "orden inválida", http.StatusBadRequest)
		return
	}
	s.alOrden(o)
	w.WriteHeader(http.StatusNoContent)
}

func (s *Servidor) servirJSON(w http.ResponseWriter, leer func() (any, error)) {
	datos, err := leer()
	if errors.Is(err, ErrNoExiste) {
		http.Error(w, err.Error(), http.StatusNotFound)
		return
	}
	if err != nil {
		http.Error(w, err.Error(), http.StatusInternalServerError)
		return
	}
	w.Header().Set("Content-Type", "application/json")
	w.Header().Set("Cache-Control", "no-cache")
	json.NewEncoder(w).Encode(datos)
}

func soloHex(s string) string {
	return strings.Map(func(r rune) rune {
		if strings.ContainsRune("0123456789abcdef", r) {
			return r
		}
		return -1
	}, s)
}
