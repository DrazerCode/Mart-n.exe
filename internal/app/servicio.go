// Paquete app: datos generales de Martín.exe que la interfaz necesita
// (por ahora, la versión). Aquí se irán sumando ajustes generales.
package app

// Version es la versión de la app. Se cambia aquí antes de publicar.
// El Actualizador (Etapa 5) la comparará con la publicada en GitHub.
const Version = "0.0.2"

// NombreVersion es lo que se muestra en pantalla.
const NombreVersion = "Etapa 2"

// Servicio agrupa los métodos generales que JavaScript puede llamar.
type Servicio struct{}

func NuevoServicio() *Servicio { return &Servicio{} }

// InfoVersion devuelve la versión para mostrarla en la interfaz.
func (s *Servicio) InfoVersion() map[string]string {
	return map[string]string{"version": Version, "nombre": NombreVersion}
}
