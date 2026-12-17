package salidas

import (
	"context"
	"errors"
	"net"
	"os"
	"time"
)

// destinoAirPlay: la transmisión hacia un parlante AirPlay (RAOP, ver raop.go).
type destinoAirPlay struct {
	sesion *Sesion
	t      *Transmision
}

func conectarAirPlay(ctx context.Context, t *Transmision, volumen, retraso float64) (destino, error) {
	s, err := Conectar(ctx, t.Parlante, uint64(retraso*frecuencia))
	if err != nil {
		return nil, err
	}
	if err := s.Volumen(volumen); err != nil {
		s.Cerrar()
		return nil, err
	}
	d := &destinoAirPlay{sesion: s, t: t}
	go func() {
		err := s.Enviar(ctx, t.leer)
		if ctx.Err() != nil {
			err = nil
		}
		t.terminar(err)
	}()
	go d.mantener(ctx)
	return d, nil
}

// mantener manda el «sigo aquí» cada 25 s. Si el parlante ya no contesta, la
// transmisión queda en error y la interfaz lo sabe en su próximo envío.
func (d *destinoAirPlay) mantener(ctx context.Context) {
	for {
		d.t.ctl.Lock()
		noSabe, err := d.sesion.Mantener()
		d.t.ctl.Unlock()
		if err != nil {
			if ctx.Err() == nil {
				d.t.fallar(err)
			}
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

func (d *destinoAirPlay) Volumen(pct float64) error { return d.sesion.Volumen(pct) }
func (d *destinoAirPlay) Vaciar() error             { return d.sesion.Vaciar() }
func (d *destinoAirPlay) Pausar() error             { return d.sesion.Vaciar() }
func (d *destinoAirPlay) Reanudar() error           { return nil }
func (d *destinoAirPlay) Retraso() float64          { return d.sesion.Latencia() }

func (d *destinoAirPlay) Cerrar() error {
	<-d.t.fin // espera a que Enviar termine (el contexto ya se canceló)
	return d.sesion.Cerrar()
}

// esCorte: el error dice que la conexión murió (no que el aparato rechazó una orden).
func esCorte(err error) bool {
	return errors.Is(err, os.ErrDeadlineExceeded) || errors.Is(err, net.ErrClosed) || errors.Is(err, errCorte)
}
