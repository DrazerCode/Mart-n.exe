package juegos

import (
	"bytes"
	"context"
	"crypto/sha1"
	"encoding/hex"
	"errors"
	"fmt"
	"html"
	"image"
	"image/jpeg"
	_ "image/png"
	"io"
	"net/http"
	"net/url"
	"os"
	"path/filepath"
	"regexp"
	"slices"
	"strings"
	"sync"
	"sync/atomic"
	"time"

	"golang.org/x/image/draw"
)

// Portada, año, género, estudio y jugadores de cada juego. Las fichas salen de la base que trae
// RetroArch (si no está, se baja); las portadas, del servidor de miniaturas de RetroArch.
// Lo único que se pide a internet es la lista de una consola y cada portada por su nombre.

// Direcciones (variables para las pruebas).
var (
	servidorBases    = "https://raw.githubusercontent.com/libretro/libretro-database/master/rdb/"
	servidorPortadas = "https://thumbnails.libretro.com/"
)

const (
	ladoPortada = 640                 // px del lado más largo
	guardarDias = 30 * 24 * time.Hour // la lista de portadas se renueva cada mes
)

var cliente = &http.Client{Timeout: 60 * time.Second}

var errNoExiste = errors.New("no existe en el servidor")

// programa es como se presenta la app. Sin eso, el servidor de insignias de RetroAchievements responde 403.
const programa = "catalogo-de-juegos/1.0"

func bajar(ctx context.Context, direccion string) ([]byte, error) {
	p, err := http.NewRequestWithContext(ctx, http.MethodGet, direccion, nil)
	if err != nil {
		return nil, err
	}
	p.Header.Set("User-Agent", programa)
	r, err := cliente.Do(p)
	if err != nil {
		return nil, err
	}
	defer r.Body.Close()
	if r.StatusCode == http.StatusNotFound {
		return nil, errNoExiste
	}
	if r.StatusCode != http.StatusOK {
		return nil, fmt.Errorf("respuesta %d de %s", r.StatusCode, p.URL.Host)
	}
	return io.ReadAll(io.LimitReader(r.Body, 64<<20))
}

// guardarArchivo escribe aparte y después cambia el nombre: un corte no deja un archivo a medias.
func guardarArchivo(ruta string, datos []byte) error {
	if err := os.MkdirAll(filepath.Dir(ruta), 0o755); err != nil {
		return err
	}
	if err := os.WriteFile(ruta+".tmp", datos, 0o644); err != nil {
		return err
	}
	return os.Rename(ruta+".tmp", ruta)
}

// conDescarga lee un archivo ya bajado, o lo baja si falta o tiene más de «dias». Si no se puede
// renovar, sirve el viejo.
func conDescarga(ctx context.Context, ruta, direccion string, dias time.Duration) ([]byte, error) {
	info, err := os.Stat(ruta)
	if err == nil && (dias == 0 || time.Since(info.ModTime()) < dias) {
		return os.ReadFile(ruta)
	}
	datos, errBajar := bajar(ctx, direccion)
	if errBajar == nil {
		return datos, guardarArchivo(ruta, datos)
	}
	if err == nil {
		return os.ReadFile(ruta)
	}
	return nil, errBajar
}

var reCaja = regexp.MustCompile(`href="([^"]+)\.png"`)

func (c *Catalogo) conocidosDe(ctx context.Context, consola Consola) (*conocidos, error) {
	bases := filepath.Join(c.carpeta, "bases")
	var datos []byte
	if r := c.retroArch(); r != "" {
		datos, _ = os.ReadFile(filepath.Join(filepath.Dir(r), "database", "rdb", consola.Base+".rdb"))
	}
	lista, err := leerRDB(datos)
	if err != nil { // no está o no se entiende: la del servidor
		if datos, err = conDescarga(ctx, filepath.Join(bases, consola.ID+".rdb"), servidorBases+url.PathEscape(consola.Base)+".rdb", 0); err != nil {
			return nil, err
		}
		if lista, err = leerRDB(datos); err != nil {
			os.Remove(filepath.Join(bases, consola.ID+".rdb")) // que la próxima vez se baje de nuevo
			return nil, err
		}
	}
	cajas, err := c.listaDeCajas(ctx, consola)
	if err != nil {
		return nil, err
	}
	return prepararConocidos(lista, cajas), nil
}

