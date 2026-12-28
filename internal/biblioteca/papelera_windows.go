//go:build windows

package biblioteca

import (
	"errors"
	"fmt"
	"path/filepath"
	"runtime"
	"unsafe"

	"golang.org/x/sys/windows"
)

var shFileOperation = windows.NewLazySystemDLL("shell32.dll").NewProc("SHFileOperationW")

// SHFILEOPSTRUCTW de Windows (64 bits).
type operacionArchivos struct {
	ventana   uintptr
	funcion   uint32
	desde     *uint16
	hasta     *uint16
	opciones  uint16
	cancelada int32
	nombres   uintptr
	titulo    *uint16
}

const (
	foBorrar       = 0x0003 // FO_DELETE
	fofSilencio    = 0x0004 // FOF_SILENT
	fofSinPregunta = 0x0010 // FOF_NOCONFIRMATION
	fofPapelera    = 0x0040 // FOF_ALLOWUNDO: a la Papelera en vez de borrar
	fofSinErrores  = 0x0400 // FOF_NOERRORUI
	fofAvisar      = 0x4000 // FOF_WANTNUKEWARNING: si no cupiera en la Papelera, Windows pregunta
)

// tienePapelera: solo los discos fijos tienen Papelera; los USB y las carpetas de red no.
func tienePapelera(ruta string) bool {
	raiz, err := windows.UTF16PtrFromString(filepath.VolumeName(ruta) + `\`)
	return err == nil && windows.GetDriveType(raiz) == windows.DRIVE_FIXED
}

func aLaPapelera(ruta string) error {
	abs, err := filepath.Abs(ruta) // con una ruta relativa Windows borraría de verdad
	if err != nil {
		return err
	}
	lista, err := windows.UTF16FromString(abs)
	if err != nil {
		return err
	}
	lista = append(lista, 0) // la lista de archivos termina con dos ceros
	runtime.LockOSThread()
	defer runtime.UnlockOSThread()
	if windows.CoInitializeEx(0, windows.COINIT_APARTMENTTHREADED) == nil {
		defer windows.CoUninitialize()
	}
	op := operacionArchivos{funcion: foBorrar, desde: &lista[0],
		opciones: fofSilencio | fofSinPregunta | fofPapelera | fofSinErrores | fofAvisar}
	r, _, _ := shFileOperation.Call(uintptr(unsafe.Pointer(&op)))
	runtime.KeepAlive(lista)
	if r != 0 {
		return fmt.Errorf("Windows respondió %#x", r)
	}
	if op.cancelada != 0 {
		return errors.New("se canceló")
	}
	return nil
}
