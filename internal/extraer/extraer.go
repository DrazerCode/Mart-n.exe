package extraer

import (
	"bufio"
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"image"
	"image/draw"
	"image/jpeg"
	"io"
	"net/url"
	"os/exec"
	"path/filepath"
	"regexp"
	"slices"
	"strconv"
	"strings"
	"time"
)

// Info: lo que se propone para la canción. Todo se puede corregir antes de guardar.
type Info struct {
	Titulo     string
	Artista    string
	Disco      string
	Anio       int
	DuracionMs int64
}

var ErrEnlace = errors.New("ese enlace no es de un video de YouTube")

var idVideo = regexp.MustCompile(`^[\w-]{11}$`)

// Video saca el identificador de un enlace de YouTube. Solo se usa eso: el resto de lo pegado
// (listas, seguimiento…) se bota.
func Video(enlace string) (string, error) {
	enlace = strings.TrimSpace(enlace)
	if !strings.Contains(enlace, "://") {
		enlace = "https://" + enlace
	}
	u, err := url.Parse(enlace)
	if err != nil || (u.Scheme != "https" && u.Scheme != "http") {
		return "", ErrEnlace
	}
	partes := strings.Split(strings.Trim(u.Path, "/"), "/")
	id := ""
	switch strings.ToLower(u.Hostname()) {
	case "youtu.be", "www.youtu.be":
		id = partes[0]
	case "youtube.com", "www.youtube.com", "m.youtube.com", "music.youtube.com":
		if partes[0] == "watch" {
			id = u.Query().Get("v")
		} else if len(partes) > 1 && slices.Contains([]string{"shorts", "live", "embed"}, partes[0]) {
			id = partes[1]
		}
	}
	if !idVideo.MatchString(id) {
		return "", ErrEnlace
	}
	return id, nil
}

func ytdlp(ctx context.Context, carpeta string, args ...string) *exec.Cmd {
	base := []string{"--ignore-config", "--no-playlist", "--no-warnings", "--encoding", "utf-8", "--socket-timeout", "20"}
	if deno := herramientas[1].ruta(carpeta); deno != "" {
		base = append(base, "--js-runtimes", "deno:"+deno)
	}
	return programa(ctx, herramientas[0].ruta(carpeta), append(base, args...)...)
}

func programa(ctx context.Context, ruta string, args ...string) *exec.Cmd {
	c := exec.CommandContext(ctx, ruta, args...)
	alistar(c)
	c.WaitDelay = 5 * time.Second
	return c
}

// Mirar pregunta por el video, sin bajarlo.
func Mirar(ctx context.Context, carpeta, id string) (Info, error) {
	ctx, cancelar := context.WithTimeout(ctx, 90*time.Second)
	defer cancelar()
	c := ytdlp(ctx, carpeta, "-J", "--", "https://www.youtube.com/watch?v="+id)
	var sale, errores bytes.Buffer
	c.Stdout, c.Stderr = &sale, &errores
	if err := c.Run(); err != nil {
		return Info{}, explicar(ctx, errores.String(), err)
	}
	return leerInfo(sale.Bytes())
}

func leerInfo(datos []byte) (Info, error) {
	var v struct {
		Title, Track, Artist, Album, Channel, Uploader string
		Artists                                        []string
		Anio                                           int     `json:"release_year"`
		Duracion                                       float64 `json:"duration"`
		EnVivo                                         bool    `json:"is_live"`
	}
	if err := json.Unmarshal(datos, &v); err != nil {
		return Info{}, errors.New("yt-dlp devolvió una respuesta que no se entiende")
	}
	if v.EnVivo {
		return Info{}, errors.New("es una transmisión en vivo: espera a que termine")
	}
	i := Info{Titulo: v.Track, Artista: v.Artist, Disco: v.Album, Anio: v.Anio, DuracionMs: int64(v.Duracion * 1000)}
	if len(v.Artists) > 0 {
		i.Artista = strings.Join(v.Artists, ", ")
	}
	canal := v.Channel
	if canal == "" {
		canal = v.Uploader
	}
	artista, titulo := DelTitulo(v.Title, canal)
	if i.Titulo == "" {
		i.Titulo = titulo
	}
	if i.Artista == "" {
		i.Artista = artista
	}
	return i, nil
}