// listaDeCajas son los nombres de todas las portadas de una consola que hay en el servidor.
func (c *Catalogo) listaDeCajas(ctx context.Context, consola Consola) ([]string, error) {
	indice, err := conDescarga(ctx, filepath.Join(c.carpeta, "bases", consola.ID+".portadas.html"), servidorPortadas+url.PathEscape(consola.Base)+"/Named_Boxarts/", guardarDias)
	if err != nil {
		return nil, err
	}
	var cajas []string
	for _, m := range reCaja.FindAllSubmatch(indice, -1) {
		if n, err := url.PathUnescape(html.UnescapeString(string(m[1]))); err == nil {
			cajas = append(cajas, n)
		}
	}
	return cajas, nil
}

// RutaPortada es el archivo de una portada ya bajada.
func (c *Catalogo) RutaPortada(huella string) string {
	return filepath.Join(c.carpeta, "portadas", huella+".jpg")
}

// traerPortada la baja (si no está) y devuelve su huella, que es su nombre en el disco.
func (c *Catalogo) traerPortada(ctx context.Context, consola Consola, caja string) (string, error) {
	if caja == "" {
		return "", nil
	}
	h := sha1.Sum([]byte(consola.ID + "/" + caja))
	huella := hex.EncodeToString(h[:8])
	if _, err := os.Stat(c.RutaPortada(huella)); err == nil {
		return huella, nil
	}
	datos, err := bajar(ctx, servidorPortadas+url.PathEscape(consola.Base)+"/Named_Boxarts/"+url.PathEscape(caja)+".png")
	if errors.Is(err, errNoExiste) {
		return "", nil
	} else if err != nil {
		return "", err
	}
	img, _, err := image.Decode(bytes.NewReader(datos))
	if err != nil {
		return "", nil // dañada en el servidor: se queda sin portada, como si no hubiera
	}
	return huella, c.guardarPortada(huella, img)
}

func (c *Catalogo) guardarPortada(huella string, img image.Image) error {
	return c.guardarImagen(huella, img, ladoPortada)
}

func (c *Catalogo) guardarImagen(huella string, img image.Image, lado int) error {
	var salida bytes.Buffer
	if err := jpeg.Encode(&salida, achicar(img, lado), &jpeg.Options{Quality: 88}); err != nil {
		return err
	}
	return guardarArchivo(c.RutaPortada(huella), salida.Bytes())
}

// achicar deja el lado más largo en «lado», sobre blanco si la imagen es transparente.
func achicar(img image.Image, lado int) image.Image {
	an, al := img.Bounds().Dx(), img.Bounds().Dy()
	if mayor := max(an, al); mayor > lado {
		an, al = max(1, an*lado/mayor), max(1, al*lado/mayor)
	}
	r := image.NewRGBA(image.Rect(0, 0, an, al))
	draw.Draw(r, r.Bounds(), image.White, image.Point{}, draw.Src)
	draw.CatmullRom.Scale(r, r.Bounds(), img, img.Bounds(), draw.Over, nil)
	return r
}

// Avance de Completar.
type Avance struct {
	Hechos int `json:"hechos"`
	Total  int `json:"total"`
}

type pendiente struct {
	id      int64
	archivo string // ruta completa
	consola string
	oficial string // ya se sabe cuál es: solo falta su portada
	aMano   bool
}

