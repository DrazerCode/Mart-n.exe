//go:build windows

package metadatos

import (
	"os/exec"
	"syscall"
)

// ocultarVentana evita que se asome una consola negra al correr fpcalc.
func ocultarVentana(cmd *exec.Cmd) {
	cmd.SysProcAttr = &syscall.SysProcAttr{HideWindow: true, CreationFlags: 0x08000000} // CREATE_NO_WINDOW
}
