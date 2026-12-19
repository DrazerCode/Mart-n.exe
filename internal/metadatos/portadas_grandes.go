package metadatos

// Mejorar portadas (v0.7, 0.6.2). Para una portada chica (o borrosa):
//  1. Buscar la ORIGINAL en grande: Cover Art Archive (por MusicBrainz) o Apple Music.
//  2. Si no hay, agrandarla x4 con IA en el mismo PC (agrandar.go, Real-ESRGAN).

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"image"
	"net/url"
	"regexp"
	"strings"
)

// URLITunes se puede cambiar en las pruebas.
var URLITunes = "https://itunes.apple.com/"

// PortadaGrande: una imagen encontrada y de dónde salió.
type PortadaGrande struct {
	Datos  []byte
	Ancho  int
	Alto   int
	Fuente string // "MusicBrainz", "Apple Music" o "IA"
}

func ladoMenor(datos []byte) (ancho, alto int, ok bool) {
	c, _, err := image.DecodeConfig(bytes.NewReader(datos))
	if err != nil {
		return 0, 0, false
	}
	return c.Width, c.Height, true
}

// sinAgregados quita lo que las tiendas le ponen al nombre: « - Single», «(Deluxe Edition)», «[Remastered]».
var agregados = regexp.MustCompile(`(?i)\s*(\(|\[)[^)\]]*(deluxe|remaster|edition|edición|expanded|version|versión|anniversary|bonus)[^)\]]*(\)|\])|\s+-\s+(single|ep)$`)

func mismoDisco(a, b string) bool {
	return normal(agregados.ReplaceAllString(a, "")) == normal(agregados.ReplaceAllString(b, ""))
}

// BuscarPortadaGrande busca una portada original del disco de al menos «minimo» px
// de lado. nil sin error = no la hay. ErrSinRed solo si no se pudo preguntar a nadie.
func BuscarPortadaGrande(ctx context.Context, artista, disco string, minimo int) (*PortadaGrande, error) {
	artista, disco = strings.TrimSpace(artista), strings.TrimSpace(disco)
	if disco == "" || artista == "" || artista == "Artista desconocido" {
		return nil, nil
	}
	sinRed := 0
	// 1. MusicBrainz → Cover Art Archive.
	var res struct {
		Releases []mbEdicion `json:"releases"`
	}
	q := `release:"` + lucene(disco) + `" AND artist:"` + lucene(artista) + `"`
	if err := mbGet(ctx, "release", url.Values{"query": {q}, "limit": {"8"}}, &res); err != nil && !errors.Is(err, ErrNoEncontrado) {
		sinRed++
	}
	probadas := 0
	for _, e := range res.Releases {
		if probadas >= 3 || ctx.Err() != nil {
			break
		}
		if e.Score < 85 || !mismoDisco(e.Title, disco) || normal(credito(e.ArtistCredit)) != normal(artista) {
			continue
		}
		probadas++
		datos, err := DescargarPortada(ctx, e.ID, e.ReleaseGroup.ID)
		if err != nil {
			continue
		}
		if an, al, ok := ladoMenor(datos); ok && min(an, al) >= minimo {
			return &PortadaGrande{Datos: datos, Ancho: an, Alto: al, Fuente: "MusicBrainz"}, nil
		}
	}
	// 2. Apple Music (búsqueda pública de iTunes): las portadas vienen hasta 3000 px.
	var it struct {
		Resultados []struct {
			Disco   string `json:"collectionName"`
			Artista string `json:"artistName"`
			Imagen  string `json:"artworkUrl100"`
		} `json:"results"`
	}
	u := URLITunes + "search?" + url.Values{"term": {artista + " " + disco}, "entity": {"album"}, "limit": {"15"}}.Encode()
	cuerpo, err := descargar(ctx, u, 2<<20)
	if err != nil {
		sinRed++
	} else if err := json.Unmarshal(cuerpo, &it); err == nil {
		for _, r := range it.Resultados {
			if !mismoDisco(r.Disco, disco) || normal(r.Artista) != normal(artista) || !strings.Contains(r.Imagen, "100x100") {
				continue
			}
			datos, err := descargar(ctx, strings.Replace(r.Imagen, "100x100", "1400x1400", 1), 20<<20)
			if err != nil {
				continue
			}
			if an, al, ok := ladoMenor(datos); ok && min(an, al) >= minimo {
				return &PortadaGrande{Datos: datos, Ancho: an, Alto: al, Fuente: "Apple Music"}, nil
			}
		}
	}
	if sinRed == 2 {
		return nil, ErrSinRed
	}
	return nil, nil
}
