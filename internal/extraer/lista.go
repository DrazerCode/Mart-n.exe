package extraer

// Listas de reproducción de YouTube (0.10.17): qué videos tiene una, sin bajar nada.

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"net/url"
	"regexp"
	"slices"
	"strconv"
	"strings"
	"time"
)

// Hasta cuántos videos se muestran. Un mix lo arma YouTube al vuelo y no se acaba nunca.
const (
	TopeLista = 500
	TopeMix   = 50
)

type VideoLista struct {
	ID         string
	Titulo     string
	Artista    string
	DuracionMs int64
}

type InfoLista struct {
	Titulo string
	Canal  string
	Videos []VideoLista
	Total  int // cuántos dice YouTube que tiene (0 = no lo dice)
	Faltan int // privados, borrados o en vivo: no se pueden agregar
}

var idLista = regexp.MustCompile(`^[\w-]{10,64}$`)

// EsMix: las que arma YouTube a partir de un video.
func EsMix(lista string) bool { return strings.HasPrefix(lista, "RD") }

// Lista saca el identificador de la lista de un enlace, y el del video si además apunta a uno.
// "" si no es de una lista. Como en Video, nada más de lo pegado se usa.
func Lista(enlace string) (lista, video string) {
	enlace = strings.TrimSpace(enlace)
	if !strings.Contains(enlace, "://") {
		enlace = "https://" + enlace
	}
	u, err := url.Parse(enlace)
	if err != nil || (u.Scheme != "https" && u.Scheme != "http") ||
		!slices.Contains([]string{"youtu.be", "www.youtu.be", "youtube.com", "www.youtube.com", "m.youtube.com", "music.youtube.com"}, strings.ToLower(u.Hostname())) {
		return "", ""
	}
	lista = u.Query().Get("list")
	if !idLista.MatchString(lista) {
		return "", ""
	}
	video, _ = Video(enlace)
	return lista, video
}

// MirarLista pregunta qué videos tiene la lista. video solo hace falta en un mix: es de donde parte.
func MirarLista(ctx context.Context, carpeta, lista, video string) (InfoLista, error) {
	ctx, cancelar := context.WithTimeout(ctx, 90*time.Second)
	defer cancelar()
	dir, tope := "https://www.youtube.com/playlist?list="+lista, TopeLista
	if EsMix(lista) {
		if video == "" && len(lista) > 11 {
			video = lista[len(lista)-11:] // «RD» y el video
		}
		dir, tope = "https://www.youtube.com/watch?v="+video+"&list="+lista, TopeMix
	}
	c := ytdlp(ctx, carpeta, "--yes-playlist", "--flat-playlist", "--playlist-end", strconv.Itoa(tope), "-J", "--", dir)
	var sale, errores bytes.Buffer
	c.Stdout, c.Stderr = &sale, &errores
	if err := c.Run(); err != nil {
		return InfoLista{}, explicar(ctx, errores.String(), err)
	}
	return leerLista(sale.Bytes())
}

type entradaLista struct {
	ID       string  `json:"id"`
	Title    string  `json:"title"`
	Channel  string  `json:"channel"`
	Uploader string  `json:"uploader"`
	Duracion float64 `json:"duration"`
	EnVivo   string  `json:"live_status"`
}

func leerLista(datos []byte) (InfoLista, error) {
	var v struct {
		entradaLista
		Tipo    string         `json:"_type"`
		Total   int            `json:"playlist_count"`
		Entries []entradaLista `json:"entries"`
	}
	if err := json.Unmarshal(datos, &v); err != nil {
		return InfoLista{}, errors.New("yt-dlp devolvió una respuesta que no se entiende")
	}
	l := InfoLista{Titulo: v.Title, Canal: primero(v.Channel, v.Uploader), Total: v.Total}
	if v.Tipo != "playlist" { // a veces YouTube no entrega el mix y responde solo con el video
		v.Entries = []entradaLista{v.entradaLista}
		l.Total = 1
	}
	vistos := map[string]bool{}
	for _, e := range v.Entries {
		if vistos[e.ID] {
			continue
		}
		vistos[e.ID] = true
		// Los privados y borrados vienen sin duración y con el título entre corchetes.
		if !idVideo.MatchString(e.ID) || e.EnVivo == "is_live" || e.EnVivo == "is_upcoming" ||
			e.Duracion == 0 && (e.Title == "" || strings.HasPrefix(e.Title, "[")) {
			l.Faltan++
			continue
		}
		artista, titulo := DelTitulo(e.Title, primero(e.Channel, e.Uploader))
		l.Videos = append(l.Videos, VideoLista{e.ID, titulo, artista, int64(e.Duracion * 1000)})
	}
	if len(l.Videos) == 0 {
		return InfoLista{}, errors.New("esa lista no tiene videos que se puedan agregar")
	}
	return l, nil
}

func primero(v ...string) string {
	for _, x := range v {
		if x != "" {
			return x
		}
	}
	return ""
}
