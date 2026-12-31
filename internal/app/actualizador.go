package app

// Actualización automática con el módulo github.com/DrazerCode/Actualizador
// (el mismo de Unir PDF). Aquí solo se conecta su núcleo con la interfaz:
//
//   - Al abrir y cada 30 minutos, lee descarga/version.json del repositorio.
//     Si no hay conexión, reintenta al minuto y va espaciando (ver espera).
//   - Si hay una versión más nueva, el indicador de la barra lateral se pone
//     ámbar: «Actualizar a …». Al pulsarlo se descarga junto al .exe, se
//     comprueba su huella SHA-256, se reemplaza el .exe y se reinicia la app
//     en la misma página.
//   - La interfaz se entera de cada cambio con el evento "app:actualizacion".
//
// El indicador del módulo (walkui) es para apps hechas con walk; aquí es HTML
// (frontend/js/actualizador.js).

import (
	"context"
	"errors"
	"runtime"
	"strings"
	"time"

	act "github.com/DrazerCode/Actualizador"
	"github.com/wailsapp/wails/v3/pkg/application"
)

const eventoActualizacion = "app:actualizacion"

// EstadoActualizacion es lo que muestra el indicador.
type EstadoActualizacion struct {
	// comprobando | aldia | nueva | descargando | instalando | sinconexion | error
	Estado   string `json:"estado"`
	Nueva    string `json:"nueva"`    // nombre de la versión publicada (p. ej. «Etapa 6»)
	Progreso int    `json:"progreso"` // 0–100 al descargar
	Mensaje  string `json:"mensaje"`  // detalle de un error
	// Solo en Windows se reemplaza el .exe; en Linux se ofrece la página de descarga.
	PuedeInstalar bool `json:"puedeInstalar"`
}

// cadaCuanto: cada cuánto se revisa si hay versión nueva (además de al abrir la app,
// al volver a ella y al pulsar el indicador). Es una consulta de unos 200 bytes a
// GitHub: no se nota en el rendimiento.
const cadaCuanto = 30 * time.Minute

// espera dice cuánto falta para la próxima revisión, según cuántas seguidas han fallado: 1, 2,
// 4, 8 y 16 minutos, y de ahí la de siempre. Así, si el PC despierta sin internet, la app se
// pone al día apenas vuelve, sin insistir todo el rato cuando no hay.
func espera(fallas int) time.Duration {
	if fallas < 1 || fallas > 5 {
		return cadaCuanto
	}
	return time.Minute << (fallas - 1)
}

// consultar lee la versión publicada. Primero la copia de version.json que va DENTRO
// de la última release: GitHub la entrega al instante. La de descarga/version.json
// en main (la que usa el módulo por defecto) puede tardar hasta 5 minutos en
// actualizarse por la caché de raw.githubusercontent.com; queda como respaldo
// (las releases anteriores a la 0.0.7 no traen la copia).
// consultarConLimite asegura que la revisión termine (25 s como máximo) aunque la
// conexión se quede colgada: así el indicador nunca queda en «Comprobando…».
func consultarConLimite(ctx context.Context, cfg act.Config) (*act.Info, error) {
	type resultado struct {
		info *act.Info
		err  error
	}
	listo := make(chan resultado, 1)
	go func() {
		info, err := consultar(ctx, cfg)
		listo <- resultado{info, err}
	}()
	select {
	case r := <-listo:
		return r.info, r.err
	case <-time.After(25 * time.Second):
		return nil, errors.New("GitHub no respondió a tiempo")
	}
}

func consultar(ctx context.Context, cfg act.Config) (*act.Info, error) {
	url := "https://github.com/" + cfg.Repo + "/releases/latest/download/version.json"
	if info, err := act.ConsultarURL(ctx, url, cfg.Version); err == nil {
		return info, nil
	}
	return act.Consultar(ctx, cfg)
}

func (s *Servicio) vigilarVersiones(ctx context.Context) {
	if exe, err := act.Ejecutable(); err == nil {
		act.LimpiarAntiguo(exe) // restos de la actualización anterior
	}
	fallas := 0
	for {
		if s.ComprobarActualizacion().Estado == "sinconexion" {
			fallas++
		} else {
			fallas = 0
		}
		select {
		case <-ctx.Done():
			return
		case <-time.After(espera(fallas)):
		}
	}
}

