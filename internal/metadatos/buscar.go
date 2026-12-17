package metadatos

// Autocompletar un disco: reconocer qué edición es (en MusicBrainz) y proponer
// las etiquetas de cada canción. La lógica nace de «Metadatos MP3» (lookup.go),
// pero aquí se trabaja con el disco entero: se elige la edición cuyas pistas
// calzan mejor (número, duración, título) con los archivos que hay.
//
// Pasos de BuscarDisco:
//  1. Si hay clave de AcoustID y fpcalc: huella de hasta 3 canciones → grabaciones
//     y ediciones (cada edición suma un voto por canción que la reconoce).
//  2. Búsqueda por texto en MusicBrainz: título del disco + artista; si no hay
//     título, por la primera canción (etiquetas o nombre «Artista - Título.mp3»).
//  3. Se piden completas las ediciones más votadas (hasta 4; MusicBrainz admite
//     1 consulta por segundo) y se emparejan sus pistas con los archivos.
//  4. Se devuelven hasta 3 propuestas, la que mejor calza primero.

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"path/filepath"
	"regexp"
	"sort"
	"strconv"
	"strings"
	"sync"
	"time"
	"unicode"

	"golang.org/x/text/unicode/norm"
)

// Direcciones de los servicios (variables para que las pruebas usen un servidor falso).
var (
	URLMusicBrainz = "https://musicbrainz.org/ws/2/"
	URLAcoustID    = "https://api.acoustid.org/v2/lookup"
	URLCoverArt    = "https://coverartarchive.org/"
	// MusicBrainz pide un agente que identifique al programa.
	AgenteUsuario = "ColeccionMusical/0.6 ( desktop music organizer )"
)

var clienteHTTP = &http.Client{Timeout: 30 * time.Second}

// Buscador guarda lo necesario para buscar. Sin clave o sin fpcalc se busca solo por texto.
type Buscador struct {
	ClaveAcoustID string
	Fpcalc        string
}

// Pista es una canción del disco tal como está.
type Pista struct {
	ID         int64     `json:"id"`
	Ruta       string    `json:"-"`
	DuracionMs int64     `json:"duracionMs"`
	Etiquetas  Etiquetas `json:"etiquetas"`
}

// Propuesta es una edición encontrada y las etiquetas que tendría cada canción.
type Propuesta struct {
	EdicionID    string     `json:"edicionId"`
	GrupoID      string     `json:"grupoId"`
	Disco        string     `json:"disco"`
	ArtistaDisco string     `json:"artistaDisco"`
	Anio         int        `json:"anio"`
	Pais         string     `json:"pais"`
	Tipo         string     `json:"tipo"`         // Album, EP, Single (Compilation)…
	Formato      string     `json:"formato"`      // CD, Digital Media, Vinyl…
	Pistas       int        `json:"pistas"`       // pistas de la edición
	Coincidencia int        `json:"coincidencia"` // 0–100
	PorHuella    bool       `json:"porHuella"`    // la reconoció el sonido, no solo el texto
	Canciones    []Sugerida `json:"canciones"`
}

// Sugerida: las etiquetas propuestas para una canción (Encontrada = calzó con una pista).
type Sugerida struct {
	ID         int64     `json:"id"`
	Encontrada bool      `json:"encontrada"`
	Etiquetas  Etiquetas `json:"etiquetas"`
}

// ---------- MusicBrainz ----------

var (
	muMB     sync.Mutex
	ultimoMB time.Time
)

// ErrNoEncontrado: MusicBrainz no tiene eso.
var ErrNoEncontrado = errors.New("no encontrado")

