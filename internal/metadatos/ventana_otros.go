//go:build !windows

package metadatos

import "os/exec"

func ocultarVentana(*exec.Cmd) {}
