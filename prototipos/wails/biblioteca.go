package main

// biblioteca.go: lee una carpeta de música y agrupa las canciones en discos.
// En la prueba todo vive en memoria; la app real lo guardará en SQLite.

import (
	"io/fs"
	"net/http"
	"os"
	"path/filepath"
	"runtime"
	"sort"
	"strconv"
	"strings"
	"sync"
	"time"

	"github.com/dhowden/tag"
	"github.com/wailsapp/wails/v3/pkg/application"
)

// Cancion es lo que la interfaz necesita saber de cada pista.
type Cancion struct {
	ID     int    `json:"id"`
	Titulo string `json:"titulo"`
	Pista  int    `json:"pista"`
	Disco  int    `json:"disco"` // número de disco dentro del álbum (CD 1, CD 2…)
	ruta   string // no se envía a la interfaz: el audio se pide por ID
}

// Disco agrupa canciones con el mismo artista y álbum.
type Disco struct {
	ID        int       `json:"id"`
	Titulo    string    `json:"titulo"`
	Artista   string    `json:"artista"`
	Anio      int       `json:"anio"`
	Genero    string    `json:"genero"`
	Portada   bool      `json:"portada"`
	Canciones []Cancion `json:"canciones"`
}

// Resultado es lo que devuelve un escaneo, con sus tiempos para comparar.
type Resultado struct {
	Carpeta   string  `json:"carpeta"`
	Discos    []Disco `json:"discos"`
	Canciones int     `json:"canciones"`
	Segundos  float64 `json:"segundos"`
}

// Biblioteca es el "servicio" que Wails expone a JavaScript.
// Cada método público se puede llamar desde la interfaz.
type Biblioteca struct {
	mu       sync.RWMutex
	rutas    map[int]string // ID de canción → archivo
	portadas map[int][]byte // ID de disco → imagen
	tipos    map[int]string // ID de disco → tipo MIME de la imagen
}

func NuevaBiblioteca() *Biblioteca {
	return &Biblioteca{rutas: map[int]string{}, portadas: map[int][]byte{}, tipos: map[int]string{}}
}

// ElegirCarpeta abre el diálogo nativo de Windows para elegir una carpeta.
func (b *Biblioteca) ElegirCarpeta() string {
	ruta, _ := application.Get().Dialog.OpenFile().
		SetTitle("Elige tu carpeta de música").
		CanChooseDirectories(true).
		CanChooseFiles(false).
		PromptForSingleSelection()
	return ruta
}

var extensiones = map[string]bool{".mp3": true, ".flac": true, ".m4a": true, ".ogg": true}

// leida es una canción leída del disco, antes de agruparla.
type leida struct {
	ruta                        string
	titulo, album, artista, gen string
	anio, pista, disco          int
	imagen                      []byte
	mime                        string
}

