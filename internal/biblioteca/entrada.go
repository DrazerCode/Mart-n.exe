package biblioteca

// Carpeta de entrada (v0.2 Etapa 3): una «bandeja» donde Martin deja música nueva.
// Cada archivo de audio que cae ahí se MUEVE a una carpeta de la Colección, ordenado
// por sus etiquetas:
//
//	<carpeta de música>/<Artista del disco>/<Disco>/<01 Título>.mp3
//
// Así la carpeta de música queda ordenada y la de entrada vacía. Lo que no es audio
// (imágenes, .txt) se queda en la entrada.

import (
	"context"
	"errors"
	"fmt"
	"io"
	"io/fs"
	"log"
	"os"
	"path/filepath"
	"sort"
	"strconv"
	"strings"
	"time"
	"unicode"

	"github.com/fsnotify/fsnotify"
)

// Entrada: la carpeta de entrada y a qué carpeta de la Colección se mueve lo que llega.
type Entrada struct {
	Ruta    string `json:"ruta"`    // "" = sin carpeta de entrada
	Destino int64  `json:"destino"` // id de la carpeta de la Colección
}

// Importacion resume una pasada por la carpeta de entrada.
type Importacion struct {
	Movidas   int      `json:"movidas"`
	Repetidas int      `json:"repetidas"` // ya estaban en el destino (mismo nombre y tamaño): quedan en la entrada
	Fallidas  int      `json:"fallidas"`  // no se pudieron mover (p. ej. se siguen copiando): se reintenta
	Errores   []string `json:"errores,omitempty"`
}

var ErrEntradaDentro = errors.New("la carpeta de entrada no puede estar dentro de una carpeta de la Colección (ni al revés)")

func (b *Biblioteca) ajuste(clave string) string {
	var v string
	b.bd.QueryRow(`SELECT valor FROM ajustes WHERE clave = ?`, clave).Scan(&v)
	return v
}

func (b *Biblioteca) ponerAjuste(clave, valor string) error {
	_, err := b.bd.Exec(`INSERT INTO ajustes (clave, valor) VALUES (?, ?)
		ON CONFLICT (clave) DO UPDATE SET valor = excluded.valor`, clave, valor)
	return err
}

// LeerEntrada devuelve la configuración. Si el destino guardado ya no existe, usa la primera carpeta.
func (b *Biblioteca) LeerEntrada() (Entrada, error) {
	e := Entrada{Ruta: b.ajuste("entrada.ruta")}
	e.Destino, _ = strconv.ParseInt(b.ajuste("entrada.destino"), 10, 64)
	carpetas, err := b.Carpetas()
	if err != nil {
		return e, err
	}
	for _, c := range carpetas {
		if c.ID == e.Destino {
			return e, nil
		}
	}
	e.Destino = 0
	if len(carpetas) > 0 {
		e.Destino = carpetas[0].ID
	}
	return e, nil
}

// PonerEntrada guarda la carpeta de entrada (ruta "" la quita) y el destino.
func (b *Biblioteca) PonerEntrada(e Entrada) error {
	if e.Ruta != "" {
		ruta, err := filepath.Abs(e.Ruta)
		if err != nil {
			return err
		}
		e.Ruta = ruta
		carpetas, err := b.Carpetas()
		if err != nil {
			return err
		}
		for _, c := range carpetas {
			if c.Conectada && (dentroDe(e.Ruta, c.Ruta) || dentroDe(c.Ruta, e.Ruta)) {
				return ErrEntradaDentro
			}
		}
	}
	if err := b.ponerAjuste("entrada.ruta", e.Ruta); err != nil {
		return err
	}
	return b.ponerAjuste("entrada.destino", strconv.FormatInt(e.Destino, 10))
}

// dentroDe: ¿hijo es la misma carpeta que padre o está dentro de ella?
func dentroDe(hijo, padre string) bool {
	rel, err := filepath.Rel(padre, hijo)
	return err == nil && rel != ".." && !strings.HasPrefix(rel, ".."+string(filepath.Separator))
}

