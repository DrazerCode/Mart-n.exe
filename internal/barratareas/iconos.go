// Paquete barratareas: los botones Anterior, Reproducir/Pausa y Siguiente que Windows muestra
// bajo la miniatura al pasar el mouse por el ícono de la app en la barra de tareas.
//
// No depende de Wails: recibe los mensajes de la ventana (Mensaje) y avisa qué se pulsó.
// En Linux no hace nada (ver barra_otros.go).
package barratareas

// Lo que se puede pulsar. Son los nombres que recibe la función de Nueva.
const (
	Anterior  = "anterior"
	Alternar  = "alternar"
	Siguiente = "siguiente"
)

type punto struct{ x, y float64 }

// Las figuras, en una cuadrícula de 24 × 24, iguales a las de frontend/js/iconos.js.
var figuras = map[string][][]punto{
	"reproducir": {{{7, 4}, {7, 20}, {20, 12}}},
	"pausa":      {{{6, 4}, {10, 4}, {10, 20}, {6, 20}}, {{14, 4}, {18, 4}, {18, 20}, {14, 20}}},
	Anterior:     {{{4, 5}, {6.5, 5}, {6.5, 19}, {4, 19}}, {{20, 5}, {8.5, 12}, {20, 19}}},
	Siguiente:    {{{17.5, 5}, {20, 5}, {20, 19}, {17.5, 19}}, {{4, 5}, {15.5, 12}, {4, 19}}},
}

// dibujar devuelve la figura en lado × lado píxeles BGRA, del color dado (0 negro, 255 blanco).
// Cada píxel se mide en 4 × 4 puntos, para que los bordes queden suaves.
func dibujar(figura string, lado int, color byte) []byte {
	const n = 4
	pix := make([]byte, lado*lado*4)
	for y := range lado {
		for x := range lado {
			dentro := 0
			for i := range n * n {
				p := punto{(float64(x) + (float64(i%n)+.5)/n) * 24 / float64(lado), (float64(y) + (float64(i/n)+.5)/n) * 24 / float64(lado)}
				for _, poligono := range figuras[figura] {
					if contiene(poligono, p) {
						dentro++
						break
					}
				}
			}
			o := (y*lado + x) * 4
			pix[o], pix[o+1], pix[o+2], pix[o+3] = color, color, color, byte(dentro*255/(n*n))
		}
	}
	return pix
}

func contiene(pol []punto, p punto) bool {
	si := false
	for i, j := 0, len(pol)-1; i < len(pol); j, i = i, i+1 {
		a, b := pol[i], pol[j]
		if (a.y > p.y) != (b.y > p.y) && p.x < (b.x-a.x)*(p.y-a.y)/(b.y-a.y)+a.x {
			si = !si
		}
	}
	return si
}