// Escanear recorre la carpeta (y subcarpetas), lee las etiquetas en paralelo
// y devuelve los discos ordenados por artista y año.
func (b *Biblioteca) Escanear(carpeta string) (Resultado, error) {
	inicio := time.Now()

	// 1. Buscar los archivos de audio.
	var archivos []string
	err := filepath.WalkDir(carpeta, func(ruta string, d fs.DirEntry, err error) error {
		if err != nil {
			return nil // una carpeta sin permiso no detiene el escaneo
		}
		if !d.IsDir() && extensiones[strings.ToLower(filepath.Ext(ruta))] {
			archivos = append(archivos, ruta)
		}
		return nil
	})
	if err != nil {
		return Resultado{}, err
	}

	// 2. Leer las etiquetas con varios "trabajadores" a la vez (uno por núcleo).
	leidas := make([]leida, len(archivos))
	trabajos := make(chan int)
	var wg sync.WaitGroup
	for w := 0; w < runtime.NumCPU(); w++ {
		wg.Add(1)
		go func() {
			defer wg.Done()
			for i := range trabajos {
				leidas[i] = leerArchivo(archivos[i])
			}
		}()
	}
	for i := range archivos {
		trabajos <- i
	}
	close(trabajos)
	wg.Wait()

	// 3. Agrupar en discos (mismo artista + mismo álbum = mismo disco).
	indice := map[string]*Disco{}
	portadaDe := map[*Disco]int{} // disco → índice de la canción que trae la portada
	var lista []*Disco
	rutas := map[int]string{}
	for i, l := range leidas {
		clave := strings.ToLower(l.artista + "\x00" + l.album)
		d, ok := indice[clave]
		if !ok {
			d = &Disco{Titulo: l.album, Artista: l.artista, Anio: l.anio, Genero: l.gen}
			indice[clave] = d
			lista = append(lista, d)
		}
		if d.Anio == 0 {
			d.Anio = l.anio
		}
		if d.Genero == "" {
			d.Genero = l.gen
		}
		d.Canciones = append(d.Canciones, Cancion{ID: i, Titulo: l.titulo, Pista: l.pista, Disco: l.disco, ruta: l.ruta})
		rutas[i] = l.ruta
		if _, tiene := portadaDe[d]; !tiene && l.imagen != nil {
			portadaDe[d] = i
			d.Portada = true
		}
	}

	// 4. Ordenar discos por artista y año, y canciones por número de pista.
	sort.Slice(lista, func(i, j int) bool {
		a, c := strings.ToLower(lista[i].Artista), strings.ToLower(lista[j].Artista)
		if a != c {
			return a < c
		}
		return lista[i].Anio < lista[j].Anio
	})
	discos := make([]Disco, len(lista))
	portadas := map[int][]byte{}
	tipos := map[int]string{}
	for i, d := range lista {
		d.ID = i
		sort.Slice(d.Canciones, func(x, y int) bool {
			if d.Canciones[x].Disco != d.Canciones[y].Disco {
				return d.Canciones[x].Disco < d.Canciones[y].Disco
			}
			return d.Canciones[x].Pista < d.Canciones[y].Pista
		})
		if j, ok := portadaDe[d]; ok {
			portadas[i] = leidas[j].imagen
			tipos[i] = leidas[j].mime
		}
		discos[i] = *d
	}

	b.mu.Lock()
	b.rutas, b.portadas, b.tipos = rutas, portadas, tipos
	b.mu.Unlock()

	return Resultado{Carpeta: carpeta, Discos: discos, Canciones: len(archivos), Segundos: time.Since(inicio).Seconds()}, nil
}

// leerArchivo abre un archivo y lee sus etiquetas. Si no tiene etiquetas,
// usa el nombre del archivo y de la carpeta.
func leerArchivo(ruta string) leida {
	l := leida{
		ruta:    ruta,
		titulo:  strings.TrimSuffix(filepath.Base(ruta), filepath.Ext(ruta)),
		album:   filepath.Base(filepath.Dir(ruta)),
		artista: "Artista desconocido",
	}
	f, err := os.Open(ruta)
	if err != nil {
		return l
	}
	defer f.Close()
	m, err := tag.ReadFrom(f)
	if err != nil {
		return l
	}
	if v := strings.TrimSpace(m.Title()); v != "" {
		l.titulo = v
	}
	if v := strings.TrimSpace(m.Album()); v != "" {
		l.album = v
	}
	// "Artista del álbum" manda; si no está, el artista de la canción.
	if v := strings.TrimSpace(m.AlbumArtist()); v != "" {
		l.artista = v
	} else if v := strings.TrimSpace(m.Artist()); v != "" {
		l.artista = v
	}
	l.gen = strings.TrimSpace(m.Genre())
	l.anio = m.Year()
	l.pista, _ = m.Track()
	l.disco, _ = m.Disc()
	if p := m.Picture(); p != nil && len(p.Data) > 0 {
		l.imagen, l.mime = p.Data, p.MIMEType
	}
	return l
}

// ServeHTTP entrega portadas y audio a la interfaz:
//   /medios/portada/12  → imagen del disco 12
//   /medios/audio/345   → archivo de la canción 345 (permite adelantar/retroceder)
func (b *Biblioteca) ServeHTTP(w http.ResponseWriter, r *http.Request) {
	partes := strings.Split(strings.Trim(r.URL.Path, "/"), "/")
	if len(partes) < 2 {
		http.NotFound(w, r)
		return
	}
	id, err := strconv.Atoi(partes[len(partes)-1])
	if err != nil {
		http.NotFound(w, r)
		return
	}
	b.mu.RLock()
	defer b.mu.RUnlock()
	switch partes[len(partes)-2] {
	case "portada":
		img, ok := b.portadas[id]
		if !ok {
			http.NotFound(w, r)
			return
		}
		if t := b.tipos[id]; t != "" {
			w.Header().Set("Content-Type", t)
		}
		w.Header().Set("Cache-Control", "max-age=3600")
		w.Write(img)
	case "audio":
		ruta, ok := b.rutas[id]
		if !ok {
			http.NotFound(w, r)
			return
		}
		http.ServeFile(w, r, ruta)
	default:
		http.NotFound(w, r)
	}
}