var (
	adorno = regexp.MustCompile(`(?i)\s*[\(\[][^\)\]]*\b(official|oficial|video|videoclip|audio|lyrics?|letra|visuali[sz]er|hd|hq|4k)\b[^\)\]]*[\)\]]`)
	guion  = regexp.MustCompile(`\s+[-–—]\s+`)
)

// DelTitulo separa «Artista - Título (Official Video)». Si no hay guion, el artista es el canal.
func DelTitulo(titulo, canal string) (artista, limpio string) {
	limpio = strings.TrimSpace(adorno.ReplaceAllString(titulo, ""))
	if limpio == "" {
		limpio = strings.TrimSpace(titulo)
	}
	if p := guion.Split(limpio, 2); len(p) == 2 && p[0] != "" && p[1] != "" {
		return strings.TrimSpace(p[0]), strings.Trim(strings.TrimSpace(p[1]), `"“”`)
	}
	return strings.TrimSpace(strings.TrimSuffix(strings.TrimSuffix(canal, " - Topic"), "VEVO")), limpio
}

// Bajar guarda en dir el mejor audio del video, tal como está en YouTube, y devuelve su ruta.
func Bajar(ctx context.Context, carpeta, id, dir string, avance func(float64)) (string, error) {
	c := ytdlp(ctx, carpeta, "-f", "bestaudio/best", "-o", filepath.Join(dir, "audio.%(ext)s"),
		"--fixup", "never", "--quiet", "--progress", "--newline",
		"--progress-template", "download:%(progress.downloaded_bytes)s/%(progress.total_bytes,progress.total_bytes_estimate)s",
		"--", "https://www.youtube.com/watch?v="+id)
	err := correr(c, func(linea string) {
		hecho, total, _ := strings.Cut(linea, "/")
		h, e1 := strconv.ParseFloat(hecho, 64)
		t, e2 := strconv.ParseFloat(total, 64)
		if e1 == nil && e2 == nil && t > 0 {
			avance(min(h/t, 1))
		}
	})
	if err != nil {
		return "", explicar(ctx, err.Error(), err)
	}
	hay, _ := filepath.Glob(filepath.Join(dir, "audio.*"))
	if len(hay) != 1 {
		return "", errors.New("yt-dlp no dejó el audio")
	}
	return hay[0], nil
}

var (
	reDuracion = regexp.MustCompile(`Duration: (\d+):(\d+):(\d+)\.(\d+)`)
	reAudio    = regexp.MustCompile(`Stream #.*: Audio:`)
)

// MirarArchivo: cuánto dura un video del PC. Falla si no tiene audio.
func MirarArchivo(ctx context.Context, carpeta, ruta string) (int64, error) {
	c := programa(ctx, herramientas[2].ruta(carpeta), "-hide_banner", "-nostdin", "-i", ruta)
	datos, _ := c.CombinedOutput() // sin archivo de salida siempre «falla», pero antes lo describe
	if !reAudio.Match(datos) {
		return 0, errors.New("ese archivo no tiene audio que se pueda sacar")
	}
	m := reDuracion.FindSubmatch(datos)
	if m == nil {
		return 0, nil
	}
	n := func(i int) int64 { v, _ := strconv.ParseInt(string(m[i]), 10, 64); return v }
	return ((n(1)*60+n(2))*60+n(3))*1000 + n(4)*10, nil
}

// AMP3 convierte la primera pista de audio a MP3 de calidad máxima variable (V0, unos 245 kbps).
// MP3 y no el formato original, porque es lo que la app sabe editar, nivelar y analizar.
func AMP3(ctx context.Context, carpeta, entrada, salida string, duracionMs int64, avance func(float64)) error {
	c := programa(ctx, herramientas[2].ruta(carpeta), "-hide_banner", "-nostdin", "-loglevel", "error", "-y", "-i", entrada,
		"-map", "0:a:0", "-map_metadata", "-1", "-c:a", "libmp3lame", "-q:a", "0", "-id3v2_version", "3", "-progress", "pipe:1", salida)
	err := correr(c, func(linea string) {
		if us, ok := strings.CutPrefix(linea, "out_time_us="); ok && duracionMs > 0 {
			if n, err := strconv.ParseFloat(us, 64); err == nil {
				avance(max(0, min(n/1000/float64(duracionMs), 1)))
			}
		}
	})
	if err != nil {
		if ctx.Err() != nil {
			return ctx.Err()
		}
		return fmt.Errorf("no se pudo convertir el audio: %s", ultimaLinea(err.Error()))
	}
	return nil
}