func (s *Servicio) poner(e EstadoActualizacion) {
	e.PuedeInstalar = runtime.GOOS == "windows"
	s.mu.Lock()
	s.estado = e
	s.mu.Unlock()
	if a := application.Get(); a != nil {
		a.Event.Emit(eventoActualizacion, e)
	}
}

// EstadoActual lo pide la interfaz al dibujar el indicador.
func (s *Servicio) EstadoActual() EstadoActualizacion {
	s.mu.Lock()
	defer s.mu.Unlock()
	return s.estado
}

// ComprobarActualizacion consulta la versión publicada (clic en «Actualizado» o «Sin conexión»).
func (s *Servicio) ComprobarActualizacion() EstadoActualizacion {
	s.mu.Lock()
	ocupado := s.estado.Estado == "descargando" || s.estado.Estado == "instalando"
	yaFallaba := s.estado.Estado == "sinconexion"
	s.mu.Unlock()
	if ocupado {
		return s.EstadoActual()
	}
	s.poner(EstadoActualizacion{Estado: "comprobando"})
	ctx, cancelar := context.WithTimeout(context.Background(), 20*time.Second)
	defer cancelar()
	info, err := consultarConLimite(ctx, s.cfg)
	if err != nil && !yaFallaba { // una vez por racha: los reintentos no llenan el registro
		Anotar("actualizador", "no se pudo revisar la versión publicada: "+err.Error())
	}
	switch {
	case err != nil && strings.Contains(err.Error(), "404"):
		// Todavía no se ha publicado ninguna versión con el flujo «Publicar».
		s.poner(EstadoActualizacion{Estado: "aldia"})
	case err != nil:
		s.poner(EstadoActualizacion{Estado: "sinconexion"})
	case s.cfg.HayNueva(info):
		s.mu.Lock()
		s.nueva = info
		s.mu.Unlock()
		s.poner(EstadoActualizacion{Estado: "nueva", Nueva: info.Nombre})
	default:
		s.poner(EstadoActualizacion{Estado: "aldia"})
	}
	return s.EstadoActual()
}

// Actualizar descarga, verifica, reemplaza y reinicia en la página `ruta`.
// En Linux (o sin permiso de escritura, p. ej. en C:\Program Files) abre la
// descarga en el navegador.
func (s *Servicio) Actualizar(ruta string) error {
	s.mu.Lock()
	info := s.nueva
	s.mu.Unlock()
	if info == nil {
		return errors.New("no hay una versión nueva")
	}
	if runtime.GOOS != "windows" {
		return abrirEnNavegador("https://github.com/" + s.cfg.Repo + "/releases/latest")
	}
	exe, err := act.Ejecutable()
	if err != nil {
		return err
	}
	s.poner(EstadoActualizacion{Estado: "descargando", Nueva: info.Nombre})
	ultimo := -1
	nuevo, err := act.Descargar(context.Background(), info, exe, versionNum, func(hecho, total int64) {
		if total > 0 {
			if p := int(hecho * 100 / total); p != ultimo {
				ultimo = p
				s.poner(EstadoActualizacion{Estado: "descargando", Nueva: info.Nombre, Progreso: p})
			}
		}
	})
	if err == nil {
		s.poner(EstadoActualizacion{Estado: "instalando", Nueva: info.Nombre, Progreso: 100})
		err = act.Reemplazar(exe, nuevo)
	}
	if errors.Is(err, act.ErrSinPermiso) {
		s.poner(EstadoActualizacion{Estado: "nueva", Nueva: info.Nombre})
		return abrirEnNavegador(info.URL)
	}
	if err != nil {
		s.poner(EstadoActualizacion{Estado: "error", Nueva: info.Nombre, Mensaje: err.Error()})
		return err
	}
	var estado []string
	if len(ruta) > 2 && ruta[:2] == "#/" {
		estado = []string{ruta}
	}
	if err := act.Reiniciar(s.cfg.App, exe, estado); err != nil {
		s.poner(EstadoActualizacion{Estado: "error", Nueva: info.Nombre, Mensaje: "la versión nueva quedó instalada; ábrela de nuevo"})
		return err
	}
	application.Get().Quit()
	return nil
}

func abrirEnNavegador(url string) error {
	if a := application.Get(); a != nil {
		return a.Browser.OpenURL(url)
	}
	return nil
}
