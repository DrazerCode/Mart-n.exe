package descubrir

import (
	"context"
	"errors"
	"fmt"
	"math"
	"math/rand/v2"
	"sort"
	"strings"
	"sync/atomic"
	"unicode"

	"github.com/DrazerCode/Mart-n.exe/internal/biblioteca"
)

// Gusto: uno de tus artistas favoritos, con su MBID y su peso (0–1).
type Gusto struct {
	Nombre string
	MBID   string
	Peso   float64
}

// Pedido: lo necesario para elegir recomendaciones.
type Pedido struct {
	Gustos    []Gusto
	Tienes    map[string]bool // artistas que ya están en tu colección (en minúsculas)
	Evitar    map[string]bool // ya recomendados hace poco o descartados
	Semilla   uint64
	Canciones int    // del día (0 = no buscar)
	Discos    int    // de la semana (0 = no buscar)
	PeriodoC  string // «2026-12-20»
	PeriodoD  string // «2026-W51»
	// AlParecidos recibe la lista de parecidos de cada gusto (para las Mezclas). Opcional.
	AlParecidos func(origen string, l []Parecido)
}

// sinLB: ListenBrainz pidió clave en esta vuelta; el resto se le pide a Apple.
var sinLB atomic.Bool

// Desde este puesto en la lista de parecidos, el artista cuenta como «arriesgado».
const puestoArriesgado = 20

type candidato struct {
	mbid, nombre string
	total        float64
	puente       string  // tu artista que más lo conecta
	aporte       float64 // cuánto aporta ese puente
	puesto       int     // su puesto en la lista de parecidos de ese puente
}

func clave(s string) string { return strings.ToLower(strings.TrimSpace(s)) }

// Generar elige canciones del día y discos de la semana de artistas que no tienes.
func Generar(ctx context.Context, p Pedido) (canciones, discos []biblioteca.Descubrimiento, err error) {
	sinLB.Store(false)
	cands := map[string]*candidato{}
	mios := map[string]bool{}
	for _, g := range p.Gustos {
		mios[g.MBID] = true
	}
	fallas := 0
	for _, g := range p.Gustos {
		l, err := Parecidos(ctx, g.MBID)
		if err != nil {
			if ctx.Err() != nil {
				return nil, nil, ctx.Err()
			}
			fallas++
			continue
		}
		if p.AlParecidos != nil {
			p.AlParecidos(g.Nombre, l)
		}
		mayor := 1
		for _, x := range l {
			mayor = max(mayor, x.Puntaje)
		}
		for i, x := range l {
			if mios[x.MBID] || p.Tienes[clave(x.Nombre)] || p.Evitar[clave(x.Nombre)] {
				continue
			}
			aporte := g.Peso * float64(x.Puntaje) / float64(mayor)
			c := cands[x.MBID]
			if c == nil {
				c = &candidato{mbid: x.MBID, nombre: x.Nombre}
				cands[x.MBID] = c
			}
			c.total += aporte
			if aporte > c.aporte {
				c.aporte, c.puente, c.puesto = aporte, g.Nombre, i
			}
		}
	}
	if fallas > 0 && fallas == len(p.Gustos) {
		return nil, nil, ErrSinConexion
	}
	var seguros, arriesgados []*candidato
	mayor := 0.0
	for _, c := range cands {
		mayor = max(mayor, c.total)
		if c.puesto < puestoArriesgado {
			seguros = append(seguros, c)
		} else {
			arriesgados = append(arriesgados, c)
		}
	}
	azar := rand.New(rand.NewPCG(p.Semilla, 0x64657363))
	// El pozo se arma por turnos entre tus artistas (cada uno aporta sus mejores
	// parecidos), para que no lo copen los artistas famosos que se parecen a todos.
	pozo := func(l []*candidato) []*candidato {
		grupos := map[string][]*candidato{}
		for _, c := range l {
			grupos[c.puente] = append(grupos[c.puente], c)
		}
		var orden []string
		for _, g := range p.Gustos {
			if len(grupos[g.Nombre]) == 0 {
				continue
			}
			sort.Slice(grupos[g.Nombre], func(i, j int) bool {
				a, b := grupos[g.Nombre][i], grupos[g.Nombre][j]
				if a.total != b.total {
					return a.total > b.total
				}
				return a.nombre < b.nombre
			})
			mejores := grupos[g.Nombre][:min(len(grupos[g.Nombre]), 5)]
			azar.Shuffle(len(mejores), func(i, j int) { mejores[i], mejores[j] = mejores[j], mejores[i] })
			orden = append(orden, g.Nombre)
		}
		azar.Shuffle(len(orden), func(i, j int) { orden[i], orden[j] = orden[j], orden[i] })
		var out []*candidato
		for ronda := 0; ronda < 5; ronda++ {
			for _, g := range orden {
				if ronda < len(grupos[g]) {
					out = append(out, grupos[g][ronda])
				}
			}
		}
		return out
	}
	seguros, arriesgados = pozo(seguros), pozo(arriesgados)
	afinidad := func(c *candidato, segura bool) int {
		r := c.total / max(mayor, 1e-9)
		if segura {
			return int(math.Round(70 + 27*r))
		}
		return int(math.Round(40 + 25*r))
	}
	usados := map[string]bool{}

	// Canciones del día: todas menos una seguras; la última, arriesgada.
	if p.Canciones > 0 {
		nSeg := max(1, p.Canciones-1)
		canciones = append(canciones, elegirCanciones(ctx, seguros, nSeg, true, usados, azar, afinidad, p.PeriodoC)...)
		canciones = append(canciones, elegirCanciones(ctx, arriesgados, p.Canciones-len(canciones), false, usados, azar, afinidad, p.PeriodoC)...)
		if len(canciones) < p.Canciones { // faltaron arriesgados: se completa con seguros
			canciones = append(canciones, elegirCanciones(ctx, seguros, p.Canciones-len(canciones), true, usados, azar, afinidad, p.PeriodoC)...)
		}
	}
	// Discos de la semana: igual, de artistas distintos a los de las canciones.
	if p.Discos > 0 {
		nSeg := max(1, p.Discos-1)
		discos = append(discos, elegirDiscos(ctx, seguros, nSeg, true, usados, afinidad, p.PeriodoD)...)
		discos = append(discos, elegirDiscos(ctx, arriesgados, p.Discos-len(discos), false, usados, afinidad, p.PeriodoD)...)
		if len(discos) < p.Discos {
			discos = append(discos, elegirDiscos(ctx, seguros, p.Discos-len(discos), true, usados, afinidad, p.PeriodoD)...)
		}
	}
	if ctx.Err() != nil {
		return nil, nil, ctx.Err()
	}
	return canciones, discos, nil
}

