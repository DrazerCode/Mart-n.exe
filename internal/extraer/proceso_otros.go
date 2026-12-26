//go:build !windows

package extraer

import "os/exec"

func alistar(*exec.Cmd) {}
