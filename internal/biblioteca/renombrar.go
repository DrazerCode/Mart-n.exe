package biblioteca

// Ordenar y renombrar (v0.6, etapa 3): mover los archivos de un disco a
// <carpeta de música>/<patrón>, por ejemplo «Artista/Disco/01 Título.mp3».
//
// Cada archivo se queda dentro de su carpeta de la Colección (nunca sale de ella).
// La base se pone al día en el momento: la canción conserva su id, y con él sus
// escuchas, estrellas y listas. El gemelo FLAC se mueve junto al MP3.

import (
	"database/sql"
	"fmt"
	"os"
	"path/filepath"
	"slices"
	"strings"

	"github.com/DrazerCode/Mart-n.exe/internal/metadatos"
)

// PatronPorDefecto es el mismo orden que usa la carpeta de entrada.
const PatronPorDefecto = "{artista}/{disco}/{nº} {título}"

// Patrones que se ofrecen en el editor (el primero es el de fábrica).
var Patrones = []string{
	PatronPorDefecto,
	"{artista}/{año} - {disco}/{nº} - {título}",
	"{artista}/{disco}/{nº} - {título}",
	"{artista} - {disco}/{nº} {título}",
}

// Patron: el elegido en el editor (se recuerda).
func (b *Biblioteca) Patron() string {
	if p := b.ajuste("metadatos.patron"); p != "" {
		return p
	}
	return PatronPorDefecto
}

func (b *Biblioteca) PonerPatron(p string) error {
	return b.ponerAjuste("metadatos.patron", strings.TrimSpace(p))
}