// pendientes son los que no se han revisado y los que perdieron el archivo de su portada.
func (c *Catalogo) pendientes() (map[string][]pendiente, int, error) {
	filas, err := c.bd.Query(`SELECT j.id, c.ruta, j.archivo, j.consola, j.oficial, j.a_mano, j.portada, j.revisado FROM juegos j JOIN carpetas c ON c.id = j.carpeta_id
		WHERE (j.revisado = 0 OR j.portada <> '') AND j.ausente = 0 AND c.quitada = 0 ORDER BY j.archivo`)
	if err != nil {
		return nil, 0, err
	}
	defer filas.Close()
	lista, total := map[string][]pendiente{}, 0
	for filas.Next() {
		var p pendiente
		var carpeta, archivo, portada string
		var revisado bool
		if err := filas.Scan(&p.id, &carpeta, &archivo, &p.consola, &p.oficial, &p.aMano, &portada, &revisado); err != nil {
			return nil, 0, err
		}
		if !revisado {
			p.oficial = ""
		} else if _, err := os.Stat(c.RutaPortada(portada)); err == nil {
			continue
		}
		p.archivo = filepath.Join(carpeta, filepath.FromSlash(archivo))
		if _, err := os.Stat(p.archivo); err != nil {
			continue // carpeta sin conexión: otro día
		}
		lista[p.consola] = append(lista[p.consola], p)
		total++
	}
	return lista, total, filas.Err()
}

// Completar busca los datos y la portada de los juegos que aún no los tienen. Si falla la
// conexión, esos quedan pendientes para la próxima vez y devuelve el error.
func (c *Catalogo) Completar(ctx context.Context, avisar func(Avance)) error {
	porConsola, total, err := c.pendientes()
	if err != nil || total == 0 {
		return err
	}
	var hechos atomic.Int64
	var primero error
	for _, consola := range Consolas {
		lista := porConsola[consola.ID]
		if len(lista) == 0 {
			continue
		}
		k, err := c.conocidosDe(ctx, consola)
		if err != nil {
			primero = errors.Join(primero, err)
			continue
		}
		cola := make(chan pendiente)
		var grupo sync.WaitGroup
		var mu sync.Mutex
		fallas := 0
		for range 4 { // de a cuatro: rápido sin cargar al servidor
			grupo.Go(func() {
				for p := range cola {
					mu.Lock()
					seguir := fallas < 5 && ctx.Err() == nil // sin internet no vale la pena insistir
					mu.Unlock()
					if !seguir {
						continue
					}
					if err := c.completarUno(ctx, k, consola, p); err != nil {
						mu.Lock()
						fallas++
						primero = errors.Join(primero, err)
						mu.Unlock()
					}
					avisar(Avance{int(hechos.Add(1)), total})
				}
			})
		}
		for _, p := range lista {
			cola <- p
		}
		close(cola)
		grupo.Wait()
		if ctx.Err() != nil {
			return ctx.Err()
		}
	}
	return primero
}

func (c *Catalogo) completarUno(ctx context.Context, k *conocidos, consola Consola, p pendiente) error {
	if p.oficial != "" {
		return c.ponerDatos(ctx, k, consola, p.id, p.oficial, p.aMano)
	}
	var crcs []uint32
	var err error
	if !consola.Disco {
		if crcs, err = huellasDe(p.archivo, consola); err != nil {
			return err
		}
	}
	oficial := k.reconocer(filepath.Base(p.archivo), crcs, serieDe(p.archivo, consola))
	return c.ponerDatos(ctx, k, consola, p.id, oficial, false)
}

func (c *Catalogo) ponerDatos(ctx context.Context, k *conocidos, consola Consola, id int64, oficial string, aMano bool) error {
	var d Conocido
	portada := ""
	if oficial != "" {
		d = k.datosDe(oficial)
		var err error
		if portada, err = c.traerPortada(ctx, consola, k.cajaDe(oficial)); err != nil {
			return err
		}
	}
	// Si Martin lo corrigió mientras tanto, manda lo suyo.
	_, err := c.bd.Exec(`UPDATE juegos SET oficial = ?, anio = ?, genero = ?, estudio = ?, jugadores = ?, portada = ?, revisado = 1, a_mano = ?,
		ra_revisado = CASE WHEN oficial = ? THEN ra_revisado ELSE 0 END -- con otro nombre, otros logros
		WHERE id = ? AND (a_mano = 0 OR ?)`, oficial, d.Anio, d.Genero, d.Estudio, d.Jugadores, portada, aMano, oficial, id, aMano)
	return err
}

