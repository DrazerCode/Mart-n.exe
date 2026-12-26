//go:build windows

package extraer

import (
	"os/exec"
	"strconv"
	"syscall"
)

const sinVentana = 0x08000000 // CREATE_NO_WINDOW

// alistar evita la consola negra. Al cancelar se cierra también lo que el programa haya abierto:
// yt-dlp.exe trabaja en un segundo proceso, que si no seguiría bajando.
func alistar(c *exec.Cmd) {
	c.SysProcAttr = &syscall.SysProcAttr{HideWindow: true, CreationFlags: sinVentana}
	c.Cancel = func() error {
		t := exec.Command("taskkill", "/T", "/F", "/PID", strconv.Itoa(c.Process.Pid))
		t.SysProcAttr = &syscall.SysProcAttr{HideWindow: true, CreationFlags: sinVentana}
		if t.Run() != nil {
			return c.Process.Kill()
		}
		return nil
	}
}
