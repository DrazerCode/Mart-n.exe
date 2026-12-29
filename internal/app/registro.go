package app

import (
	"bufio"
	"fmt"
	"io"
	"log"
	"log/slog"
	"os"
	"path/filepath"
	"strings"
	"sync"
	"time"

	"github.com/wailsapp/wails/v3/pkg/application"
)

// Registro de errores: un archivo de texto (errores.log, en la carpeta de datos)
// donde se anotan los fallos de Go, de Wails y de la interfaz. Sirve para la
// semana de uso real: si algo falla, el detalle queda ahí aunque no se vea.
//
// Cada línea: fecha, versión, origen y mensaje. Si pasa de 1 MB, se renombra a
// errores.anterior.log y se empieza uno nuevo.

const (
	nombreRegistro  = "errores.log"
	maxRegistro     = 1 << 20
	maxMensaje      = 2000 // corta mensajes enormes (pilas de llamadas muy largas)
	maxUltimosError = 5
)

type registro struct {
	mu      sync.Mutex
	ruta    string
	archivo *os.File
}

var reg registro

// IniciarRegistro abre el archivo de errores. Desde aquí, todo lo que se escriba con
// el paquete log de Go también va al archivo. Devuelve un logger para los mensajes
// internos de Wails (solo advertencias y errores).
func IniciarRegistro(carpetaDatos string) *slog.Logger {
	reg.mu.Lock()
	defer reg.mu.Unlock()
	reg.ruta = filepath.Join(carpetaDatos, nombreRegistro)
	if info, err := os.Stat(reg.ruta); err == nil && info.Size() > maxRegistro {
		os.Rename(reg.ruta, filepath.Join(carpetaDatos, "errores.anterior.log"))
	}
	f, err := os.OpenFile(reg.ruta, os.O_CREATE|os.O_APPEND|os.O_WRONLY, 0o644)
	if err != nil {
		return slog.New(slog.NewTextHandler(io.Discard, nil))
	}
	reg.archivo = f
	log.SetOutput(escritor{"go"})
	log.SetFlags(0)
	return slog.New(slog.NewTextHandler(escritor{"wails"}, &slog.HandlerOptions{Level: slog.LevelWarn}))
}

// escritor adapta Anotar para usarlo como io.Writer (log y slog).
type escritor struct{ origen string }

func (e escritor) Write(p []byte) (int, error) {
	// WebView2 lo dice cada vez que se abre la app: no es un error y llenaba el registro.
	if strings.Contains(string(p), "Environment created successfully") {
		return len(p), nil
	}
	Anotar(e.origen, string(p))
	return len(p), nil
}

// Anotar agrega una línea al registro.
func Anotar(origen, mensaje string) {
	mensaje = strings.TrimSpace(mensaje)
	if mensaje == "" {
		return
	}
	if len(mensaje) > maxMensaje {
		mensaje = mensaje[:maxMensaje] + "…"
	}
	// Una entrada = una línea (los saltos de las pilas de llamadas se marcan con ⏎).
	mensaje = strings.ReplaceAll(strings.ReplaceAll(mensaje, "\r", ""), "\n", " ⏎ ")
	reg.mu.Lock()
	defer reg.mu.Unlock()
	if reg.archivo == nil {
		return
	}
	fmt.Fprintf(reg.archivo, "%s  v%s  [%s]  %s\n", time.Now().Format("2006-01-02 15:04:05"), versionNum, origen, mensaje)
}

// AnotarPanico se usa con defer en main: si la app se cae, deja el motivo en el registro.
func AnotarPanico() {
	if r := recover(); r != nil {
		Anotar("caída", fmt.Sprint(r))
		panic(r)
	}
}

// ---------- Para la interfaz ----------

// InfoRegistro: lo que muestra Ajustes.
type InfoRegistro struct {
	Cantidad int      `json:"cantidad"`
	Ultimos  []string `json:"ultimos"` // los más recientes primero
}

// AnotarError lo llama la interfaz cuando algo falla en JavaScript.
func (s *Servicio) AnotarError(origen, mensaje string) { Anotar(origen, mensaje) }

// Registro cuenta los errores anotados y devuelve los últimos.
func (s *Servicio) Registro() InfoRegistro {
	r := InfoRegistro{Ultimos: []string{}}
	reg.mu.Lock()
	ruta := reg.ruta
	reg.mu.Unlock()
	f, err := os.Open(ruta)
	if err != nil {
		return r
	}
	defer f.Close()
	lector := bufio.NewScanner(f)
	lector.Buffer(make([]byte, 64*1024), 1<<20)
	for lector.Scan() {
		r.Cantidad++
		r.Ultimos = append(r.Ultimos, lector.Text())
		if len(r.Ultimos) > maxUltimosError {
			r.Ultimos = r.Ultimos[1:]
		}
	}
	for i, j := 0, len(r.Ultimos)-1; i < j; i, j = i+1, j-1 {
		r.Ultimos[i], r.Ultimos[j] = r.Ultimos[j], r.Ultimos[i]
	}
	return r
}

// AbrirRegistro muestra el archivo en el Explorador (para mandarlo o revisarlo).
func (s *Servicio) AbrirRegistro() error {
	reg.mu.Lock()
	ruta := reg.ruta
	reg.mu.Unlock()
	if _, err := os.Stat(ruta); err != nil {
		return fmt.Errorf("todavía no hay errores anotados")
	}
	return application.Get().Env.OpenFileManager(ruta, true)
}

// VaciarRegistro borra el contenido (tras revisar los errores).
func (s *Servicio) VaciarRegistro() error {
	reg.mu.Lock()
	defer reg.mu.Unlock()
	if reg.archivo == nil {
		return nil
	}
	return reg.archivo.Truncate(0)
}
