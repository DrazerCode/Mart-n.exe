package biblioteca

// mezclas.go: las Mezclas del Descubridor (v0.8, etapa 3).
//
// Listas que se arman solas cada día con canciones de tu colección, a partir del mismo
// perfil de gustos que usa el resto del Descubridor (gustos.go):
//   - Tus favoritas: lo que más suena y mejor calificaste (escuchas recientes pesan más).
//   - Por descubrir: canciones que casi no han sonado, de artistas y géneros que te gustan.
//   - Mezcla de <artista>: tus 3 artistas favoritos, cada uno con los artistas de tu
//     colección que se le parecen (según ListenBrainz, tabla «parecidos») o comparten género.
//   - Mezcla <género>: tus 2 géneros favoritos.
//
// La elección es al azar pero con peso (lo que más te gusta sale más seguido), con un
// máximo de canciones por artista y sin dos seguidas del mismo. Cambia cada día y con
// «Actualizar» (la misma semilla que el resto de la página).

import (
	"fmt"
	"math"
	"math/rand/v2"
	"sort"
	"strings"
	"time"
)

// Mezcla: una lista armada sola.
type Mezcla struct {
	Clave       string    `json:"clave"` // favoritas | descubrir | artista:<nombre> | genero:<nombre>
	Tipo        string    `json:"tipo"`  // favoritas | descubrir | artista | genero
	Titulo      string    `json:"titulo"`
	Descripcion string    `json:"descripcion"`
	Portadas    []string  `json:"portadas"` // hasta 4, de discos distintos
	Color       string    `json:"color"`
	DuracionMs  int64     `json:"duracionMs"`
	Canciones   []Cancion `json:"canciones"`
}

const (
	largoMezcla      = 25 // canciones por mezcla
	minMezcla        = 10 // con menos, la mezcla no se muestra
	nMezclasArtista  = 3
	nMezclasGenero   = 2
	maxPorArtista    = 3 // en una mezcla, salvo el artista protagonista
	maxPorArtistaFav = 4 // en «Tus favoritas»
	maxDelArtista    = 8 // canciones del protagonista en «Mezcla de …»
	maxPorArtistaDes = 2 // en «Por descubrir»
	maxEscuchasDes   = 1 // «casi no han sonado»
	afinidadDes      = 0.25
)

// GuardarParecidos reemplaza los artistas parecidos a origen (nombre → puntaje 0–1).
func (b *Biblioteca) GuardarParecidos(origen string, parecidos map[string]float64) error {
	tx, err := b.bd.Begin()
	if err != nil {
		return err
	}
	defer tx.Rollback()
	if _, err := tx.Exec(`DELETE FROM parecidos WHERE origen = ?`, clave(origen)); err != nil {
		return err
	}
	ahora := time.Now().Unix()
	for nombre, p := range parecidos {
		if k := clave(nombre); k != "" && k != clave(origen) {
			if _, err := tx.Exec(`INSERT OR REPLACE INTO parecidos (origen, parecido, puntaje, fecha) VALUES (?, ?, ?, ?)`,
				clave(origen), k, p, ahora); err != nil {
				return err
			}
		}
	}
	return tx.Commit()
}

// parecidos: origen → parecido → puntaje (en los dos sentidos: si A se parece a B, B a A).
func (b *Biblioteca) parecidos() (map[string]map[string]float64, error) {
	filas, err := b.bd.Query(`SELECT origen, parecido, puntaje FROM parecidos`)
	if err != nil {
		return nil, err
	}
	defer filas.Close()
	m := map[string]map[string]float64{}
	poner := func(a, b string, p float64) {
		if m[a] == nil {
			m[a] = map[string]float64{}
		}
		m[a][b] = max(m[a][b], p)
	}
	for filas.Next() {
		var o, p string
		var v float64
		if err := filas.Scan(&o, &p, &v); err != nil {
			return nil, err
		}
		poner(o, p, v)
		poner(p, o, v)
	}
	return m, filas.Err()
}