// Opcion para decir a mano qué juego es.
type Opcion struct {
	Nombre  string `json:"nombre"` // el oficial
	Titulo  string `json:"titulo"`
	Region  string `json:"region"`
	Portada bool   `json:"portada"`
}

// Buscar en los juegos conocidos de la consola de ese juego.
func (c *Catalogo) Buscar(ctx context.Context, id int64, que string) ([]Opcion, error) {
	k, _, err := c.conocidosDeJuego(ctx, id)
	if err != nil {
		return nil, err
	}
	palabras := clavesDe(que)
	lista := []Opcion{}
	if len(palabras) == 0 {
		return lista, nil
	}
	// Una sola por título y región: la base trae además muestras, revisiones y reediciones.
	donde := map[string]int{}
	for _, x := range k.lista {
		if strings.Contains(x.Nombre, "[") {
			continue
		}
		n := leerOficial(x.Nombre)
		t := clave(n.Titulo)
		if !tieneTodas(t, palabras) {
			continue
		}
		o := Opcion{x.Nombre, n.Titulo, n.Region, k.cajaDe(x.Nombre) != ""}
		if i, ya := donde[t+n.Region]; ya {
			if mejor([]string{lista[i].Nombre, o.Nombre}, n.Region) == o.Nombre {
				lista[i] = o
			}
			continue
		}
		donde[t+n.Region] = len(lista)
		lista = append(lista, o)
	}
	return primeras(lista), nil
}

func clavesDe(que string) (palabras []string) {
	for _, p := range strings.Fields(que) {
		if p = clave(p); p != "" {
			palabras = append(palabras, p)
		}
	}
	return palabras
}

func tieneTodas(titulo string, palabras []string) bool {
	return !slices.ContainsFunc(palabras, func(p string) bool { return !strings.Contains(titulo, p) })
}

// primeras ordena por parecido a lo escrito y deja las que caben en la ventanita.
func primeras(lista []Opcion) []Opcion {
	slices.SortFunc(lista, func(a, b Opcion) int {
		if d := len(a.Titulo) - len(b.Titulo); d != 0 { // el que menos se aleja de lo escrito
			return d
		}
		if a.Titulo != b.Titulo {
			return strings.Compare(a.Titulo, b.Titulo)
		}
		if a.Portada != b.Portada {
			if a.Portada {
				return -1
			}
			return 1
		}
		return strings.Compare(a.Nombre, b.Nombre)
	})
	return lista[:min(len(lista), 40)]
}

func (c *Catalogo) conocidosDeJuego(ctx context.Context, id int64) (*conocidos, Consola, error) {
	var idConsola string
	if err := c.bd.QueryRow(`SELECT consola FROM juegos WHERE id = ?`, id).Scan(&idConsola); err != nil {
		return nil, Consola{}, err
	}
	consola, ok := buscarConsola(idConsola)
	if !ok {
		return nil, consola, fmt.Errorf("consola desconocida: %s", idConsola)
	}
	c.muUltima.Lock()
	defer c.muUltima.Unlock()
	if c.ultima == nil || c.ultimaDe != consola.ID { // mientras se escribe se busca varias veces
		k, err := c.conocidosDe(ctx, consola)
		if err != nil {
			return nil, consola, err
		}
		c.ultima, c.ultimaDe = k, consola.ID
	}
	return c.ultima, consola, nil
}

// SoltarBusqueda libera lo que quedó cargado al terminar de buscar.
func (c *Catalogo) SoltarBusqueda() {
	c.muUltima.Lock()
	c.ultima, c.cajas, c.cajasDe = nil, nil, ""
	c.muUltima.Unlock()
}

// EsEste: Martin dice qué juego es. Con «» vuelve a buscarlo la app (en el próximo Completar).
func (c *Catalogo) EsEste(ctx context.Context, id int64, oficial string) error {
	if oficial == "" {
		_, err := c.bd.Exec(`UPDATE juegos SET revisado = 0, a_mano = 0 WHERE id = ?`, id)
		return err
	}
	k, consola, err := c.conocidosDeJuego(ctx, id)
	if err != nil {
		return err
	}
	return c.ponerDatos(ctx, k, consola, id, oficial, true)
}
