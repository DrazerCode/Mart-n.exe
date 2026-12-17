package salidas

// Transmision: la música de la app sonando en un aparato de la red.
//
// La interfaz (Web Audio, con ecualizador, crossfade y nivelación ya aplicados)
// entrega el sonido en trozos de ~0,05 s (Escribir). Aquí se guardan en un colchón
// y cada tipo de aparato los saca a su manera:
//
//   - AirPlay: Go se los manda al parlante al ritmo real (airplay_destino.go).
//   - Google Cast y DLNA: el aparato los viene a buscar por HTTP a la app (flujo.go).
//
// El colchón tiene un mínimo (para que la llegada irregular de los trozos no deje
// huecos) y un máximo (si el reloj del PC y el del aparato se separan, no crece sin fin).
// Si se vacía, suena silencio hasta que vuelva a juntar el mínimo.

import (
	"context"
	"errors"
	"sync"
	"sync/atomic"
)

const (
	colchonMin = frecuencia * 15 / 100 // 0,15 s antes de empezar a sacar
	colchonMax = frecuencia            // más de 1 s acumulado = se descarta lo viejo
)

// destino: lo que cada tipo de aparato sabe hacer.
type destino interface {
	Volumen(pct float64) error // 0 a 100
	Vaciar() error             // botar lo que el aparato tiene guardado (adelantar, cambiar de canción)
	Pausar() error             // la app se pausó
	Reanudar() error           // la app volvió a sonar
	Retraso() float64          // segundos entre que se entrega el sonido y que se oye
	Cerrar() error
}

type Transmision struct {
	Parlante Parlante
	destino  destino
	cancelar context.CancelFunc
	fin      chan struct{}
	finUna   sync.Once

	mu       sync.Mutex
	colchon  []int16 // muestras estéreo intercaladas
	llenando bool
	err      error
	ctl      sync.Mutex  // una orden al aparato a la vez
	pausada  atomic.Bool // pausada: el flujo HTTP deja de mandar (Cast y DLNA)
}

// Transmitir se conecta al aparato y lo deja esperando música.
// «retraso»: segundos de colchón del aparato (solo AirPlay lo permite elegir;
// 0 = 1,5 s; menos = responde más rápido pero aguanta menos cortes del WiFi).
func Transmitir(ctx context.Context, p Parlante, volumen, retraso float64) (*Transmision, error) {
	ctx, cancelar := context.WithCancel(ctx)
	t := &Transmision{Parlante: p, cancelar: cancelar, fin: make(chan struct{}), llenando: true}
	var err error
	switch p.Protocolo {
	case ProtocoloCast:
		t.destino, err = conectarCast(ctx, t, volumen)
	case ProtocoloDLNA:
		t.destino, err = conectarDLNA(ctx, t, volumen)
	default:
		t.destino, err = conectarAirPlay(ctx, t, volumen, retraso)
	}
	if err != nil {
		cancelar()
		return nil, err
	}
	return t, nil
}

// terminar: el destino avisa que su envío se acabó (por error o porque se cerró).
func (t *Transmision) terminar(err error) {
	t.fallar(err)
	t.finUna.Do(func() { close(t.fin) })
}

func (t *Transmision) fallar(err error) {
	if err == nil {
		return
	}
	t.mu.Lock()
	if t.err == nil {
		t.err = err
	}
	t.mu.Unlock()
}

// Escribir agrega sonido (estéreo intercalado, 44,1 kHz). Devuelve el error si la
// conexión con el aparato se cortó.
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

// leer entrega siempre un trozo completo: música si hay, si no silencio.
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

// Retraso real en segundos (puede ser más del pedido si el aparato exige un mínimo).
func (t *Transmision) Retraso() float64 { return t.destino.Retraso() }

// Volumen del aparato (0 a 100).
func (t *Transmision) Volumen(pct float64) error {
	t.ctl.Lock()
	err := t.destino.Volumen(pct)
	t.ctl.Unlock()
	if esCorte(err) {
		t.fallar(err)
	}
	return err
}

// Vaciar descarta lo guardado para que una pausa o un cambio de canción se note al tiro.
func (t *Transmision) Vaciar() error {
	t.mu.Lock()
	t.colchon = nil
	t.llenando = true
	t.mu.Unlock()
	t.ctl.Lock()
	err := t.destino.Vaciar()
	t.ctl.Unlock()
	if esCorte(err) {
		t.fallar(err)
	}
	return err
}

// Pausar: la app se pausó. AirPlay bota lo guardado; Cast y DLNA se pausan (y al
// reanudar siguen justo donde quedaron, sin perder lo que tenían guardado).
func (t *Transmision) Pausar() error {
	t.pausada.Store(true)
	return t.orden(t.destino.Pausar)
}

// Reanudar: la app volvió a sonar.
func (t *Transmision) Reanudar() error {
	t.mu.Lock()
	t.colchon = nil // el silencio de la pausa no se manda
	t.llenando = true
	t.mu.Unlock()
	t.pausada.Store(false)
	return t.orden(t.destino.Reanudar)
}

func (t *Transmision) orden(f func() error) error {
	t.ctl.Lock()
	err := f()
	t.ctl.Unlock()
	if esCorte(err) {
		t.fallar(err)
	}
	return err
}

// Cerrar corta la transmisión y suelta el aparato.
func (t *Transmision) Cerrar() error {
	t.cancelar()
	t.ctl.Lock()
	defer t.ctl.Unlock()
	err := t.destino.Cerrar()
	t.terminar(nil) // el flujo HTTP (Cast, DLNA) deja de mandar
	return err
}

var errCorte = errors.New("el aparato dejó de responder")
