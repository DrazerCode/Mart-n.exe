//go:build !windows

package barratareas

type Barra struct{}

func Nueva(func(accion string)) *Barra { return &Barra{} }

func (*Barra) Mensaje(hwnd uintptr, msg uint32, wParam, lParam uintptr) (uintptr, bool) {
	return 0, false
}

func (*Barra) Poner(sonando, hay bool) {}