func motivo(c *candidato, segura bool, estilo string) string {
	base := fmt.Sprintf("Lo escuchan quienes escuchan %s.", c.puente)
	if !segura {
		base = fmt.Sprintf("Más lejos de lo tuyo, pero con un hilo: lo escuchan quienes escuchan %s.", c.puente)
	}
	if estilo == "" {
		return base
	}
	r := []rune(estilo)
	r[0] = unicode.ToUpper(r[0])
	return string(r) + ". " + base
}

// estilo: la etiqueta más votada de la canción (indie rock, cumbia…).
func estilo(x Popular) string {
	mejor, n := "", 0
	for _, t := range x.Etiquetas {
		if t.Count > n {
			mejor, n = t.Tag, t.Count
		}
	}
	return mejor
}

func elegirCanciones(ctx context.Context, pozo []*candidato, n int, segura bool, usados map[string]bool,
	azar *rand.Rand, afinidad func(*candidato, bool) int, periodo string) []biblioteca.Descubrimiento {
	var out []biblioteca.Descubrimiento
	intentos := 0
	for _, c := range pozo {
		if len(out) >= n || intentos >= n*3 || ctx.Err() != nil {
			break
		}
		if usados[c.mbid] {
			continue
		}
		intentos++
		var populares []Popular
		var muestras []*Muestra
		var err error
		if !sinLB.Load() {
			populares, err = Canciones(ctx, c.mbid)
			if errors.Is(err, ErrConClave) {
				sinLB.Store(true)
			}
		}
		if sinLB.Load() || len(populares) == 0 {
			populares, muestras, err = CancionesApple(ctx, c.nombre)
		}
		if err != nil || len(populares) == 0 {
			continue
		}
		i := azar.IntN(min(3, len(populares)))
		x := populares[i]
		var m *Muestra
		if muestras != nil {
			m = muestras[i]
		} else {
			m, _ = BuscarMuestra(ctx, c.nombre, x.Titulo, "")
		}
		d := biblioteca.Descubrimiento{
			Periodo: periodo, Tipo: "cancion", Artista: c.nombre, ArtistaMBID: c.mbid, Titulo: x.Titulo, Disco: x.Disco,
			Portada: Portada(x.Release, x.CAA), Enlaces: Enlaces(c.nombre, x.Titulo, m, nil),
			Afinidad: afinidad(c, segura), Segura: segura, Motivo: motivo(c, segura, estilo(x)), Puente: c.puente,
		}
		if m != nil {
			d.Muestra, d.Anio = m.URL, m.Anio
			if d.Portada == "" {
				d.Portada = m.Portada
			}
		}
		usados[c.mbid] = true
		out = append(out, d)
	}
	return out
}

func elegirDiscos(ctx context.Context, pozo []*candidato, n int, segura bool, usados map[string]bool,
	afinidad func(*candidato, bool) int, periodo string) []biblioteca.Descubrimiento {
	var out []biblioteca.Descubrimiento
	intentos := 0
	for _, c := range pozo {
		if len(out) >= n || intentos >= n*3 || ctx.Err() != nil {
			break
		}
		if usados[c.mbid] {
			continue
		}
		intentos++
		var l []DiscoPopular
		var tiendas []*Muestra
		var err error
		if !sinLB.Load() {
			l, err = Discos(ctx, c.mbid)
			if errors.Is(err, ErrConClave) {
				sinLB.Store(true)
			}
		}
		if sinLB.Load() || len(l) == 0 {
			l, tiendas, err = DiscosApple(ctx, c.nombre)
		}
		if err != nil || len(l) == 0 {
			continue
		}
		x := l[0]
		m, _ := BuscarMuestra(ctx, c.nombre, "", x.Titulo)
		if tiendas != nil {
			if m == nil {
				m = &Muestra{}
			}
			m.Tienda = tiendas[0].Tienda // la página del disco, no la de una canción
			if m.Portada == "" {
				m.Portada = tiendas[0].Portada
			}
		}
		d := biblioteca.Descubrimiento{
			Periodo: periodo, Tipo: "disco", Artista: c.nombre, ArtistaMBID: c.mbid, Titulo: x.Titulo,
			Portada: Portada(x.Release, x.CAA), Enlaces: Enlaces(c.nombre, x.Titulo, m, x.Enlaces),
			Afinidad: afinidad(c, segura), Segura: segura, Motivo: motivo(c, segura, ""), Puente: c.puente,
		}
		if len(x.Fecha) >= 4 {
			fmt.Sscanf(x.Fecha[:4], "%d", &d.Anio)
		}
		if m != nil {
			d.Muestra = m.URL
			if d.Portada == "" {
				d.Portada = m.Portada
			}
		}
		usados[c.mbid] = true
		out = append(out, d)
	}
	return out
}
