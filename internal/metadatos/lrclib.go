package metadatos

// Letras desde LRCLIB (https://lrclib.net): base libre de letras, muchas con
// tiempos (formato LRC). No pide clave. Se busca por artista + título + disco +
// duración; si no calza exacto, se busca más suelto y se elige la de duración
// parecida (±3 s), prefiriendo las sincronizadas.

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"math"
	"net/http"
	"net/url"
	"strings"
)

// URLLRCLIB se puede cambiar en las pruebas.
var URLLRCLIB = "https://lrclib.net/api/"

// Letra encontrada para una canción.
type Letra struct {
	Sincronizada string `json:"sincronizada"` // LRC: «[01:23.45] texto»
	Simple       string `json:"simple"`
	Instrumental bool   `json:"instrumental"`
}

// Encontrada: hay algo que guardar (o se sabe que no tiene letra).
func (l Letra) Encontrada() bool { return l.Sincronizada != "" || l.Simple != "" || l.Instrumental }

// ErrSinRed: no se pudo hablar con LRCLIB (distinto de «no la tiene»).
var ErrSinRed = errors.New("no se pudo conectar con LRCLIB (¿hay internet?)")

type resultadoLRCLIB struct {
	Pista        string  `json:"trackName"`
	Artista      string  `json:"artistName"`
	Disco        string  `json:"albumName"`
	Duracion     float64 `json:"duration"`
	Instrumental bool    `json:"instrumental"`
	Simple       string  `json:"plainLyrics"`
	Sincronizada string  `json:"syncedLyrics"`
}

func (r resultadoLRCLIB) letra() Letra {
	return Letra{Sincronizada: strings.TrimSpace(r.Sincronizada), Simple: strings.TrimSpace(r.Simple), Instrumental: r.Instrumental}
}

// BuscarLetra pide la letra de una canción. Letra vacía (sin error) = LRCLIB no la tiene.
func BuscarLetra(ctx context.Context, artista, titulo, disco string, duracionS int) (Letra, error) {
	artista, titulo = strings.TrimSpace(artista), strings.TrimSpace(titulo)
	if artista == "" || titulo == "" {
		return Letra{}, nil
	}
	q := url.Values{"artist_name": {artista}, "track_name": {titulo}}
	if disco != "" {
		q.Set("album_name", disco)
	}
	if duracionS > 0 {
		q.Set("duration", fmt.Sprint(duracionS))
	}
	var r resultadoLRCLIB
	err := lrclibGet(ctx, "get", q, &r)
	if err == nil && r.letra().Encontrada() {
		return r.letra(), nil
	}
	if err != nil && !errors.Is(err, ErrNoEncontrado) {
		return Letra{}, err
	}
	// Más suelto: sin disco ni duración exacta.
	var lista []resultadoLRCLIB
	if err := lrclibGet(ctx, "search", url.Values{"artist_name": {artista}, "track_name": {titulo}}, &lista); err != nil {
		if errors.Is(err, ErrNoEncontrado) {
			return Letra{}, nil
		}
		return Letra{}, err
	}
	return elegirLetra(lista, titulo, duracionS), nil
}

// elegirLetra: de los resultados de búsqueda, el de título igual y duración parecida;
// entre esos, primero los sincronizados.
func elegirLetra(lista []resultadoLRCLIB, titulo string, duracionS int) Letra {
	var mejor *resultadoLRCLIB
	puntos := -1
	for i := range lista {
		r := &lista[i]
		if !r.letra().Encontrada() || normal(r.Pista) != normal(titulo) {
			continue
		}
		if duracionS > 0 && r.Duracion > 0 && math.Abs(r.Duracion-float64(duracionS)) > 3 {
			continue
		}
		p := 0
		if r.Sincronizada != "" {
			p += 2
		}
		if r.Simple != "" {
			p++
		}
		if p > puntos {
			mejor, puntos = r, p
		}
	}
	if mejor == nil {
		return Letra{}
	}
	return mejor.letra()
}

func lrclibGet(ctx context.Context, ruta string, q url.Values, salida any) error {
	req, _ := http.NewRequestWithContext(ctx, "GET", URLLRCLIB+ruta+"?"+q.Encode(), nil)
	req.Header.Set("User-Agent", AgenteUsuario)
	resp, err := clienteHTTP.Do(req)
	if err != nil {
		if ctx.Err() != nil {
			return ctx.Err()
		}
		return ErrSinRed
	}
	defer resp.Body.Close()
	cuerpo, _ := io.ReadAll(io.LimitReader(resp.Body, 4<<20))
	switch resp.StatusCode {
	case 200:
		return json.Unmarshal(cuerpo, salida)
	case 404:
		return ErrNoEncontrado
	default:
		return fmt.Errorf("LRCLIB respondió %d: %w", resp.StatusCode, ErrSinRed)
	}
}
