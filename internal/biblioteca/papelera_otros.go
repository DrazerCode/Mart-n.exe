//go:build !windows

package biblioteca

import (
	"fmt"
	"os/exec"
	"strings"
)

// En Linux la papelera la maneja gio (viene con GTK).
func tienePapelera(string) bool {
	_, err := exec.LookPath("gio")
	return err == nil
}

func aLaPapelera(ruta string) error {
	if sal, err := exec.Command("gio", "trash", "--", ruta).CombinedOutput(); err != nil {
		return fmt.Errorf("gio: %s", strings.TrimSpace(string(sal)))
	}
	return nil
}
