package salidas

// Transmision: la música de la app sonando en un parlante AirPlay.
//
// La interfaz (Web Audio, con ecualizador, crossfade y nivelación ya aplicados)
// entrega el sonido en trozos de ~0,1 s (Escribir). Aquí se guardan en un colchón
// y Enviar los saca al ritmo real hacia el parlante.
//
// El colchón tiene un mínimo (para que la llegada irregular de los trozos no deje
// huecos) y un máximo (si el reloj del PC y el del audio se separan, no crece sin fin).
// Si se vacía, suena silencio hasta que vuelva a juntar el mínimo.

import (
	"context"
	"errors"
	"net"
	"os"
	"sync"
	"time"
)

const (
	colchonMin = frecuencia * 15 / 100 // 0,15 s antes de empezar a sacar
	colchonMax = frecuencia            // más de 1 s acumulado = se descarta lo viejo
)

type Transmision struct {
	Parlante Parlante
	sesion   *Sesion
	cancelar context.CancelFunc
	fin      chan struct{}

	mu       sync.Mutex
	colchon  []int16 // muestras estéreo intercaladas
	llenando bool
	err      error
	rtsp     sync.Mutex // Volumen y Vaciar usan la misma conexión RTSP
}

// Transmitir se conecta al parlante y lo deja esperando música.
// «retraso»: segundos entre que la app entrega el sonido y que el parlante lo toca
// (0 = 1,5 s; menos = responde más rápido pero aguanta menos cortes del WiFi).
func Transmitir(ctx context.Context, p Parlante, volumen, retraso float64) (*Transmision, error) {
	s, err := Conectar(ctx, p, uint64(retraso*frecuencia))
	if err != nil {
		return nil, err
	}
	if err := s.Volumen(volumen); err != nil {
		s.Cerrar()
		return nil, err
	}
	ctx, cancelar := context.WithCancel(ctx)
	t := &Transmision{Parlante: p, sesion: s, cancelar: cancelar, fin: make(chan struct{}), llenando: true}
	go func() {
		err := s.Enviar(ctx, t.leer)
		t.mu.Lock()
		if t.err == nil && ctx.Err() == nil {
			t.err = err
		}
		t.mu.Unlock()
		close(t.fin)
	}()
	go t.mantener(ctx)
	return t, nil
}

// mantener manda el «sigo aquí» cada 25 s. Si el parlante ya no contesta, la
// transmisión queda en error y la interfaz lo sabe en su próximo envío.
func (t *Transmision) mantener(ctx context.Context) {
	for {
		t.rtsp.Lock()
		noSabe, err := t.sesion.Mantener()
		t.rtsp.Unlock()
		if err != nil {
			t.fallar(err)
			return
		}
		if noSabe {
			return
		}
		select {
		case <-ctx.Done():
			return
		case <-time.After(25 * time.Second):
		}
	}
}

func (t *Transmision) fallar(err error) {
	t.mu.Lock()
	if t.err == nil {
		t.err = err
	}
	t.mu.Unlock()
}

// Escribir agrega sonido (estéreo intercalado, 44,1 kHz). Devuelve el error si la
// conexión con el parlante se cortó.
func (t *Transmision) Escribir(muestras []int16) error {
	t.mu.Lock()
	defer t.mu.Unlock()
	if t.err != nil {
		return t.err
	}
	select {
	case <-t.fin:
		return errCerrada
	default:
	}
	t.colchon = append(t.colchon, muestras...)
	if len(t.colchon) > colchonMax*2 { // se queda con lo último (0,15 s)
		t.colchon = append(t.colchon[:0], t.colchon[len(t.colchon)-colchonMin*2:]...)
	}
	return nil
}

// leer entrega siempre un paquete completo: música si hay, si no silencio.
func (t *Transmision) leer(b []int16) int {
	t.mu.Lock()
	defer t.mu.Unlock()
	if t.llenando && len(t.colchon) >= colchonMin*2 {
		t.llenando = false
	}
	if t.llenando || len(t.colchon) < len(b) {
		t.llenando = true
		clear(b)
		return len(b)
	}
	n := copy(b, t.colchon)
	t.colchon = t.colchon[n:]
	if len(t.colchon) == 0 {
		t.colchon = nil // suelta la memoria vieja
	}
	return n
}

// Retraso real del parlante en segundos (puede ser más del pedido si el parlante exige un mínimo).
func (t *Transmision) Retraso() float64 { return t.sesion.Latencia() }

// Volumen del parlante (0 a 100).
func (t *Transmision) Volumen(pct float64) error {
	t.rtsp.Lock()
	err := t.sesion.Volumen(pct)
	t.rtsp.Unlock()
	if errors.Is(err, os.ErrDeadlineExceeded) || errors.Is(err, net.ErrClosed) {
		t.fallar(err)
	}
	return err
}

// Vaciar descarta lo que el parlante tiene guardado (≈ 2 s) para que una pausa o
// un cambio de canción se note al tiro.
func (t *Transmision) Vaciar() error {
	t.mu.Lock()
	t.colchon = nil
	t.llenando = true
	t.mu.Unlock()
	t.rtsp.Lock()
	err := t.sesion.Vaciar()
	t.rtsp.Unlock()
	if errors.Is(err, os.ErrDeadlineExceeded) || errors.Is(err, net.ErrClosed) {
		t.fallar(err)
	}
	return err
}

// Cerrar corta la transmisión y suelta el parlante.
func (t *Transmision) Cerrar() error {
	t.cancelar()
	<-t.fin
	t.rtsp.Lock()
	defer t.rtsp.Unlock()
	return t.sesion.Cerrar()
}
