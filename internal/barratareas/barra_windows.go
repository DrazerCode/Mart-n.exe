//go:build windows

package barratareas

import (
	"log"
	"sync"
	"sync/atomic"
	"syscall"
	"unsafe"

	"golang.org/x/sys/windows"
	"golang.org/x/sys/windows/registry"
)

var (
	user32 = windows.NewLazySystemDLL("user32.dll")
	gdi32  = windows.NewLazySystemDLL("gdi32.dll")
	ole32  = windows.NewLazySystemDLL("ole32.dll")

	registrarMensaje = user32.NewProc("RegisterWindowMessageW")
	enviarMensaje    = user32.NewProc("PostMessageW")
	crearIcono       = user32.NewProc("CreateIconIndirect")
	borrarIcono      = user32.NewProc("DestroyIcon")
	medidaSistema    = user32.NewProc("GetSystemMetrics")
	crearMapa        = gdi32.NewProc("CreateBitmap")
	borrarObjeto     = gdi32.NewProc("DeleteObject")
	crearObjeto      = ole32.NewProc("CoCreateInstance")

	clsidBarra = windows.GUID{Data1: 0x56FDF344, Data2: 0xFD6D, Data3: 0x11D0, Data4: [8]byte{0x95, 0x8A, 0x00, 0x60, 0x97, 0xC9, 0xA0, 0x90}}
	iidBarra3  = windows.GUID{Data1: 0xEA1AFB91, Data2: 0x9E28, Data3: 0x4B86, Data4: [8]byte{0x90, 0xE9, 0x9E, 0x9F, 0x8A, 0x5E, 0xEF, 0xAF}}
)

const (
	wmCommand       = 0x0111
	wmSettingChange = 0x001A
	thbnClicked     = 0x1800
	conIcono        = 0x2
	conTexto        = 0x4
	conEstado       = 0x8
	desactivado     = 0x1
	smIconoChico    = 49 // SM_CXSMICON

	// Lugares en la tabla de ITaskbarList3 (shobjidl_core.h).
	iniciar        = 3
	agregarBotones = 15
	cambiarBotones = 16
)

// barraCOM es ITaskbarList3: un puntero a su tabla de funciones.
type barraCOM struct{ tabla *[21]uintptr }

func (b *barraCOM) llamar(funcion int, args ...uintptr) uintptr {
	r, _, _ := syscall.SyscallN(b.tabla[funcion], append([]uintptr{uintptr(unsafe.Pointer(b))}, args...)...)
	return r
}

// boton es THUMBBUTTON.
type boton struct {
	mascara uint32
	id      uint32
	imagen  uint32
	icono   uintptr
	texto   [260]uint16
	estado  uint32
}

type infoIcono struct {
	esIcono uint32
	x, y    uint32
	mascara uintptr
	color   uintptr
}

// Barra lleva los botones. Todo lo de Windows ocurre en el hilo de la ventana, dentro de
// Mensaje; Poner se puede llamar desde cualquiera.
type Barra struct {
	pulsar func(accion string)

	creada, actualizar uint32 // mensajes: Windows creó el botón de la app; hay algo que repintar
	ventana            atomic.Uintptr
	com                *barraCOM
	iconos             map[string]uintptr

	mu           sync.Mutex
	sonando, hay bool
}

// Nueva prepara los botones. pulsar recibe Anterior, Alternar o Siguiente.
func Nueva(pulsar func(accion string)) *Barra {
	return &Barra{pulsar: pulsar, creada: mensaje("TaskbarButtonCreated"), actualizar: mensaje("Martin.exe.BarraDeTareas")}
}

func mensaje(nombre string) uint32 {
	p, _ := windows.UTF16PtrFromString(nombre)
	r, _, _ := registrarMensaje.Call(uintptr(unsafe.Pointer(p)))
	return uint32(r)
}

// Poner dice qué se ve: Pausa o Reproducir, y si hay algo en la cola. Reproducir sirve siempre: sin nada, retoma lo último.
func (b *Barra) Poner(sonando, hay bool) {
	b.mu.Lock()
	b.sonando, b.hay = sonando, hay
	b.mu.Unlock()
	if v := b.ventana.Load(); v != 0 {
		enviarMensaje.Call(v, uintptr(b.actualizar), 0, 0)
	}
}