func mbGet(ctx context.Context, ruta string, q url.Values, salida any) error {
	q.Set("fmt", "json")
	u := URLMusicBrainz + ruta + "?" + q.Encode()
	for intento := 0; intento < 3; intento++ {
		muMB.Lock()
		if espera := time.Second - time.Since(ultimoMB); espera > 0 {
			time.Sleep(espera)
		}
		ultimoMB = time.Now()
		muMB.Unlock()
		if err := ctx.Err(); err != nil {
			return err
		}
		req, _ := http.NewRequestWithContext(ctx, "GET", u, nil)
		req.Header.Set("User-Agent", AgenteUsuario)
		req.Header.Set("Accept", "application/json")
		resp, err := clienteHTTP.Do(req)
		if err != nil {
			return errors.New("no se pudo conectar con MusicBrainz (¿hay internet?)")
		}
		cuerpo, _ := io.ReadAll(io.LimitReader(resp.Body, 8<<20))
		resp.Body.Close()
		switch resp.StatusCode {
		case 200:
			return json.Unmarshal(cuerpo, salida)
		case 404:
			return ErrNoEncontrado
		case 503, 429:
			time.Sleep(time.Duration(1500*(intento+1)) * time.Millisecond)
			continue
		default:
			return fmt.Errorf("MusicBrainz respondió %d", resp.StatusCode)
		}
	}
	return errors.New("MusicBrainz está ocupado; prueba en un momento")
}

type mbCredito struct {
	Name       string `json:"name"`
	JoinPhrase string `json:"joinphrase"`
	Artist     struct {
		ID   string `json:"id"`
		Name string `json:"name"`
	} `json:"artist"`
}

func credito(c []mbCredito) string {
	var b strings.Builder
	for _, a := range c {
		n := a.Name
		if n == "" {
			n = a.Artist.Name
		}
		b.WriteString(n + a.JoinPhrase)
	}
	return strings.TrimSpace(b.String())
}

type mbEtiqueta struct {
	Name  string `json:"name"`
	Count int    `json:"count"`
}

type mbGrupo struct {
	ID               string       `json:"id"`
	PrimaryType      string       `json:"primary-type"`
	SecondaryTypes   []string     `json:"secondary-types"`
	FirstReleaseDate string       `json:"first-release-date"`
	Genres           []mbEtiqueta `json:"genres"`
}

type mbPista struct {
	Position     int         `json:"position"`
	Number       string      `json:"number"`
	Title        string      `json:"title"`
	Length       int64       `json:"length"`
	ArtistCredit []mbCredito `json:"artist-credit"`
	Recording    struct {
		ID     string `json:"id"`
		Length int64  `json:"length"`
	} `json:"recording"`
}

type mbMedio struct {
	Position   int       `json:"position"`
	Format     string    `json:"format"`
	TrackCount int       `json:"track-count"`
	Tracks     []mbPista `json:"tracks"`
}

type mbEdicion struct {
	ID           string       `json:"id"`
	Score        int          `json:"score"`
	Title        string       `json:"title"`
	Status       string       `json:"status"`
	Date         string       `json:"date"`
	Country      string       `json:"country"`
	TrackCount   int          `json:"track-count"`
	ArtistCredit []mbCredito  `json:"artist-credit"`
	ReleaseGroup mbGrupo      `json:"release-group"`
	Media        []mbMedio    `json:"media"`
	Genres       []mbEtiqueta `json:"genres"`
	LabelInfo    []struct {
		Label struct {
			Name string `json:"name"`
		} `json:"label"`
	} `json:"label-info"`
}

type mbGrabacion struct {
	ID           string      `json:"id"`
	Score        int         `json:"score"`
	ArtistCredit []mbCredito `json:"artist-credit"`
	Releases     []mbEdicion `json:"releases"`
}

// rangoEdicion: menor es mejor. Se prefieren álbumes oficiales de estudio.
func rangoEdicion(e mbEdicion) int {
	r := 0
	if e.Status != "" && e.Status != "Official" {
		r += 100
	}
	switch e.ReleaseGroup.PrimaryType {
	case "Album":
	case "EP":
		r += 10
	case "Single":
		r += 20
	case "":
		r += 30
	default:
		r += 25
	}
	for _, s := range e.ReleaseGroup.SecondaryTypes {
		switch s {
		case "Compilation":
			r += 40
		case "Live":
			r += 50
		default:
			r += 30
		}
	}
	return r
}