// candidata: una canción con su peso para el sorteo.
type candidata struct {
	c       Cancion
	artista string // clave
	peso    float64
}

// sortear elige hasta n canciones al azar con peso (las de más peso salen más), sin pasar
// de tope por artista (excepto el protagonista, que tiene el suyo). Ya elegidas = usadas.
func sortear(azar *rand.Rand, l []candidata, n, tope int, usadas map[int64]bool, cuenta map[string]int) []candidata {
	type sorteo struct {
		x     candidata
		llave float64
	}
	s := make([]sorteo, 0, len(l))
	for _, x := range l {
		if x.peso > 0 && !usadas[x.c.ID] {
			// Efraimidis–Spirakis: u^(1/peso), las más altas ganan.
			s = append(s, sorteo{x, math.Pow(azar.Float64(), 1/x.peso)})
		}
	}
	sort.Slice(s, func(i, j int) bool { return s[i].llave > s[j].llave })
	var out []candidata
	for _, e := range s {
		if len(out) == n {
			break
		}
		if cuenta[e.x.artista] >= tope {
			continue
		}
		cuenta[e.x.artista]++
		usadas[e.x.c.ID] = true
		out = append(out, e.x)
	}
	return out
}

// intercalar baraja y separa: nunca dos canciones seguidas del mismo artista (si se puede).
func intercalar(azar *rand.Rand, l []candidata) []Cancion {
	azar.Shuffle(len(l), func(i, j int) { l[i], l[j] = l[j], l[i] })
	out := make([]Cancion, 0, len(l))
	quedan := l
	ultimo := ""
	for len(quedan) > 0 {
		// Del artista con más canciones pendientes primero, para no dejarlas todas al final.
		cuenta := map[string]int{}
		for _, x := range quedan {
			cuenta[x.artista]++
		}
		elegida := -1
		for i, x := range quedan {
			if x.artista == ultimo {
				continue
			}
			if elegida < 0 || cuenta[x.artista] > cuenta[quedan[elegida].artista] {
				elegida = i
			}
		}
		if elegida < 0 {
			elegida = 0
		}
		out = append(out, quedan[elegida].c)
		ultimo = quedan[elegida].artista
		quedan = append(quedan[:elegida:elegida], quedan[elegida+1:]...)
	}
	return out
}

func armarMezcla(m Mezcla, canciones []Cancion) Mezcla {
	m.Canciones = canciones
	m.Portadas = []string{}
	vistos := map[int64]bool{}
	for _, c := range canciones {
		m.DuracionMs += c.DuracionMs
		if c.Portada != "" && !vistos[c.DiscoID] && len(m.Portadas) < 4 {
			vistos[c.DiscoID] = true
			m.Portadas = append(m.Portadas, c.Portada)
		}
		if m.Color == "" {
			m.Color = c.Color
		}
	}
	return m
}

// nombres: «A, B y C» con los artistas más presentes (sin el protagonista).
func nombres(l []candidata, sin string, n int) string {
	cuenta, primera := map[string]int{}, map[string]int{}
	escrito := map[string]string{}
	for i, x := range l {
		if x.artista != sin && x.artista != "" {
			if _, ya := primera[x.artista]; !ya {
				primera[x.artista] = i // l viene del sorteo: los que más te gustan salen antes
			}
			cuenta[x.artista]++
			escrito[x.artista] = strings.TrimSpace(x.c.Artista)
		}
	}
	claves := make([]string, 0, len(cuenta))
	for k := range cuenta {
		claves = append(claves, k)
	}
	sort.Slice(claves, func(i, j int) bool {
		if cuenta[claves[i]] != cuenta[claves[j]] {
			return cuenta[claves[i]] > cuenta[claves[j]]
		}
		return primera[claves[i]] < primera[claves[j]]
	})
	var partes []string
	for _, k := range claves[:min(n, len(claves))] {
		partes = append(partes, escrito[k])
	}
	switch {
	case len(partes) == 0:
		return ""
	case len(claves) > n:
		return strings.Join(partes, ", ") + " y más"
	case len(partes) == 1:
		return partes[0]
	default:
		return strings.Join(partes[:len(partes)-1], ", ") + " y " + partes[len(partes)-1]
	}
}

