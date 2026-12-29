package biblioteca

// gustos.go: el Descubridor (v0.8, etapa 1 «Tus gustos»).
//
// El perfil se arma solo con lo que hay en la base:
//   - cada escucha suma 1, pero pesa menos mientras más vieja es (la mitad cada 90 días);
//   - las estrellas suman o restan como escuchas «de regalo» (5★ +3, 4★ +1,5, 2★ −1, 1★ −2).
// Así cada artista y cada género tiene un peso; se normaliza para que el mayor valga 1.
//
// Con ese perfil, «Redescubre» busca discos de la colección que casi no suenan y se
// parecen a lo que más escuchas (afinidad alta), «Para arriesgarse» los que quedan fuera
// de tu zona (afinidad baja) y «Favoritas olvidadas» las canciones que sonaron mucho y
// hace meses que no. La elección cambia cada día (semilla = día) o al tocar «Actualizar».

import (
	"fmt"
	"math"
	"math/rand/v2"
	"sort"
	"strings"
	"time"
)

// Gusto: un artista o un género con su peso (0–1, el favorito vale 1).
type Gusto struct {
	Nombre string  `json:"nombre"`
	Peso   float64 `json:"peso"`
}

// Recomendado: un disco de la colección con su afinidad (0–100) y por qué aparece.
type Recomendado struct {
	Disco
	Afinidad     int    `json:"afinidad"`
	Motivo       string `json:"motivo"`
	Etiqueta     string `json:"etiqueta"`     // «Nunca escuchado», «Hace meses», …
	UltimaVez    int64  `json:"ultimaVez"`    // última escucha (Unix, 0 = nunca)
	MotivoFuerte string `json:"motivoFuerte"` // nombre que va en negrita dentro del motivo
}

// Olvidada: una canción que sonó mucho y hace tiempo que no.
type Olvidada struct {
	Cancion
	Veces     int   `json:"veces"`
	UltimaVez int64 `json:"ultimaVez"`
}

// Descubrimientos: todo lo que muestra la página Descubridor.
type Descubrimientos struct {
	Generos    []Gusto       `json:"generos"`  // los favoritos, de mayor a menor
	Artistas   []Gusto       `json:"artistas"` // ídem
	Redescubre []Recomendado `json:"redescubre"`
	Arriesgar  []Recomendado `json:"arriesgar"`
	Olvidadas  []Olvidada    `json:"olvidadas"`
}

const (
	vidaMediaEscucha = 90 * 24 * time.Hour // una escucha de hace 90 días vale la mitad
	sinSonarReciente = 30 * 24 * time.Hour // lo escuchado en el último mes no se «redescubre»
	olvidoMinimo     = 90 * 24 * time.Hour // favoritas olvidadas: sin sonar hace 3 meses
	minVecesOlvidada = 3
	nRedescubre      = 3
	nArriesgar       = 3
	nOlvidadas       = 8
	maxGustos        = 6
)

// desconocido: discos sin artista (no cuentan como gusto).
func desconocido(artista string) bool {
	a := clave(artista)
	return a == "" || a == "artista desconocido"
}

// clave normaliza un género o artista para agruparlo («Rock », «rock» → «rock»).
func clave(s string) string { return strings.ToLower(strings.TrimSpace(s)) }

