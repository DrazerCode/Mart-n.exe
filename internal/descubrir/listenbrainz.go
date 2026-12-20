// Package descubrir busca música nueva para el Descubridor (v0.8, etapa 2).
//
// Fuentes (todas gratis y sin cuenta):
//   - ListenBrainz «labs»: artistas parecidos a uno dado (según lo que escucha la gente).
//   - ListenBrainz popularidad: las canciones y discos más escuchados de un artista.
//   - Apple (iTunes Search): la muestra de 30 s y el enlace para comprar.
//   - Cover Art Archive: la portada (la URL se arma con lo que da ListenBrainz).
//
// No depende de Wails ni de la base: musica/descubrir.go lo junta todo.
package descubrir

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"strings"
	"time"
)

// Direcciones (variables para que las pruebas usen un servidor falso).
var (
	URLListenBrainz = "https://api.listenbrainz.org/1/"
	URLLabs         = "https://labs.api.listenbrainz.org/"
	URLITunes       = "https://itunes.apple.com/"
	URLCoverArt     = "https://coverartarchive.org/"
	AgenteUsuario   = "ColeccionMusical/0.8 ( desktop music organizer )"
	// País de la tienda de Apple: precios y enlaces de Chile.
	PaisApple = "CL"
)

// El único conjunto de datos de artistas parecidos que ListenBrainz tiene publicado.
const algoritmoParecidos = "session_based_days_9000_session_300_contribution_5_threshold_15_limit_50_skip_30"

var cliente = &http.Client{Timeout: 20 * time.Second}

// ErrSinConexion: no se pudo llegar al servicio (se reintenta más tarde).
var ErrSinConexion = errors.New("sin conexión")

// ErrConClave: ListenBrainz pide una clave para esa consulta (desde 2025 lo hace con
// algunas, por los robots que copian datos). Entonces se usa Apple en su lugar.
var ErrConClave = errors.New("ListenBrainz pide clave")

func pedir(ctx context.Context, u string, salida any) error {
	req, err := http.NewRequestWithContext(ctx, "GET", u, nil)
	if err != nil {
		return err
	}
	req.Header.Set("User-Agent", AgenteUsuario)
	req.Header.Set("Accept", "application/json")
	resp, err := cliente.Do(req)
	if err != nil {
		return ErrSinConexion
	}
	defer resp.Body.Close()
	cuerpo, _ := io.ReadAll(io.LimitReader(resp.Body, 8<<20))
	switch {
	case resp.StatusCode == 401:
		return ErrConClave
	case resp.StatusCode == 404 || resp.StatusCode == 400:
		return nil // no hay datos: salida queda vacía
	case resp.StatusCode != 200:
		return fmt.Errorf("%s respondió %d", strings.SplitN(strings.TrimPrefix(u, "https://"), "/", 2)[0], resp.StatusCode)
	}
	return json.Unmarshal(cuerpo, salida)
}

// Parecido: un artista parecido, con su puntaje (más alto = más parecido).
type Parecido struct {
	MBID    string `json:"artist_mbid"`
	Nombre  string `json:"name"`
	Puntaje int    `json:"score"`
}

// Parecidos: artistas parecidos a mbid, del más parecido al menos.
func Parecidos(ctx context.Context, mbid string) ([]Parecido, error) {
	var l []Parecido
	q := url.Values{"artist_mbids": {mbid}, "algorithm": {algoritmoParecidos}}
	err := pedir(ctx, URLLabs+"similar-artists/json?"+q.Encode(), &l)
	return l, err
}

// Popular: una canción muy escuchada de un artista.
type Popular struct {
	Titulo    string `json:"recording_name"`
	Artista   string `json:"artist_name"`
	Disco     string `json:"release_name"`
	Release   string `json:"caa_release_mbid"`
	CAA       int64  `json:"caa_id"`
	Escuchas  int    `json:"total_listen_count"`
	Etiquetas []struct {
		Tag   string `json:"tag"`
		Count int    `json:"count"`
	} `json:"tags"`
}

// Canciones: las más escuchadas de un artista.
func Canciones(ctx context.Context, mbid string) ([]Popular, error) {
	var l []Popular
	err := pedir(ctx, URLListenBrainz+"popularity/top-recordings-for-artist/"+url.PathEscape(mbid), &l)
	return l, err
}

// DiscoPopular: un disco (grupo de ediciones) muy escuchado de un artista.
type DiscoPopular struct {
	Titulo   string
	Tipo     string // Album, EP, Single…
	Fecha    string
	Release  string
	CAA      int64
	Escuchas int
	Enlaces  map[string]string // de MusicBrainz: «purchase for download», «free download», bandcamp…
}

// Discos: los discos más escuchados de un artista (solo álbumes y EP).
func Discos(ctx context.Context, mbid string) ([]DiscoPopular, error) {
	var l []struct {
		Artist struct {
			Artists []struct {
				Rels map[string]string `json:"rels"`
			} `json:"artists"`
		} `json:"artist"`
		ReleaseGroup struct {
			Name           string `json:"name"`
			Date           string `json:"date"`
			Type           string `json:"type"`
			CAAID          int64  `json:"caa_id"`
			CAAReleaseMBID string `json:"caa_release_mbid"`
		} `json:"release_group"`
		Escuchas int `json:"total_listen_count"`
	}
	if err := pedir(ctx, URLListenBrainz+"popularity/top-release-groups-for-artist/"+url.PathEscape(mbid), &l); err != nil {
		return nil, err
	}
	var out []DiscoPopular
	for _, x := range l {
		rg := x.ReleaseGroup
		if rg.Type != "Album" && rg.Type != "EP" {
			continue
		}
		d := DiscoPopular{Titulo: rg.Name, Tipo: rg.Type, Fecha: rg.Date, Release: rg.CAAReleaseMBID, CAA: rg.CAAID, Escuchas: x.Escuchas}
		if len(x.Artist.Artists) > 0 {
			d.Enlaces = x.Artist.Artists[0].Rels
		}
		out = append(out, d)
	}
	return out, nil
}

// Portada: la URL de la imagen en Cover Art Archive ("" si no hay).
func Portada(release string, caa int64) string {
	if release == "" || caa == 0 {
		return ""
	}
	return fmt.Sprintf("%srelease/%s/%d-250.jpg", URLCoverArt, release, caa)
}
