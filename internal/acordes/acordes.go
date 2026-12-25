// Package acordes escucha una canción y dice qué acordes suenan y cuándo (v0.10; desde la
// 0.10.2, con un modelo).
//
// Los pasos, cada uno en su archivo:
//
//  1. espectro.go: el audio se pasa a mono y 22 050 Hz, y de ahí a una escala musical: cuánto
//     suena cada cuarto de tono, en 6 octavas, unas 11 veces por segundo.
//  2. modelo.go: BTC, una red neuronal chica (3 millones de números, btc.bin), mira 10 segundos
//     a la vez y da la probabilidad de cada uno de 168 acordes (14 tipos × 12 notas) y de
//     «sin acorde». Mirar el contexto es lo que la hace acertar: la onda sola no basta.
//  3. secuencia.go: se elige la secuencia más probable. Cambiar de acorde cuesta, así que una
//     nota de paso no cambia nada. Con eso se calcula también el tono.
//
// El modelo es de Jonggwon Park y otros, «A Bi-Directional Transformer for Musical Chord
// Recognition» (ISMIR 2019), licencia MIT (LICENCIA-BTC.txt). Aquí corre en Go puro, sin
// tarjeta de video ni descargas, y este paquete no depende del resto de la app.
//
// Uso:
//
//	a := acordes.Nuevo(44100)
//	for … { a.Agregar(muestra) } // mono, entre −1 y 1
//	r := a.Terminar()
package acordes

import "math"

// Tramo: desde el segundo T suena Acorde («Am7», «F♯», "" = ninguno), hasta el tramo siguiente.
type Tramo struct {
	T      float64 `json:"t"`
	Acorde string  `json:"a"`
}

// Resultado de una canción.
type Resultado struct {
	Tramos []Tramo `json:"tramos"`
	Tono   string  `json:"tono"` // «Am», "" si no se pudo
}

// Analizador recibe el audio de a poco: no guarda la canción entera, solo su espectro.
type Analizador struct {
	entrada *remuestreo
	esp     *espectro
}

// Nuevo prepara el análisis de un audio con esa frecuencia de muestreo.
func Nuevo(frecuencia int) *Analizador {
	a := &Analizador{esp: nuevoEspectro()}
	a.entrada = nuevoRemuestreo(frecuencia, a.esp.agregar)
	return a
}

// Agregar recibe la muestra que sigue (mono).
func (a *Analizador) Agregar(v float64) { a.entrada.agregar(float32(v)) }

// Terminar hace la cuenta final.
func (a *Analizador) Terminar() Resultado { return a.Escuchar().Detectar() }

// Escuchar pasa la canción por el modelo. Es la parte más pesada: un par de segundos.
func (a *Analizador) Escuchar() *Escuchada {
	a.entrada.vaciar()
	cuadros, nivel := a.esp.terminar()
	if len(cuadros) == 0 {
		return &Escuchada{}
	}
	return &Escuchada{elModelo().probabilidades(cuadros), nivel}
}

// Detectar elige los acordes y el tono.
func (e *Escuchada) Detectar() Resultado {
	r := Resultado{Tramos: []Tramo{}}
	if len(e.p) == 0 {
		return r
	}
	p := make([][]float32, len(e.p)) // callar los cambia
	for t := range p {
		p[t] = append([]float32(nil), e.p[t]...)
	}
	callar(p, e.nivel)
	camino := secuencia(p)
	raiz, menor, hayTono := tonoDe(camino)
	if hayTono {
		r.Tono = nombreNota(raiz, raiz, menor)
		if menor {
			r.Tono += "m"
		}
	}
	antes := "?"
	for t, e := range camino {
		nombre := ""
		if e < sinAcorde {
			nombre = nombreNota(e/len(tipos), raiz, menor) + tipos[e%len(tipos)].nombre
		}
		if nombre != antes {
			r.Tramos = append(r.Tramos, Tramo{T: math.Round(float64(t*salto)/frecuencia*100) / 100, Acorde: nombre})
			antes = nombre
		}
	}
	return r
}