// Descubrir calcula el Descubridor. semilla cambia la elección (el día + «Actualizar»).
func (b *Biblioteca) Descubrir(ahora time.Time, semilla uint64) (Descubrimientos, error) {
	r := Descubrimientos{Generos: []Gusto{}, Artistas: []Gusto{}, Redescubre: []Recomendado{}, Arriesgar: []Recomendado{}, Olvidadas: []Olvidada{}}
	discos, err := b.Discos()
	if err != nil || len(discos) == 0 {
		return r, err
	}
	porID := make(map[int64]Disco, len(discos))
	for _, d := range discos {
		porID[d.ID] = d
	}

	pf, err := b.perfil(ahora, porID)
	if err != nil {
		return r, err
	}
	artistas, generos, nombre, ultimaDisco := pf.artistas, pf.generos, pf.nombre, pf.ultimaDisco
	ordenados := func(m map[string]float64, prefijo string) []Gusto {
		l := []Gusto{}
		for k, p := range m {
			if p > 0.05 {
				l = append(l, Gusto{Nombre: nombre[prefijo+k], Peso: math.Round(p*100) / 100})
			}
		}
		sort.Slice(l, func(i, j int) bool {
			if l[i].Peso != l[j].Peso {
				return l[i].Peso > l[j].Peso
			}
			return l[i].Nombre < l[j].Nombre
		})
		return l[:min(len(l), maxGustos)]
	}
	r.Artistas = ordenados(artistas, "")
	r.Generos = ordenados(generos, "g:")
	hayPerfil := len(r.Artistas) > 0

	// 3. Candidatos: discos que no sonaron el último mes.
	reciente := ahora.Add(-sinSonarReciente).Unix()
	var seguros, arriesgados []Recomendado
	for _, d := range discos {
		ultima := ultimaDisco[d.ID]
		if ultima >= reciente || d.Canciones == 0 {
			continue
		}
		pa, pg := artistas[clave(d.Artista)], generos[clave(d.Genero)]
		af := 0.55*pa + 0.45*pg
		if d.Calificacion >= 4 {
			af += 0.08
		}
		rec := Recomendado{Disco: d, UltimaVez: ultima, Afinidad: int(math.Round(min(0.99, af) * 100))}
		switch {
		case ultima == 0:
			rec.Etiqueta = "Nunca escuchado"
		case ahora.Sub(time.Unix(ultima, 0)) > 365*24*time.Hour:
			rec.Etiqueta = "Hace más de un año"
		default:
			rec.Etiqueta = "Hace meses"
		}
		switch {
		case !hayPerfil:
			rec.Motivo = "Aún no hay escuchas suficientes para saber tus gustos: este es un buen comienzo."
			seguros = append(seguros, rec)
			continue
		case pa >= 0.35 && desconocido(d.Artista):
			rec.Motivo = "Está en tu colección y casi no suena."
		case pa >= 0.35 && ultima == 0:
			rec.Motivo, rec.MotivoFuerte = fmt.Sprintf("Es de %s, que escuchas seguido, y nunca lo has puesto.", d.Artista), d.Artista
		case pa >= 0.35:
			rec.Motivo, rec.MotivoFuerte = fmt.Sprintf("Escuchas mucho a %s, pero este disco quedó atrás.", d.Artista), d.Artista
		case pg >= 0.3:
			rec.Motivo, rec.MotivoFuerte = fmt.Sprintf("%s, como lo que más escuchas.", nombre["g:"+clave(d.Genero)]), nombre["g:"+clave(d.Genero)]
		case d.Genero != "":
			rec.Motivo, rec.MotivoFuerte = fmt.Sprintf("%s: casi no escuchas este estilo.", strings.TrimSpace(d.Genero)), strings.TrimSpace(d.Genero)
		case ultima == 0 && !desconocido(d.Artista):
			rec.Motivo, rec.MotivoFuerte = fmt.Sprintf("Nunca has puesto nada de %s.", d.Artista), d.Artista
		default:
			rec.Motivo = "Está en tu colección y casi no suena."
		}
		if af >= 0.3 || pa >= 0.35 || pg >= 0.3 {
			seguros = append(seguros, rec)
		} else {
			arriesgados = append(arriesgados, rec)
		}
	}

	// 4. Elegir: entre los mejores, al azar con la semilla del día, sin repetir artista.
	azar := rand.New(rand.NewPCG(semilla, 0x6d61727469e))
	elegir := func(l []Recomendado, n int, mejores bool) []Recomendado {
		sort.SliceStable(l, func(i, j int) bool {
			if mejores {
				return l[i].Afinidad > l[j].Afinidad
			}
			return l[i].Afinidad < l[j].Afinidad
		})
		pozo := l[:min(len(l), n*3)]
		azar.Shuffle(len(pozo), func(i, j int) { pozo[i], pozo[j] = pozo[j], pozo[i] })
		out, vistos := []Recomendado{}, map[string]bool{}
		for _, x := range pozo {
			if len(out) == n {
				break
			}
			if a := clave(x.Artista); !vistos[a] {
				vistos[a] = true
				out = append(out, x)
			}
		}
		sort.SliceStable(out, func(i, j int) bool { return out[i].Afinidad > out[j].Afinidad })
		return out
	}
	r.Redescubre = elegir(seguros, nRedescubre, true)
	r.Arriesgar = elegir(arriesgados, nArriesgar, false)

	// 5. Favoritas olvidadas.
	olvido := ahora.Add(-olvidoMinimo).Unix()
	filas, err := b.bd.Query(`SELECT `+columnasCancion+`, d.id, d.titulo, d.portada, d.color, d.genero, count(*) n, max(e.fecha) u
		FROM escuchas e JOIN canciones c ON c.id = e.cancion_id JOIN discos d ON d.id = c.disco_id
		WHERE c.oculta = 0 GROUP BY c.id HAVING n >= ? AND u < ? ORDER BY n DESC, u DESC LIMIT ?`,
		minVecesOlvidada, olvido, nOlvidadas*3)
	if err != nil {
		return r, err
	}
	defer filas.Close()
	var olvidadas []Olvidada
	for filas.Next() {
		var o Olvidada
		c := &o.Cancion
		if err := filas.Scan(&c.ID, &c.Titulo, &c.Artista, &c.Pista, &c.NumDisco, &c.DuracionMs, &c.Escuchas,
			&c.Calificacion, &c.TieneLetra, &c.TieneAcordes, &c.Ganancia, &c.GananciaDisco, &c.Pico, &c.FlacID, &c.Flac, &c.Favorita, &c.Marcas,
			&c.DiscoID, &c.Disco, &c.Portada, &c.Color, &c.Genero, &o.Veces, &o.UltimaVez); err != nil {
			return r, err
		}
		olvidadas = append(olvidadas, o)
	}
	if err := filas.Err(); err != nil {
		return r, err
	}
	azar.Shuffle(len(olvidadas), func(i, j int) { olvidadas[i], olvidadas[j] = olvidadas[j], olvidadas[i] })
	olvidadas = olvidadas[:min(len(olvidadas), nOlvidadas)]
	sort.SliceStable(olvidadas, func(i, j int) bool { return olvidadas[i].Veces > olvidadas[j].Veces })
	r.Olvidadas = append(r.Olvidadas, olvidadas...)
	return r, nil
}