// Mezclas arma las mezclas del día. semilla cambia la elección (el día + «Actualizar»).
func (b *Biblioteca) Mezclas(ahora time.Time, semilla uint64) ([]Mezcla, error) {
	out := []Mezcla{}
	discos, err := b.Discos()
	if err != nil || len(discos) == 0 {
		return out, err
	}
	porID := make(map[int64]Disco, len(discos))
	for _, d := range discos {
		porID[d.ID] = d
	}
	pf, err := b.perfil(ahora, porID)
	if err != nil {
		return out, err
	}
	todas, err := b.TodasLasCanciones()
	if err != nil {
		return out, err
	}
	par, err := b.parecidos()
	if err != nil {
		return out, err
	}
	azar := rand.New(rand.NewPCG(semilla, 0x6d657a636c61))

	// Cada canción: su artista (el de la canción o, si no tiene, el del disco) y cuánto te gusta.
	mayor := 0.0
	for _, p := range pf.pesoCancion {
		mayor = max(mayor, p)
	}
	type datos struct {
		cand     candidata
		gusto    float64 // la canción misma (0–1)
		afinidad float64 // su artista y su género (0–1)
		genero   string
	}
	var canciones []datos
	porArtista := map[string][]int{}
	generoDe := map[string]map[string]int{} // artista → género → canciones
	for _, c := range todas {
		a := clave(c.Artista)
		if desconocido(c.Artista) {
			a = clave(porID[c.DiscoID].Artista)
			if desconocido(a) {
				a = ""
			}
		}
		g := clave(c.Genero)
		gusto := 0.0
		if mayor > 0 {
			gusto = max(0, pf.pesoCancion[c.ID]/mayor)
		}
		d := datos{
			cand:     candidata{c: c, artista: a},
			gusto:    gusto,
			afinidad: 0.55*pf.artistas[a] + 0.45*pf.generos[g],
			genero:   g,
		}
		porArtista[a] = append(porArtista[a], len(canciones))
		if a != "" && g != "" {
			if generoDe[a] == nil {
				generoDe[a] = map[string]int{}
			}
			generoDe[a][g]++
		}
		canciones = append(canciones, d)
	}
	generoPrincipal := func(a string) string {
		mejor, n := "", 0
		for g, k := range generoDe[a] {
			if k > n || (k == n && g < mejor) {
				mejor, n = g, k
			}
		}
		return mejor
	}
	conPeso := func(f func(d datos) float64) []candidata {
		var l []candidata
		for _, d := range canciones {
			if p := f(d); p > 0 {
				x := d.cand
				x.peso = p
				l = append(l, x)
			}
		}
		return l
	}
	// Los favoritos (artistas y géneros) de mayor a menor.
	favoritos := func(m map[string]float64) []string {
		var l []string
		for k, p := range m {
			if p > 0.05 && !desconocido(k) {
				l = append(l, k)
			}
		}
		sort.Slice(l, func(i, j int) bool {
			if m[l[i]] != m[l[j]] {
				return m[l[i]] > m[l[j]]
			}
			return l[i] < l[j]
		})
		return l
	}

	// 1. Tus favoritas.
	{
		l := conPeso(func(d datos) float64 { return d.gusto })
		if elegidas := sortear(azar, l, largoMezcla, maxPorArtistaFav, map[int64]bool{}, map[string]int{}); len(elegidas) >= minMezcla {
			out = append(out, armarMezcla(Mezcla{Clave: "favoritas", Tipo: "favoritas", Titulo: "Tus favoritas",
				Descripcion: nombres(elegidas, "", 3)}, intercalar(azar, elegidas)))
		}
	}

	// 2. Por descubrir: casi sin escuchas, de lo que te gusta (sin perfil: cualquiera).
	{
		hayPerfil := len(pf.artistas) > 0
		l := conPeso(func(d datos) float64 {
			if d.cand.c.Escuchas > maxEscuchasDes || d.gusto > 0 {
				return 0
			}
			if !hayPerfil {
				return 1
			}
			if d.afinidad < afinidadDes {
				return 0
			}
			return d.afinidad
		})
		if elegidas := sortear(azar, l, largoMezcla, maxPorArtistaDes, map[int64]bool{}, map[string]int{}); len(elegidas) >= minMezcla {
			out = append(out, armarMezcla(Mezcla{Clave: "descubrir", Tipo: "descubrir", Titulo: "Por descubrir",
				Descripcion: "Casi no han sonado: " + nombres(elegidas, "", 3)}, intercalar(azar, elegidas)))
		}
	}

	// 3. Mezcla de <artista>: el protagonista + los que se le parecen.
	hechas := 0
	for _, a := range favoritos(pf.artistas) {
		if hechas == nMezclasArtista {
			break
		}
		if len(porArtista[a]) < 3 {
			continue
		}
		gp := generoPrincipal(a)
		cerca := map[string]float64{} // artista → cuánto se parece (0–1)
		for otro := range porArtista {
			if otro == a || otro == "" {
				continue
			}
			p := par[a][otro]
			if gp != "" && generoPrincipal(otro) == gp {
				p = max(p, 0.5)
			}
			if p > 0 {
				cerca[otro] = p
			}
		}
		if len(cerca) < 2 {
			continue
		}
		usadas, cuenta := map[int64]bool{}, map[string]int{}
		suyas := conPeso(func(d datos) float64 {
			if d.cand.artista != a {
				return 0
			}
			return 0.3 + d.gusto
		})
		elegidas := sortear(azar, suyas, maxDelArtista, maxDelArtista, usadas, cuenta)
		otras := conPeso(func(d datos) float64 {
			p := cerca[d.cand.artista]
			if p == 0 {
				return 0
			}
			return p * (0.3 + 0.4*pf.artistas[d.cand.artista] + d.gusto)
		})
		elegidas = append(elegidas, sortear(azar, otras, largoMezcla-len(elegidas), maxPorArtista, usadas, cuenta)...)
		if len(elegidas) < minMezcla {
			continue
		}
		nombre := pf.nombre[a]
		desc := nombre
		if otros := nombres(elegidas, a, 2); otros != "" {
			desc = fmt.Sprintf("%s con %s", nombre, otros)
		}
		out = append(out, armarMezcla(Mezcla{Clave: "artista:" + nombre, Tipo: "artista", Titulo: "Mezcla de " + nombre,
			Descripcion: desc}, intercalar(azar, elegidas)))
		hechas++
	}

	// 4. Mezcla <género>.
	hechas = 0
	for _, g := range favoritos(pf.generos) {
		if hechas == nMezclasGenero {
			break
		}
		l := conPeso(func(d datos) float64 {
			if d.genero != g {
				return 0
			}
			return 0.2 + 0.5*d.gusto + 0.3*pf.artistas[d.cand.artista]
		})
		elegidas := sortear(azar, l, largoMezcla, maxPorArtista, map[int64]bool{}, map[string]int{})
		if len(elegidas) < minMezcla || len(nombresDistintos(elegidas)) < 3 {
			continue
		}
		nombre := pf.nombre["g:"+g]
		out = append(out, armarMezcla(Mezcla{Clave: "genero:" + nombre, Tipo: "genero", Titulo: "Mezcla " + nombre,
			Descripcion: nombres(elegidas, "", 3)}, intercalar(azar, elegidas)))
		hechas++
	}
	return out, nil
}

func nombresDistintos(l []candidata) map[string]bool {
	m := map[string]bool{}
	for _, x := range l {
		m[x.artista] = true
	}
	return m
}
