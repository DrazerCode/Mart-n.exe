package descubrir

import (
	"context"
	"net/url"
	"strings"
	"unicode"

	"golang.org/x/text/unicode/norm"
)

// Muestra: lo que da Apple para una canción.
type Muestra struct {
	URL     string // audio de 30 s (AAC)
	Tienda  string // página en Apple Music (comprar / escuchar completa)
	Portada string // 300×300
	Anio    int
}

// comparable: minúsculas, sin tildes ni signos, sin «(Remastered)».
func comparable(s string) string {
	s = strings.ToLower(s)
	if i := strings.IndexAny(s, "(["); i > 0 {
		s = s[:i]
	}
	var b strings.Builder
	for _, r := range norm.NFD.String(s) {
		if unicode.IsLetter(r) && !unicode.Is(unicode.Mn, r) || unicode.IsDigit(r) {
			b.WriteRune(r)
		}
	}
	return b.String()
}

// BuscarMuestra busca en Apple la canción (o, si disco != "", alguna canción de ese
// disco). Devuelve nil si Apple no la tiene o no es del mismo artista.
func BuscarMuestra(ctx context.Context, artista, titulo, disco string) (*Muestra, error) {
	termino := artista + " " + titulo
	if disco != "" {
		termino = artista + " " + disco
	}
	q := url.Values{"term": {termino}, "entity": {"song"}, "limit": {"10"}, "country": {PaisApple}}
	var r struct {
		Results []struct {
			ArtistName     string `json:"artistName"`
			TrackName      string `json:"trackName"`
			CollectionName string `json:"collectionName"`
			PreviewURL     string `json:"previewUrl"`
			TrackViewURL   string `json:"trackViewUrl"`
			Artwork        string `json:"artworkUrl100"`
			ReleaseDate    string `json:"releaseDate"`
		} `json:"results"`
	}
	if err := pedir(ctx, URLITunes+"search?"+q.Encode(), &r); err != nil {
		return nil, err
	}
	a := comparable(artista)
	for _, x := range r.Results {
		if x.PreviewURL == "" || comparable(x.ArtistName) != a {
			continue
		}
		if disco != "" && !strings.Contains(comparable(x.CollectionName), comparable(disco)) {
			continue
		}
		if disco == "" && comparable(x.TrackName) != comparable(titulo) {
			continue
		}
		m := &Muestra{URL: x.PreviewURL, Tienda: x.TrackViewURL, Portada: strings.Replace(x.Artwork, "100x100bb", "300x300bb", 1)}
		m.Anio = anio(x.ReleaseDate)
		return m, nil
	}
	return nil, nil
}

// Enlaces para escuchar completa o conseguirla: YouTube Music (tu cuenta, en el navegador),
// Bandcamp (comprar o descarga gratis legal) y Apple Music si se encontró.
func Enlaces(artista, titulo string, m *Muestra, deMusicBrainz map[string]string) map[string]string {
	termino := url.QueryEscape(artista + " " + titulo)
	e := map[string]string{
		"youtube":  "https://music.youtube.com/search?q=" + termino,
		"bandcamp": "https://bandcamp.com/search?q=" + termino,
	}
	if m != nil && m.Tienda != "" {
		e["apple"] = m.Tienda
	}
	for tipo, u := range deMusicBrainz {
		switch {
		case tipo == "free download":
			e["gratis"] = u
		case tipo == "bandcamp" || strings.Contains(u, "bandcamp.com"):
			e["bandcamp"] = u
		}
	}
	return e
}

type resultadoApple struct {
	ArtistName     string `json:"artistName"`
	TrackName      string `json:"trackName"`
	CollectionName string `json:"collectionName"`
	CollectionType string `json:"collectionType"`
	TrackCount     int    `json:"trackCount"`
	PreviewURL     string `json:"previewUrl"`
	TrackViewURL   string `json:"trackViewUrl"`
	CollectionURL  string `json:"collectionViewUrl"`
	Artwork        string `json:"artworkUrl100"`
	ReleaseDate    string `json:"releaseDate"`
	Genero         string `json:"primaryGenreName"`
}

func delArtista(ctx context.Context, artista, entidad string) ([]resultadoApple, error) {
	q := url.Values{"term": {artista}, "attribute": {"artistTerm"}, "entity": {entidad}, "limit": {"25"}, "country": {PaisApple}}
	var r struct {
		Results []resultadoApple `json:"results"`
	}
	if err := pedir(ctx, URLITunes+"search?"+q.Encode(), &r); err != nil {
		return nil, err
	}
	a := comparable(artista)
	var l []resultadoApple
	for _, x := range r.Results {
		if comparable(x.ArtistName) == a {
			l = append(l, x)
		}
	}
	return l, nil
}

func anio(fecha string) int {
	n := 0
	if len(fecha) >= 4 {
		for _, c := range fecha[:4] {
			n = n*10 + int(c-'0')
		}
	}
	return n
}

// CancionesApple: las canciones de un artista según Apple (vienen de más a menos
// conocidas), ya con su muestra. Reemplaza a ListenBrainz cuando este pide clave.
func CancionesApple(ctx context.Context, artista string) ([]Popular, []*Muestra, error) {
	l, err := delArtista(ctx, artista, "song")
	if err != nil {
		return nil, nil, err
	}
	var ps []Popular
	var ms []*Muestra
	vistos := map[string]bool{}
	for _, x := range l {
		if x.PreviewURL == "" || vistos[comparable(x.TrackName)] {
			continue
		}
		vistos[comparable(x.TrackName)] = true
		p := Popular{Titulo: x.TrackName, Artista: x.ArtistName, Disco: x.CollectionName}
		if x.Genero != "" {
			p.Etiquetas = append(p.Etiquetas, struct {
				Tag   string `json:"tag"`
				Count int    `json:"count"`
			}{x.Genero, 1})
		}
		ps = append(ps, p)
		ms = append(ms, &Muestra{URL: x.PreviewURL, Tienda: x.TrackViewURL, Portada: strings.Replace(x.Artwork, "100x100bb", "300x300bb", 1), Anio: anio(x.ReleaseDate)})
	}
	return ps, ms, nil
}

// DiscosApple: los discos de un artista según Apple (sin sencillos).
func DiscosApple(ctx context.Context, artista string) ([]DiscoPopular, []*Muestra, error) {
	l, err := delArtista(ctx, artista, "album")
	if err != nil {
		return nil, nil, err
	}
	var ds []DiscoPopular
	var ms []*Muestra
	for _, x := range l {
		if x.TrackCount < 7 || strings.Contains(strings.ToLower(x.CollectionName), "single") {
			continue
		}
		ds = append(ds, DiscoPopular{Titulo: x.CollectionName, Tipo: "Album", Fecha: x.ReleaseDate})
		ms = append(ms, &Muestra{Tienda: x.CollectionURL, Portada: strings.Replace(x.Artwork, "100x100bb", "300x300bb", 1), Anio: anio(x.ReleaseDate)})
	}
	return ds, ms, nil
}