func mejorGenero(listas ...[]mbEtiqueta) string {
	for _, l := range listas {
		if len(l) == 0 {
			continue
		}
		mejor := l[0]
		for _, t := range l[1:] {
			if t.Count > mejor.Count {
				mejor = t
			}
		}
		if mejor.Name != "" {
			return mayusculaInicial(mejor.Name)
		}
	}
	return ""
}

// mayusculaInicial: "alternative rock" → "Alternative Rock" (como en Metadatos MP3).
func mayusculaInicial(s string) string {
	palabras := strings.Fields(s)
	for i, w := range palabras {
		if i > 0 && (w == "and" || w == "of" || w == "n") {
			continue
		}
		r := []rune(w)
		r[0] = unicode.ToUpper(r[0])
		palabras[i] = string(r)
	}
	return strings.Join(palabras, " ")
}

func anio(fecha string) int {
	if len(fecha) >= 4 {
		n, _ := strconv.Atoi(fecha[:4])
		return n
	}
	return 0
}

// generoDe busca el género en el grupo de la edición y, si no, en el artista.
func generoDe(ctx context.Context, e mbEdicion) string {
	if g := mejorGenero(e.Genres, e.ReleaseGroup.Genres); g != "" {
		return g
	}
	var obj struct {
		Genres []mbEtiqueta `json:"genres"`
	}
	q := url.Values{"inc": {"genres"}}
	if e.ReleaseGroup.ID != "" && mbGet(ctx, "release-group/"+e.ReleaseGroup.ID, q, &obj) == nil {
		if g := mejorGenero(obj.Genres); g != "" {
			return g
		}
	}
	if len(e.ArtistCredit) > 0 && e.ArtistCredit[0].Artist.ID != "" {
		obj.Genres = nil
		if mbGet(ctx, "artist/"+e.ArtistCredit[0].Artist.ID, q, &obj) == nil {
			return mejorGenero(obj.Genres)
		}
	}
	return ""
}

// ---------- Texto ----------

var (
	rePrefijoPista = regexp.MustCompile(`^\s*(\d{1,3})\s*[-._)\]]*\s+`)
	reAdornos      = regexp.MustCompile(`(?i)\s*[\[(](official|video|audio|lyrics?|letra|hd|hq|music video|videoclip|official video|official audio)[^\])]*[\])]`)
	reEspacios     = regexp.MustCompile(`\s+`)
)

// AdivinarDeNombre saca «Artista - Título» del nombre del archivo.
func AdivinarDeNombre(ruta string) (artista, titulo string) {
	n := strings.TrimSuffix(filepath.Base(ruta), filepath.Ext(ruta))
	n = strings.ReplaceAll(n, "_", " ")
	n = reAdornos.ReplaceAllString(n, "")
	n = rePrefijoPista.ReplaceAllString(n, "")
	n = strings.TrimSpace(reEspacios.ReplaceAllString(n, " "))
	for _, sep := range []string{" - ", " – ", " — ", "-"} {
		if i := strings.Index(n, sep); i > 0 {
			a, t := strings.TrimSpace(n[:i]), strings.TrimSpace(n[i+len(sep):])
			if a != "" && t != "" {
				return a, t
			}
		}
	}
	return "", n
}