// correr lee la salida línea por línea. Si falla, el error es lo que el programa dijo.
func correr(c *exec.Cmd, linea func(string)) error {
	var errores bytes.Buffer
	c.Stderr = &errores
	sale, err := c.StdoutPipe()
	if err != nil {
		return err
	}
	if err := c.Start(); err != nil {
		return err
	}
	for l := bufio.NewScanner(sale); l.Scan(); {
		linea(strings.TrimSpace(l.Text()))
	}
	if err := c.Wait(); err != nil {
		if errores.Len() > 0 {
			return errors.New(errores.String())
		}
		return err
	}
	return nil
}

// ErrVideo: el problema es del video, no de yt-dlp. Renovarlo no lo arregla.
type ErrVideo string

func (e ErrVideo) Error() string { return string(e) }

// ErrBloqueo: YouTube frenó las descargas. No es de un video: el siguiente fallaría igual.
var ErrBloqueo = ErrVideo("YouTube está pidiendo comprobar que no eres un robot: prueba más tarde")

func explicar(ctx context.Context, dicho string, err error) error {
	if errors.Is(ctx.Err(), context.DeadlineExceeded) {
		return errors.New("YouTube tardó demasiado en responder")
	}
	if ctx.Err() != nil {
		return ctx.Err()
	}
	b := strings.ToLower(dicho)
	if strings.Contains(b, "not a bot") || strings.Contains(b, "http error 429") {
		return ErrBloqueo
	}
	for _, x := range [][2]string{
		{"private video", "el video es privado"},
		{"confirm your age", "el video pide una cuenta con la edad verificada"},
		{"members-only", "el video es solo para miembros del canal"},
		{"not available in your country", "el video no está disponible en tu país"},
		{"playlist does not exist", "esa lista no existe o es privada"},
		{"video unavailable", "el video ya no está disponible"},
		{"drm protected", "el video está protegido contra copia"},
	} {
		if strings.Contains(b, x[0]) {
			return ErrVideo(x[1])
		}
	}
	for _, x := range []string{"getaddrinfo", "failed to resolve", "timed out", "unable to connect", "connection refused"} {
		if strings.Contains(b, x) {
			return ErrVideo("no se pudo llegar a YouTube: revisa tu conexión")
		}
	}
	if l := ultimaLinea(dicho); l != "" {
		return errors.New("yt-dlp: " + l)
	}
	return err
}

func ultimaLinea(s string) string {
	l := strings.Split(strings.TrimSpace(s), "\n")
	r := []rune(strings.TrimSpace(strings.TrimPrefix(l[len(l)-1], "ERROR: ")))
	return string(r[:min(len(r), 200)])
}

// URLImagenes se cambia en las pruebas.
var URLImagenes = "https://i.ytimg.com"

// Portada: la miniatura del video, cortada al centro en cuadrado. nil si no hay.
func Portada(ctx context.Context, id string) []byte {
	ctx, cancelar := context.WithTimeout(ctx, 15*time.Second)
	defer cancelar()
	for _, n := range []string{"maxresdefault", "hq720", "mqdefault"} { // las tres son 16:9, sin franjas negras
		r, err := pedir(ctx, URLImagenes+"/vi/"+id+"/"+n+".jpg")
		if err != nil {
			continue
		}
		img, _, err := image.Decode(io.LimitReader(r.Body, 10<<20))
		r.Body.Close()
		if err == nil {
			return cuadrar(img)
		}
	}
	return nil
}

func cuadrar(img image.Image) []byte {
	b := img.Bounds()
	lado := min(b.Dx(), b.Dy())
	sale := image.NewRGBA(image.Rect(0, 0, lado, lado))
	draw.Draw(sale, sale.Bounds(), img, image.Pt(b.Min.X+(b.Dx()-lado)/2, b.Min.Y+(b.Dy()-lado)/2), draw.Src)
	var buf bytes.Buffer
	if jpeg.Encode(&buf, sale, &jpeg.Options{Quality: 90}) != nil {
		return nil
	}
	return buf.Bytes()
}