// Importar mueve a la Colección todo el audio que haya en la carpeta de entrada.
// No lee la Colección: eso lo hace quien llama (Leer) si hubo movidas.
func (b *Biblioteca) Importar() (Importacion, error) {
	var res Importacion
	e, err := b.LeerEntrada()
	if err != nil || e.Ruta == "" {
		return res, err
	}
	if _, err := os.Stat(e.Ruta); err != nil {
		return res, nil // la carpeta de entrada no está (USB fuera): nada que hacer
	}
	destino, err := b.carpetaDestino(e.Destino)
	if err != nil {
		return res, err
	}

	var archivos []string
	filepath.WalkDir(e.Ruta, func(ruta string, d fs.DirEntry, err error) error {
		if err == nil && !d.IsDir() && esAudio(ruta) {
			archivos = append(archivos, ruta)
		}
		return nil
	})
	sort.Strings(archivos)
	ahora := time.Now()
	for _, origen := range archivos {
		info, err := os.Stat(origen)
		if err != nil {
			continue
		}
		// Recién escrito: puede que se siga copiando. Se intenta en la próxima pasada.
		if ahora.Sub(info.ModTime()) < 2*time.Second {
			res.Fallidas++
			continue
		}
		f := leerFicha(origen)
		if filepath.Dir(origen) == e.Ruta && f.album == filepath.Base(e.Ruta) {
			f.album = "Sin disco" // sin etiqueta de disco y suelta en la entrada: no usar el nombre de la entrada
		}
		rel := rutaOrdenada(f, filepath.Ext(origen))
		final, repetida := libre(filepath.Join(destino, rel), info.Size())
		if repetida {
			res.Repetidas++
			continue
		}
		if err := mover(origen, final); err != nil {
			res.Fallidas++
			res.Errores = append(res.Errores, fmt.Sprintf("%s: %v", filepath.Base(origen), err))
			log.Printf("carpeta de entrada: no se pudo mover %s: %v", origen, err) // queda en errores.log
			continue
		}
		res.Movidas++
	}
	if res.Movidas > 0 {
		borrarCarpetasVacias(e.Ruta)
	}
	return res, nil
}

func (b *Biblioteca) carpetaDestino(id int64) (string, error) {
	carpetas, err := b.Carpetas()
	if err != nil {
		return "", err
	}
	if len(carpetas) == 0 {
		return "", errors.New("primero agrega una carpeta de música en Ajustes")
	}
	for _, c := range carpetas {
		if c.ID == id && c.Conectada {
			return c.Ruta, nil
		}
	}
	return "", errors.New("la carpeta de música de destino no está conectada")
}

// PuedeAgregar: si hay dónde guardar una canción nueva (la misma carpeta de «Se mueve a»).
func (b *Biblioteca) PuedeAgregar() error {
	e, err := b.LeerEntrada()
	if err == nil {
		_, err = b.carpetaDestino(e.Destino)
	}
	return err
}

// AgregarArchivo mueve una canción a la Colección, ordenada por sus etiquetas, la lee y devuelve su
// id. Es lo que usa «Agregar audio» (0.10.6). Quien llama avisa del cambio.
func (b *Biblioteca) AgregarArchivo(origen string) (int64, error) {
	b.escritorEntrada.Lock()
	defer b.escritorEntrada.Unlock()
	e, err := b.LeerEntrada()
	if err != nil {
		return 0, err
	}
	destino, err := b.carpetaDestino(e.Destino)
	if err != nil {
		return 0, err
	}
	info, err := os.Stat(origen)
	if err != nil {
		return 0, err
	}
	final, repetida := libre(filepath.Join(destino, rutaOrdenada(leerFicha(origen), filepath.Ext(origen))), info.Size())
	if !repetida {
		if err := mover(origen, final); err != nil {
			return 0, err
		}
	}
	if _, err := b.LeerCarpeta(e.Destino, nil); err != nil {
		return 0, err
	}
	rel, err := filepath.Rel(destino, final)
	if err != nil {
		return 0, err
	}
	var id int64
	err = b.bd.QueryRow(`SELECT id FROM canciones WHERE carpeta_id = ? AND ruta = ?`, e.Destino, filepath.ToSlash(rel)).Scan(&id)
	return id, err
}

// rutaOrdenada: «Artista/Disco/01 Título.mp3» (con «1-01» si el disco tiene varios CD).
func rutaOrdenada(f ficha, ext string) string {
	nombre := f.titulo
	switch {
	case f.pista > 0 && f.numDisco > 1:
		nombre = fmt.Sprintf("%d-%02d %s", f.numDisco, f.pista, f.titulo)
	case f.pista > 0:
		nombre = fmt.Sprintf("%02d %s", f.pista, f.titulo)
	}
	return filepath.Join(nombreSeguro(f.artistaDisco), nombreSeguro(f.album), nombreSeguro(nombre)+strings.ToLower(ext))
}

// nombreSeguro deja un nombre válido en Windows (y Linux): sin \ / : * ? " < > |,
// sin puntos ni espacios al final, sin nombres reservados (CON, NUL, COM1…) y no muy largo.
func nombreSeguro(s string) string {
	s = strings.Map(func(r rune) rune {
		if strings.ContainsRune(`\/:*?"<>|`, r) || unicode.IsControl(r) {
			return '_'
		}
		return r
	}, strings.Join(strings.Fields(s), " "))
	if r := []rune(s); len(r) > 100 {
		s = string(r[:100])
	}
	s = strings.TrimRight(s, ". ")
	if s == "" {
		return "Desconocido"
	}
	base := strings.ToUpper(s)
	if i := strings.IndexByte(base, '.'); i >= 0 {
		base = base[:i]
	}
	switch base {
	case "CON", "PRN", "AUX", "NUL", "COM1", "COM2", "COM3", "COM4", "COM5", "COM6", "COM7", "COM8", "COM9",
		"LPT1", "LPT2", "LPT3", "LPT4", "LPT5", "LPT6", "LPT7", "LPT8", "LPT9":
		s += "_"
	}
	return s
}