// perfil: cuánto te gusta cada artista y cada género (0–1), según escuchas y estrellas.
type perfil struct {
	artistas, generos map[string]float64 // clave → peso normalizado
	nombre            map[string]string  // clave → cómo se escribe (géneros con «g:»)
	pesoDisco         map[int64]float64
	ultimaDisco       map[int64]int64
	pesoCancion       map[int64]float64 // escuchas con desgaste + estrellas, por canción
}

func (b *Biblioteca) perfil(ahora time.Time, porID map[int64]Disco) (perfil, error) {
	var pf perfil
	// 1. Peso de cada disco: escuchas con desgaste + estrellas.
	pesoDisco, pesoCancion := map[int64]float64{}, map[int64]float64{}
	ultimaDisco := map[int64]int64{}
	filas, err := b.bd.Query(`SELECT c.disco_id, c.id, e.fecha FROM escuchas e JOIN canciones c ON c.id = e.cancion_id`)
	if err != nil {
		return pf, err
	}
	for filas.Next() {
		var disco, cancion, fecha int64
		if err := filas.Scan(&disco, &cancion, &fecha); err != nil {
			filas.Close()
			return pf, err
		}
		edad := ahora.Sub(time.Unix(fecha, 0))
		p := math.Pow(0.5, max(0, edad.Hours())/vidaMediaEscucha.Hours())
		pesoDisco[disco] += p
		pesoCancion[cancion] += p
		ultimaDisco[disco] = max(ultimaDisco[disco], fecha)
	}
	filas.Close()
	estrellas := map[int]float64{5: 3, 4: 1.5, 2: -1, 1: -2}
	filas, err = b.bd.Query(`SELECT disco_id, id, calificacion FROM canciones WHERE calificacion > 0 AND oculta = 0`)
	if err != nil {
		return pf, err
	}
	for filas.Next() {
		var disco, cancion int64
		var cal int
		if err := filas.Scan(&disco, &cancion, &cal); err != nil {
			filas.Close()
			return pf, err
		}
		pesoDisco[disco] += estrellas[cal]
		pesoCancion[cancion] += estrellas[cal]
	}
	filas.Close()

	// 2. Peso de artistas y géneros (suma de sus discos), normalizado.
	artistas, generos := map[string]float64{}, map[string]float64{}
	nombre := map[string]string{} // clave → cómo se escribe
	for id, p := range pesoDisco {
		d, ok := porID[id]
		if !ok {
			continue
		}
		if !desconocido(d.Artista) {
			artistas[clave(d.Artista)] += p
			nombre[clave(d.Artista)] = d.Artista
		}
		if g := clave(d.Genero); g != "" {
			generos[g] += p
			if _, ya := nombre["g:"+g]; !ya {
				nombre["g:"+g] = strings.TrimSpace(d.Genero)
			}
		}
	}
	normalizar := func(m map[string]float64) {
		mayor := 0.0
		for _, p := range m {
			mayor = max(mayor, p)
		}
		for k, p := range m {
			if mayor > 0 {
				m[k] = max(0, p/mayor)
			} else {
				m[k] = 0
			}
		}
	}
	normalizar(artistas)
	normalizar(generos)
	pf = perfil{artistas: artistas, generos: generos, nombre: nombre, pesoDisco: pesoDisco, ultimaDisco: ultimaDisco, pesoCancion: pesoCancion}
	return pf, nil
}
