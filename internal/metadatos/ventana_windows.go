//go:build windows

package metadatos

import (
	"os/exec"
	"syscall"
)

// ocultarVentana evita que se asome una consola negra al correr fpcalc o el agrandador,
// y los deja en prioridad baja: solo usan el procesador cuando la app y Windows no lo
// necesitan, así el trabajo en segundo plano no traba la interfaz.
func ocultarVentana(cmd *exec.Cmd) {
	const (
		sinVentana    = 0x08000000 // CREATE_NO_WINDOW
		prioridadBaja = 0x00000040 // IDLE_PRIORITY_CLASS
	)
	cmd.SysProcAttr = &syscall.SysProcAttr{HideWindow: true, CreationFlags: sinVentana | prioridadBaja}
}
