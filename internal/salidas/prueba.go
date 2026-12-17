package salidas

import (
	"context"
	"math"
	"time"
)

// Probar se conecta al parlante y hace sonar un «ding-dong» corto, para saber si
// acepta la conexión antes de mandarle música.
func Probar(ctx context.Context, p Parlante, volumen float64) error {
	ctx, cancelar := context.WithTimeout(ctx, 20*time.Second)
	defer cancelar()
	s, err := Conectar(ctx, p, 0)
	if err != nil {
		return err
	}
	defer s.Cerrar()
	if err := s.Volumen(volumen); err != nil {
		return err
	}
	return s.Enviar(ctx, campana())
}

// campana: dos notas (Mi y Do, como un timbre) de 0,6 s con ataque y caída suaves.
func campana() func([]int16) int {
	const nota = 0.6 * frecuencia
	notas := []float64{659.25, 523.25}
	n := 0
	return func(b []int16) int {
		total := int(nota) * len(notas)
		if n >= total {
			return 0
		}
		escritas := 0
		for i := 0; i+1 < len(b) && n < total; i += 2 {
			k := n / int(nota)
			t := float64(n%int(nota)) / frecuencia
			envolvente := math.Min(1, t/0.01) * math.Exp(-t*4)
			v := int16(12000 * envolvente * math.Sin(2*math.Pi*notas[k]*t))
			b[i], b[i+1] = v, v
			n++
			escritas += 2
		}
		return escritas
	}
}