func lucene(s string) string { return strings.NewReplacer(`\`, `\\`, `"`, `\"`).Replace(s) }

// normal deja un texto comparable: minúsculas, sin tildes, sin signos ni «(Remastered)».
func normal(s string) string {
	s = strings.ToLower(s)
	if i := strings.IndexAny(s, "(["); i > 0 {
		s = s[:i]
	}
	var b strings.Builder
	for _, r := range norm.NFD.String(s) {
		switch {
		case unicode.Is(unicode.Mn, r):
		case unicode.IsLetter(r) || unicode.IsDigit(r):
			b.WriteRune(r)
		default:
			b.WriteRune(' ')
		}
	}
	return strings.Join(strings.Fields(b.String()), " ")
}

// ---------- Búsqueda del disco ----------

// BuscarDisco reconoce la edición del disco y propone etiquetas. notas cuenta lo que no
// se pudo hacer (sin clave, sin conexión…) aunque igual haya propuestas.
func (b *Buscador) BuscarDisco(ctx context.Context, pistas []Pista) (props []Propuesta, notas []string, err error) {
	if len(pistas) == 0 {
		return nil, nil, errors.New("el disco no tiene canciones")
	}
	votos := map[string]float64{}
	grabaciones := make([]map[string]bool, len(pistas)) // por pista: grabaciones reconocidas por el sonido
	porHuella := map[string]bool{}

	// 1. Huella de hasta 3 canciones repartidas en el disco.
	switch {
	case b.ClaveAcoustID == "":
		notas = append(notas, "Sin clave de AcoustID: se busca solo por los nombres")
	case b.Fpcalc == "":
		notas = append(notas, "Sin fpcalc: se busca solo por los nombres")
	default:
		for _, i := range repartidas(len(pistas), 3) {
			h, err := CalcularHuella(ctx, b.Fpcalc, pistas[i].Ruta)
			if err != nil {
				continue
			}
			gs, err := b.buscarHuella(ctx, h)
			if errors.Is(err, ErrClaveAcoustID) {
				notas = append(notas, err.Error())
				break
			} else if err != nil {
				notas = append(notas, err.Error())
				break
			}
			grabaciones[i] = map[string]bool{}
			for _, g := range gs {
				if g.Puntaje < 50 {
					continue
				}
				grabaciones[i][g.ID] = true
				for _, e := range g.Ediciones {
					votos[e] += float64(g.Puntaje) / 100
					porHuella[e] = true
				}
			}
		}
	}

	// 2. Texto.
	p0 := pistas[0].Etiquetas
	disco, artista := p0.Disco, p0.ArtistaDisco
	if artista == "" {
		artista = p0.Artista
	}
	var encontradas []mbEdicion
	if disco != "" {
		partes := []string{`release:"` + lucene(disco) + `"`}
		if artista != "" {
			partes = append(partes, `artist:"`+lucene(artista)+`"`)
		}
		var res struct {
			Releases []mbEdicion `json:"releases"`
		}
		if err := mbGet(ctx, "release", url.Values{"query": {strings.Join(partes, " AND ")}, "limit": {"10"}}, &res); err != nil {
			notas = append(notas, err.Error())
		}
		encontradas = res.Releases
	}
	if len(encontradas) == 0 && len(votos) == 0 {
		// Sin título de disco: por la primera canción.
		ga, gt := AdivinarDeNombre(pistas[0].Ruta)
		titulo, art := p0.Titulo, artista
		if titulo == "" || titulo == strings.TrimSuffix(filepath.Base(pistas[0].Ruta), filepath.Ext(pistas[0].Ruta)) {
			titulo = gt
		}
		if art == "" {
			art = ga
		}
		if titulo != "" {
			partes := []string{`recording:"` + lucene(titulo) + `"`}
			if art != "" {
				partes = append(partes, `artist:"`+lucene(art)+`"`)
			}
			var res struct {
				Recordings []mbGrabacion `json:"recordings"`
			}
			if err := mbGet(ctx, "recording", url.Values{"query": {strings.Join(partes, " AND ")}, "limit": {"5"}}, &res); err != nil {
				notas = append(notas, err.Error())
			}
			for _, g := range res.Recordings {
				for _, e := range g.Releases {
					e.Score = g.Score
					encontradas = append(encontradas, e)
				}
			}
		}
	}
	for _, e := range encontradas {
		if e.Score < 60 {
			continue
		}
		v := float64(e.Score) / 200 // el texto pesa menos que el sonido
		// Las que tienen tantas pistas como el disco suben.
		if e.TrackCount == len(pistas) {
			v += 0.5
		}
		v -= float64(rangoEdicion(e)) / 400
		votos[e.ID] += v
	}
	if len(votos) == 0 {
		if err := ctx.Err(); err != nil {
			return nil, notas, err
		}
		return nil, notas, nil
	}

	// 3. Pedir completas las más votadas y emparejar.
	ids := make([]string, 0, len(votos))
	for id := range votos {
		ids = append(ids, id)
	}
	sort.Slice(ids, func(i, j int) bool {
		if votos[ids[i]] != votos[ids[j]] {
			return votos[ids[i]] > votos[ids[j]]
		}
		return ids[i] < ids[j]
	})
	if len(ids) > 4 {
		ids = ids[:4]
	}
	type candidata struct {
		p     Propuesta
		rango int
		e     mbEdicion
	}
	var cands []candidata
	for _, id := range ids {
		var e mbEdicion
		q := url.Values{"inc": {"recordings+artist-credits+release-groups+genres+labels+media"}}
		if err := mbGet(ctx, "release/"+id, q, &e); err != nil {
			if ctx.Err() != nil {
				return nil, notas, ctx.Err()
			}
			continue
		}
		p := emparejar(e, pistas, grabaciones)
		p.PorHuella = porHuella[id]
		cands = append(cands, candidata{p, rangoEdicion(e), e})
	}
	sort.SliceStable(cands, func(i, j int) bool {
		if cands[i].p.Coincidencia != cands[j].p.Coincidencia {
			return cands[i].p.Coincidencia > cands[j].p.Coincidencia
		}
		return cands[i].rango < cands[j].rango
	})
	for i, c := range cands {
		if i >= 3 || c.p.Coincidencia < 30 {
			break
		}
		// 4. Género (puede costar consultas extra: solo para las que se muestran).
		g := generoDe(ctx, c.e)
		for k := range c.p.Canciones {
			if g != "" {
				c.p.Canciones[k].Etiquetas.Genero = g
			}
		}
		props = append(props, c.p)
	}
	return props, notas, nil
}

// repartidas: hasta n índices repartidos entre 0 y total-1 (primera, del medio, última).
func repartidas(total, n int) []int {
	if total <= n {
		r := make([]int, total)
		for i := range r {
			r[i] = i
		}
		return r
	}
	r := []int{}
	for k := 0; k < n; k++ {
		r = append(r, k*(total-1)/(n-1))
	}
	return r
}

// emparejar decide qué pista de la edición es cada archivo y arma la propuesta.
func emparejar(e mbEdicion, pistas []Pista, grabaciones []map[string]bool) Propuesta {
	p := Propuesta{
		EdicionID:    e.ID,
		GrupoID:      e.ReleaseGroup.ID,
		Disco:        e.Title,
		ArtistaDisco: credito(e.ArtistCredit),
		Anio:         anio(e.ReleaseGroup.FirstReleaseDate),
		Pais:         e.Country,
		Tipo:         e.ReleaseGroup.PrimaryType,
	}
	if p.Anio == 0 {
		p.Anio = anio(e.Date)
	}
	if len(e.ReleaseGroup.SecondaryTypes) > 0 {
		p.Tipo += " (" + strings.Join(e.ReleaseGroup.SecondaryTypes, ", ") + ")"
	}
	sello := ""
	if len(e.LabelInfo) > 0 && e.LabelInfo[0].Label.Name != "[no label]" {
		sello = e.LabelInfo[0].Label.Name
	}
	type ref struct {
		medio mbMedio
		pista mbPista
	}
	var todas []ref
	for _, m := range e.Media {
		if p.Formato == "" {
			p.Formato = m.Format
		}
		for _, t := range m.Tracks {
			todas = append(todas, ref{m, t})
		}
	}
	p.Pistas = len(todas)

	// Puntaje de cada par (archivo, pista).
	type par struct{ i, j, puntos int }
	var pares []par
	for i, ps := range pistas {
		for j, r := range todas {
			pts := 0
			if grabaciones[i][r.pista.Recording.ID] {
				pts += 100
			}
			if ps.Etiquetas.Pista > 0 && ps.Etiquetas.Pista == r.pista.Position &&
				(ps.Etiquetas.NumDisco <= 1 && r.medio.Position <= 1 || ps.Etiquetas.NumDisco == r.medio.Position) {
				pts += 30
			}
			largo := r.pista.Length
			if largo == 0 {
				largo = r.pista.Recording.Length
			}
			if ps.DuracionMs > 0 && largo > 0 {
				d := ps.DuracionMs - largo
				if d < 0 {
					d = -d
				}
				switch {
				case d <= 2000:
					pts += 40
				case d <= 5000:
					pts += 20
				case d > 15000:
					pts -= 40
				}
			}
			a, b := normal(ps.Etiquetas.Titulo), normal(r.pista.Title)
			if a == "" {
				_, t := AdivinarDeNombre(ps.Ruta)
				a = normal(t)
			}
			switch {
			case a != "" && a == b:
				pts += 50
			case a != "" && b != "" && (strings.Contains(a, b) || strings.Contains(b, a)):
				pts += 25
			}
			if pts >= 40 {
				pares = append(pares, par{i, j, pts})
			}
		}
	}
	sort.SliceStable(pares, func(x, y int) bool { return pares[x].puntos > pares[y].puntos })
	usadaI, usadaJ := map[int]int{}, map[int]bool{}
	for _, pr := range pares {
		if _, ok := usadaI[pr.i]; ok || usadaJ[pr.j] {
			continue
		}
		usadaI[pr.i] = pr.j
		usadaJ[pr.j] = true
	}

	for i, ps := range pistas {
		s := Sugerida{ID: ps.ID, Etiquetas: ps.Etiquetas}
		s.Etiquetas.Disco = p.Disco
		s.Etiquetas.ArtistaDisco = p.ArtistaDisco
		if p.Anio > 0 {
			s.Etiquetas.Anio = p.Anio
		}
		if sello != "" {
			s.Etiquetas.Sello = sello
		}
		if j, ok := usadaI[i]; ok {
			r := todas[j]
			s.Encontrada = true
			s.Etiquetas.Titulo = r.pista.Title
			if a := credito(r.pista.ArtistCredit); a != "" {
				s.Etiquetas.Artista = a
			} else {
				s.Etiquetas.Artista = p.ArtistaDisco
			}
			s.Etiquetas.Pista = r.pista.Position
			s.Etiquetas.TotalPistas = r.medio.TrackCount
			if len(e.Media) > 1 {
				s.Etiquetas.NumDisco, s.Etiquetas.TotalDiscos = r.medio.Position, len(e.Media)
			}
		}
		p.Canciones = append(p.Canciones, s)
	}
	mayor := len(pistas)
	if len(todas) > mayor {
		mayor = len(todas)
	}
	if mayor > 0 {
		p.Coincidencia = len(usadaI) * 100 / mayor
	}
	return p
}

// ---------- Portada ----------

// DescargarPortada trae la portada frontal de Cover Art Archive (1200 px si hay;
// si no, 500), de la edición o, si no tiene, de su grupo.
func DescargarPortada(ctx context.Context, edicion, grupo string) ([]byte, error) {
	var urls []string
	for _, base := range []struct{ tipo, id string }{{"release", edicion}, {"release-group", grupo}} {
		if base.id != "" {
			urls = append(urls, URLCoverArt+base.tipo+"/"+base.id+"/front-1200", URLCoverArt+base.tipo+"/"+base.id+"/front-500")
		}
	}
	for _, u := range urls {
		datos, err := descargar(ctx, u, 20<<20)
		if err == nil && len(datos) > 0 {
			return datos, nil
		}
		if ctx.Err() != nil {
			return nil, ctx.Err()
		}
	}
	return nil, errors.New("no hay portada para ese disco en Cover Art Archive")
}

func descargar(ctx context.Context, u string, limite int64) ([]byte, error) {
	req, err := http.NewRequestWithContext(ctx, "GET", u, nil)
	if err != nil {
		return nil, err
	}
	req.Header.Set("User-Agent", AgenteUsuario)
	resp, err := clienteHTTP.Do(req)
	if err != nil {
		return nil, err
	}
	defer resp.Body.Close()
	if resp.StatusCode != 200 {
		return nil, fmt.Errorf("respuesta %d", resp.StatusCode)
	}
	return io.ReadAll(io.LimitReader(resp.Body, limite))
}
