package metadatos

import (
	"context"
	"net/url"
	"strings"
)

// BuscarArtista devuelve el MBID de MusicBrainz de un artista por su nombre ("" si no hay
// uno claro). Lo usa el Descubridor para pedir a ListenBrainz artistas parecidos.
func BuscarArtista(ctx context.Context, nombre string) (string, error) {
	nombre = strings.TrimSpace(nombre)
	if nombre == "" {
		return "", nil
	}
	var r struct {
		Artists []struct {
			ID      string `json:"id"`
			Name    string `json:"name"`
			Score   int    `json:"score"`
			Aliases []struct {
				Name string `json:"name"`
			} `json:"aliases"`
		} `json:"artists"`
	}
	q := url.Values{"query": {`artist:"` + lucene(nombre) + `"`}, "limit": {"5"}}
	if err := mbGet(ctx, "artist", q, &r); err != nil {
		if err == ErrNoEncontrado {
			return "", nil
		}
		return "", err
	}
	for _, a := range r.Artists {
		if a.Score < 90 {
			continue
		}
		if normal(a.Name) == normal(nombre) {
			return a.ID, nil
		}
		for _, al := range a.Aliases {
			if normal(al.Name) == normal(nombre) {
				return a.ID, nil
			}
		}
	}
	if len(r.Artists) > 0 && r.Artists[0].Score == 100 {
		return r.Artists[0].ID, nil
	}
	return "", nil
}