// Mensaje mira los mensajes de la ventana (WndProcInterceptor de Wails). Devuelve true si
// el mensaje era suyo.
func (b *Barra) Mensaje(hwnd uintptr, msg uint32, wParam, lParam uintptr) (uintptr, bool) {
	switch {
	case b.creada != 0 && msg == b.creada:
		// También llega si el Explorador se reinicia: se ponen de nuevo.
		b.ventana.Store(hwnd)
		b.poner(hwnd, agregarBotones)
	case b.actualizar != 0 && msg == b.actualizar:
		b.poner(hwnd, cambiarBotones)
		return 0, true
	case msg == wmSettingChange && hwnd == b.ventana.Load() && b.iconos != nil:
		b.soltarIconos() // pudo cambiar entre claro y oscuro
		b.poner(hwnd, cambiarBotones)
	case msg == wmCommand && wParam>>16&0xffff == thbnClicked && hwnd == b.ventana.Load():
		if n := int(wParam & 0xffff); n >= 1 && n <= 3 {
			go b.pulsar([]string{Anterior, Alternar, Siguiente}[n-1])
			return 0, true
		}
	}
	return 0, false
}

func (b *Barra) poner(hwnd uintptr, funcion int) {
	if b.com == nil {
		var com *barraCOM
		if r, _, _ := crearObjeto.Call(uintptr(unsafe.Pointer(&clsidBarra)), 0, 1, uintptr(unsafe.Pointer(&iidBarra3)), uintptr(unsafe.Pointer(&com))); r != 0 || com == nil {
			log.Printf("barra de tareas: no se pudo usar (%#x)", r)
			return
		}
		com.llamar(iniciar)
		b.com = com
	}
	if b.iconos == nil {
		b.crearIconos()
	}
	b.mu.Lock()
	sonando, hay := b.sonando, b.hay
	b.mu.Unlock()
	medio, texto := "reproducir", "Reproducir"
	if sonando {
		medio, texto = "pausa", "Pausa"
	}
	botones := [3]boton{b.boton(1, Anterior, "Anterior", hay), b.boton(2, medio, texto, true), b.boton(3, Siguiente, "Siguiente", hay)}
	if r := b.com.llamar(funcion, hwnd, uintptr(len(botones)), uintptr(unsafe.Pointer(&botones[0]))); r != 0 {
		log.Printf("barra de tareas: no se pudieron poner los botones (%#x)", r)
	}
}

func (b *Barra) boton(id uint32, icono, texto string, activo bool) boton {
	x := boton{mascara: conIcono | conTexto | conEstado, id: id, icono: b.iconos[icono]}
	copy(x.texto[:259], windows.StringToUTF16(texto))
	if !activo {
		x.estado = desactivado
	}
	return x
}

func (b *Barra) crearIconos() {
	lado, _, _ := medidaSistema.Call(smIconoChico)
	color := byte(255)
	if barraClara() {
		color = 0
	}
	b.iconos = map[string]uintptr{}
	for figura := range figuras {
		pix := dibujar(figura, int(lado), color)
		mascara := make([]byte, (int(lado)+15)/16*2*int(lado))
		hc, _, _ := crearMapa.Call(lado, lado, 1, 32, uintptr(unsafe.Pointer(&pix[0])))
		hm, _, _ := crearMapa.Call(lado, lado, 1, 1, uintptr(unsafe.Pointer(&mascara[0])))
		info := infoIcono{esIcono: 1, mascara: hm, color: hc}
		b.iconos[figura], _, _ = crearIcono.Call(uintptr(unsafe.Pointer(&info)))
		borrarObjeto.Call(hc)
		borrarObjeto.Call(hm)
	}
}

func (b *Barra) soltarIconos() {
	for _, h := range b.iconos {
		borrarIcono.Call(h)
	}
	b.iconos = nil
}

// barraClara: con el modo claro de Windows, el fondo de la miniatura es claro y el ícono va negro.
func barraClara() bool {
	k, err := registry.OpenKey(registry.CURRENT_USER, `Software\Microsoft\Windows\CurrentVersion\Themes\Personalize`, registry.QUERY_VALUE)
	if err != nil {
		return false
	}
	defer k.Close()
	v, _, err := k.GetIntegerValue("SystemUsesLightTheme")
	return err == nil && v == 1
}