// libre: si ya existe un archivo con ese nombre y el mismo tamaño, es el mismo (repetida);
// si es otro, busca «Título (2).mp3», «(3)»…
func libre(ruta string, tamano int64) (string, bool) {
	ext := filepath.Ext(ruta)
	base := strings.TrimSuffix(ruta, ext)
	for i := 1; ; i++ {
		candidato := ruta
		if i > 1 {
			candidato = fmt.Sprintf("%s (%d)%s", base, i, ext)
		}
		info, err := os.Stat(candidato)
		if err != nil {
			return candidato, false
		}
		if info.Size() == tamano {
			return candidato, true
		}
	}
}

// mover: renombra; si el destino está en otra unidad, copia y luego borra el original.
func mover(origen, destino string) error {
	if err := os.MkdirAll(filepath.Dir(destino), 0o755); err != nil {
		return err
	}
	if err := os.Rename(origen, destino); err == nil {
		return nil
	}
	in, err := os.Open(origen)
	if err != nil {
		return err
	}
	defer in.Close()
	out, err := os.OpenFile(destino, os.O_WRONLY|os.O_CREATE|os.O_EXCL, 0o644)
	if err != nil {
		return err
	}
	if _, err := io.Copy(out, in); err != nil {
		out.Close()
		os.Remove(destino)
		return err
	}
	if err := out.Close(); err != nil {
		os.Remove(destino)
		return err
	}
	in.Close()
	if err := os.Remove(origen); err != nil {
		os.Remove(destino) // no dejarlo duplicado
		return err
	}
	return nil
}

// borrarCarpetasVacias quita las subcarpetas que quedaron vacías (no la carpeta de entrada).
func borrarCarpetasVacias(raiz string) {
	var carpetas []string
	filepath.WalkDir(raiz, func(ruta string, d fs.DirEntry, err error) error {
		if err == nil && d.IsDir() && ruta != raiz {
			carpetas = append(carpetas, ruta)
		}
		return nil
	})
	for i := len(carpetas) - 1; i >= 0; i-- { // de la más honda a la menos
		os.Remove(carpetas[i]) // falla si no está vacía: está bien
	}
}

// VigilarEntrada importa cuando algo cae en la carpeta de entrada (3 s después del
// último cambio) y además revisa cada 30 s, por si cambió la configuración o algo
// quedó a medias. alImportar se llama solo si se movió algo.
func (b *Biblioteca) VigilarEntrada(ctx context.Context, alImportar func(Importacion)) {
	w, err := fsnotify.NewWatcher()
	if err != nil {
		return
	}
	defer w.Close()
	vigilada := ""
	vigiladas := map[string]bool{}
	ponerVigilancia := func() {
		e, _ := b.LeerEntrada()
		if e.Ruta != vigilada {
			for r := range vigiladas {
				w.Remove(r)
			}
			vigiladas = map[string]bool{}
			vigilada = e.Ruta
		}
		if vigilada == "" {
			return
		}
		filepath.WalkDir(vigilada, func(ruta string, d fs.DirEntry, err error) error {
			if err == nil && d.IsDir() && !vigiladas[ruta] && w.Add(ruta) == nil {
				vigiladas[ruta] = true
			}
			return nil
		})
	}
	importar := func() {
		b.escritorEntrada.Lock()
		res, err := b.Importar()
		b.escritorEntrada.Unlock()
		if err == nil && res.Movidas > 0 {
			alImportar(res)
		}
	}
	ponerVigilancia()
	importar() // lo que llegó mientras la app estaba cerrada

	espera := time.NewTimer(time.Hour)
	espera.Stop()
	reloj := time.NewTicker(30 * time.Second)
	defer reloj.Stop()
	for {
		select {
		case <-ctx.Done():
			return
		case ev := <-w.Events:
			if ev.Has(fsnotify.Create) {
				if info, err := os.Stat(ev.Name); err == nil && info.IsDir() && !vigiladas[ev.Name] && w.Add(ev.Name) == nil {
					vigiladas[ev.Name] = true
				}
			}
			espera.Reset(3 * time.Second)
		case <-w.Errors:
		case <-espera.C:
			importar()
		case <-reloj.C:
			ponerVigilancia()
			importar()
		}
	}
}

// ImportarAhora: para el botón de Ajustes y las pruebas (no espera al vigilante).
func (b *Biblioteca) ImportarAhora() (Importacion, error) {
	b.escritorEntrada.Lock()
	defer b.escritorEntrada.Unlock()
	return b.Importar()
}
