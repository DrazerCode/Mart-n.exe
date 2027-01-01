// Paquete app: lo general de Martín.exe que la interfaz necesita:
// la versión y la actualización automática (actualizador.go).
package app

import (
	"context"
	"strings"
	"sync"

	act "github.com/DrazerCode/Actualizador"
	"github.com/DrazerCode/Mart-n.exe/internal/barratareas"
	"github.com/wailsapp/wails/v3/pkg/application"
)

// Servicio agrupa los métodos generales que JavaScript puede llamar.
type Servicio struct {
	cfg        act.Config
	mu         sync.Mutex
	estado     EstadoActualizacion
	nueva      *act.Info
	rutaInicio string // la página donde estaba la versión anterior antes de actualizarse

	archivoVista string // novedades.go
	vista        string // última versión cuyas novedades se vieron

	barra *barratareas.Barra
}

// EventoBarra: se pulsó un botón de la barra de tareas («anterior», «alternar», «siguiente»).
const EventoBarra = "app:barra"

// EstadoBarra lo llama la interfaz al cambiar lo que suena: los botones de la barra de tareas
// muestran Pausa o Reproducir, o quedan apagados si no hay nada en la cola (Reproducir, nunca).
func (s *Servicio) EstadoBarra(sonando, hay bool) { s.barra.Poner(sonando, hay) }

func NuevoServicio(carpetaDatos string, barra *barratareas.Barra) *Servicio {
	s := &Servicio{barra: barra, cfg: act.Config{Repo: "DrazerCode/Mart-n.exe", Version: versionNum, App: "MartinExe"}}
	s.prepararNovedades(carpetaDatos)
	// Si venimos de una actualización, la versión anterior dejó la página abierta.
	for _, arg := range act.ArgumentosIniciales(s.cfg.App) {
		if strings.HasPrefix(arg, "#/") {
			s.rutaInicio = arg
		}
	}
	return s
}

// ServiceStartup lo llama Wails al abrir la app.
func (s *Servicio) ServiceStartup(ctx context.Context, _ application.ServiceOptions) error {
	go s.vigilarVersiones(ctx)
	return nil
}

// InfoVersion devuelve la versión para mostrarla en la interfaz.
func (s *Servicio) InfoVersion() map[string]string {
	return map[string]string{"version": versionNum, "nombre": version}
}

// RutaInicial devuelve (una sola vez) la página que hay que reabrir tras actualizarse.
func (s *Servicio) RutaInicial() string {
	s.mu.Lock()
	defer s.mu.Unlock()
	r := s.rutaInicio
	s.rutaInicio = ""
	return r
}
