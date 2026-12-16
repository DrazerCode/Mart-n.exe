//go:build windows

package biblioteca

import (
	"fmt"
	"os"
	"path/filepath"
	"strings"

	"golang.org/x/sys/windows"
)

// ubicar convierte "E:\Música" en {volumen: "1A2B3C4D", ruta: "\Música"}.
func ubicar(rutaCompleta string) (ubicacion, error) {
	rutaCompleta = filepath.Clean(rutaCompleta)
	p, err := windows.UTF16PtrFromString(rutaCompleta)
	if err != nil {
		return ubicacion{}, err
	}
	raizBuf := make([]uint16, windows.MAX_PATH+1)
	if err := windows.GetVolumePathName(p, &raizBuf[0], uint32(len(raizBuf))); err != nil {
		return ubicacion{ruta: rutaCompleta}, nil // sin unidad reconocible: se guarda la ruta completa
	}
	raiz := windows.UTF16ToString(raizBuf)
	serie, err := serieDe(raiz)
	if err != nil {
		return ubicacion{ruta: rutaCompleta}, nil
	}
	resto := strings.TrimPrefix(rutaCompleta, strings.TrimSuffix(raiz, `\`))
	if resto == "" {
		resto = `\`
	}
	return ubicacion{volumen: serie, ruta: resto}, nil
}

// localizar busca en qué letra está hoy la unidad. "" si no está conectada.
func localizar(u ubicacion) string {
	if u.volumen == "" {
		return existe(u.ruta)
	}
	unidades, err := windows.GetLogicalDrives()
	if err != nil {
		return ""
	}
	for i := 0; i < 26; i++ {
		if unidades&(1<<uint(i)) == 0 {
			continue
		}
		raiz := fmt.Sprintf("%c:\\", 'A'+i)
		if s, err := serieDe(raiz); err == nil && s == u.volumen {
			return existe(filepath.Join(raiz, u.ruta))
		}
	}
	return ""
}

func serieDe(raiz string) (string, error) {
	p, err := windows.UTF16PtrFromString(raiz)
	if err != nil {
		return "", err
	}
	var serie uint32
	if err := windows.GetVolumeInformation(p, nil, 0, &serie, nil, nil, nil, 0); err != nil {
		return "", err
	}
	return fmt.Sprintf("%08X", serie), nil
}

// existe devuelve la ruta si la carpeta está ahí, o "" si no (unidad sin la carpeta).
func existe(ruta string) string {
	if _, err := os.Stat(ruta); err != nil {
		return ""
	}
	return ruta
}