// AplicarPatron arma la ruta relativa (con / o \ según el sistema) de una canción.
//
//	{artista}  artista del disco (o de la canción)    {disco}   título del disco
//	{año}      año                                     {nº}      01, o 2-01 si el disco tiene varios CD
//	{título}   título de la canción                    {artista canción}  artista de la canción
//
// Un trozo que queda vacío (sin año, por ejemplo) se limpia: «{año} - {disco}» → «Disco».
func AplicarPatron(patron string, e metadatos.Etiquetas, nombreActual, carpetaActual string) string {
	artista := firstNonEmpty(e.ArtistaDisco, e.Artista, "Artista desconocido")
	disco := firstNonEmpty(e.Disco, carpetaActual)
	titulo := firstNonEmpty(e.Titulo, strings.TrimSuffix(nombreActual, filepath.Ext(nombreActual)))
	num := ""
	if e.Pista > 0 {
		num = fmt.Sprintf("%02d", e.Pista)
		if e.NumDisco > 1 || e.TotalDiscos > 1 && e.NumDisco > 0 {
			num = fmt.Sprintf("%d-%02d", e.NumDisco, e.Pista)
		}
	}
	anio := ""
	if e.Anio > 0 {
		anio = fmt.Sprint(e.Anio)
	}
	r := strings.NewReplacer(
		"{artista canción}", firstNonEmpty(e.Artista, artista),
		"{artista}", artista, "{disco}", disco, "{año}", anio, "{nº}", num, "{título}", titulo)
	var partes []string
	for _, trozo := range strings.Split(strings.ReplaceAll(patron, `\`, "/"), "/") {
		t := strings.TrimSpace(r.Replace(trozo))
		// Separadores que quedaron colgando por un dato vacío.
		for _, sep := range []string{"-", "–", "·", "_"} {
			t = strings.TrimSpace(strings.TrimPrefix(t, sep))
			t = strings.TrimSpace(strings.TrimSuffix(t, sep))
		}
		if t == "" {
			continue
		}
		partes = append(partes, nombreSeguro(t))
	}
	if len(partes) == 0 {
		partes = []string{nombreSeguro(titulo)}
	}
	return filepath.Join(partes...) + strings.ToLower(filepath.Ext(nombreActual))
}

func firstNonEmpty(v ...string) string {
	for _, s := range v {
		if s = strings.TrimSpace(s); s != "" {
			return s
		}
	}
	return ""
}

// Renombre: de dónde a dónde iría un archivo (rutas relativas a su carpeta de música).
type Renombre struct {
	ID      int64  `json:"id"`
	Antes   string `json:"antes"`
	Despues string `json:"despues"`
	Igual   bool   `json:"igual"` // ya está donde corresponde
	Nota    string `json:"nota"`  // por qué no se puede (unidad desconectada…)
	carpeta string
	abs     string
	flac    *Renombre
}

// PlanRenombrar calcula, sin mover nada, dónde quedaría cada canción del disco.
// Con «solo» se limita a esas canciones.
func (b *Biblioteca) PlanRenombrar(disco int64, patron string, solo ...int64) ([]Renombre, error) {
	if strings.TrimSpace(patron) == "" {
		patron = PatronPorDefecto
	}
	filas, err := b.bd.Query(`SELECT c.id, c.ruta, c.flac_id FROM canciones c
		WHERE c.disco_id = ? AND c.oculta = 0 ORDER BY c.num_disco, c.pista, c.titulo`, disco)
	if err != nil {
		return nil, err
	}
	type fila struct {
		id   int64
		rel  string
		flac sql.NullInt64
	}
	var lista []fila
	for filas.Next() {
		var f fila
		if err := filas.Scan(&f.id, &f.rel, &f.flac); err != nil {
			filas.Close()
			return nil, err
		}
		if len(solo) == 0 || slices.Contains(solo, f.id) {
			lista = append(lista, f)
		}
	}
	filas.Close()

	plan := []Renombre{}
	destinos := map[string]bool{} // para que dos canciones no vayan al mismo nombre
	uno := func(id int64, rel string) Renombre {
		r := Renombre{ID: id, Antes: filepath.FromSlash(rel), Despues: filepath.FromSlash(rel), Igual: true}
		abs, err := b.RutaCancion(id)
		if err != nil {
			r.Nota = "La unidad no está conectada"
			return r
		}
		r.abs = abs
		r.carpeta = strings.TrimSuffix(abs, filepath.FromSlash(rel))
		e, err := metadatos.Leer(abs)
		if err != nil {
			r.Nota = "No se pudieron leer sus etiquetas"
			return r
		}
		nuevo := AplicarPatron(patron, e, filepath.Base(abs), filepath.Base(filepath.Dir(abs)))
		clave := strings.ToLower(filepath.Join(r.carpeta, nuevo))
		for k := 2; destinos[clave]; k++ { // repetido dentro del mismo disco
			ext := filepath.Ext(nuevo)
			nuevo = fmt.Sprintf("%s (%d)%s", strings.TrimSuffix(AplicarPatron(patron, e, filepath.Base(abs), filepath.Base(filepath.Dir(abs))), ext), k, ext)
			clave = strings.ToLower(filepath.Join(r.carpeta, nuevo))
		}
		destinos[clave] = true
		r.Despues = nuevo
		r.Igual = nuevo == r.Antes
		return r
	}
	for _, f := range lista {
		r := uno(f.id, f.rel)
		if f.flac.Valid {
			var rel string
			if b.bd.QueryRow(`SELECT ruta FROM canciones WHERE id = ?`, f.flac.Int64).Scan(&rel) == nil {
				g := uno(f.flac.Int64, rel)
				r.flac = &g
			}
		}
		plan = append(plan, r)
	}
	return plan, nil
}

// ResultadoRenombrar resume una pasada de Renombrar.
type ResultadoRenombrar struct {
	Movidas int      `json:"movidas"`
	Errores []string `json:"errores"`
}

// Renombrar mueve los archivos del disco según el patrón y pone la base al día.
func (b *Biblioteca) Renombrar(disco int64, patron string, solo ...int64) (ResultadoRenombrar, error) {
	res := ResultadoRenombrar{Errores: []string{}}
	b.escritor.Lock() // el vigilante no lee mientras se mueven archivos
	defer b.escritor.Unlock()
	plan, err := b.PlanRenombrar(disco, patron, solo...)
	if err != nil {
		return res, err
	}
	var todos []Renombre
	for _, r := range plan {
		todos = append(todos, r)
		if r.flac != nil {
			todos = append(todos, *r.flac)
		}
	}
	for _, r := range todos {
		if r.Igual || r.Nota != "" || r.abs == "" {
			continue
		}
		destino := filepath.Join(r.carpeta, r.Despues)
		info, err := os.Stat(r.abs)
		if err != nil {
			res.Errores = append(res.Errores, fmt.Sprintf("%s: no se encuentra", r.Antes))
			continue
		}
		if !strings.EqualFold(destino, r.abs) { // si solo cambian mayúsculas, es el mismo archivo
			var mismo bool
			destino, mismo = libre(destino, info.Size())
			if mismo {
				res.Errores = append(res.Errores, fmt.Sprintf("%s: ya hay un archivo igual en %s", r.Antes, filepath.Dir(r.Despues)))
				continue
			}
		}
		if err := mover(r.abs, destino); err != nil {
			res.Errores = append(res.Errores, fmt.Sprintf("%s: no se pudo mover (¿está sonando o abierto en otro programa?)", r.Antes))
			continue
		}
		rel, _ := filepath.Rel(r.carpeta, destino)
		if _, err := b.bd.Exec(`UPDATE canciones SET ruta = ? WHERE id = ?`, filepath.ToSlash(rel), r.ID); err != nil {
			return res, err
		}
		quitarVacias(filepath.Dir(r.abs), r.carpeta)
		res.Movidas++
	}
	return res, nil
}

// quitarVacias borra la carpeta (y sus padres) si quedaron vacías, sin pasar de la raíz.
func quitarVacias(dir, raiz string) {
	raiz = filepath.Clean(raiz)
	for dir = filepath.Clean(dir); dir != raiz && strings.HasPrefix(dir, raiz); dir = filepath.Dir(dir) {
		if os.Remove(dir) != nil { // solo borra si está vacía
			return
		}
	}
}
