package biblioteca

import (
	"path/filepath"
	"sort"
	"strings"

	"github.com/DrazerCode/Mart-n.exe/internal/metadatos"
)

// Artista desde el nombre del archivo (Martin, 29-12-2026): muchas canciones suyas se llaman
// «Artista - Título.mp3» y no traen artista en las etiquetas. Es parte del arreglo automático:
// guarda las etiquetas de antes, así que se puede deshacer.

// NotaNombre marca esos arreglos: por ella no se repite uno que Martin deshizo.
const NotaNombre = "artista del nombre del archivo"

// ArreglarNombres pone el artista y el título a las canciones que no dicen artista y cuyo
// título es el nombre del archivo, «Artista - Título». No usa internet. Devuelve cuántas
// cambió y cuántas no se dejaron escribir (se están leyendo): esas, en otro intento.
func (b *Biblioteca) ArreglarNombres() (cambiadas, ocupadas int, err error) {
	filas, err := b.bd.Query(`SELECT c.id, c.disco_id, c.titulo, c.ruta FROM canciones c
		WHERE c.artista = '' AND c.oculta = 0 AND NOT EXISTS (SELECT 1 FROM respaldo_etiquetas r
			JOIN arreglos a ON a.id = r.arreglo_id WHERE r.cancion_id = c.id AND a.nota = ?)`, NotaNombre)
	if err != nil {
		return 0, 0, err
	}
	type cancion struct {
		id, disco    int64
		titulo, base string
	}
	var lista []cancion
	for filas.Next() {
		var c cancion
		var ruta string
		if err := filas.Scan(&c.id, &c.disco, &c.titulo, &ruta); err != nil {
			filas.Close()
			return 0, 0, err
		}
		nombre := filepath.Base(filepath.FromSlash(ruta))
		c.base = strings.TrimSuffix(nombre, filepath.Ext(nombre))
		if paraBuscar(c.titulo) == paraBuscar(c.base) { // con otro título, ese dato ya lo puso alguien
			lista = append(lista, c)
		}
	}
	filas.Close()
	if err := filas.Err(); err != nil || len(lista) == 0 {
		return 0, 0, err
	}

	// Los artistas que ya están: para escribirlos igual y para notar un «Título - Artista».
	escritos, err := b.artistasEscritos()
	if err != nil {
		return 0, 0, err
	}

	type grupo struct {
		disco   int64
		artista string
	}
	cambios := map[grupo][]CambioEtiquetas{}
	antes := map[int64]metadatos.Etiquetas{}
	for _, c := range lista {
		artista, titulo, ok := metadatos.ArtistaYTitulo(c.base, escritos.tiene)
		if !ok {
			continue
		}
		ruta, err := b.RutaCancion(c.id)
		if err != nil {
			continue // su unidad no está conectada: la próxima vez
		}
		e, err := metadatos.Leer(ruta)
		if err != nil || strings.TrimSpace(e.Artista) != "" {
			continue
		}
		if k := paraBuscar(artista); escritos[k] != "" {
			artista = escritos[k]
		} else {
			escritos[k] = artista
		}
		antes[c.id] = e
		e.Artista, e.Titulo = artista, titulo
		g := grupo{c.disco, artista}
		cambios[g] = append(cambios[g], CambioEtiquetas{ID: c.id, Etiquetas: e})
	}
	grupos := make([]grupo, 0, len(cambios))
	for g := range cambios {
		grupos = append(grupos, g)
	}
	sort.Slice(grupos, func(i, j int) bool { return grupos[i].artista < grupos[j].artista })

	// Un arreglo por artista, para poder deshacer uno sin perder los demás.
	for _, g := range grupos {
		antesTitulo, antesArtista := b.NombreDisco(g.disco)
		res, err := b.GuardarMetadatos(g.disco, cambios[g], nil)
		if err != nil {
			return cambiadas, ocupadas, err
		}
		ocupadas += len(cambios[g]) - res.Guardadas
		if res.Guardadas == 0 {
			continue
		}
		respaldo := map[int64]metadatos.Etiquetas{}
		for _, c := range cambios[g] {
			var quedo string // si no se dejó escribir, sin respaldo: así se intenta de nuevo
			if b.bd.QueryRow(`SELECT artista FROM canciones WHERE id = ?`, c.ID).Scan(&quedo); quedo != "" {
				respaldo[c.ID] = antes[c.ID]
			}
		}
		titulo, artista := b.NombreDisco(res.Disco)
		if _, err := b.RegistrarArreglo(Arreglo{Disco: res.Disco, Estado: ArregloHecho, Titulo: titulo, Artista: artista,
			AntesTitulo: antesTitulo, AntesArtista: antesArtista, Coincidencia: 100, Cambios: res.Guardadas, Nota: NotaNombre}, respaldo, nil); err != nil {
			return cambiadas, ocupadas, err
		}
		cambiadas += res.Guardadas
	}
	return cambiadas, ocupadas, nil
}

// artistasEscritos: cada artista de la Colección como está escrito, por su nombre sin tildes
// ni mayúsculas.
type artistasEscritos map[string]string

func (a artistasEscritos) tiene(s string) bool { return a[paraBuscar(s)] != "" }

func (b *Biblioteca) artistasEscritos() (artistasEscritos, error) {
	filas, err := b.bd.Query(`SELECT nombre FROM artistas`)
	if err != nil {
		return nil, err
	}
	defer filas.Close()
	m := artistasEscritos{}
	for filas.Next() {
		var n string
		if err := filas.Scan(&n); err != nil {
			return nil, err
		}
		m[paraBuscar(n)] = n
	}
	return m, filas.Err()
}

// DelNombre: lo que dice el nombre del archivo de una canción, si no calza con su artista.
type DelNombre struct {
	Artista string `json:"artista"`
	Titulo  string `json:"titulo"`
}

// delNombre compara el artista de una canción con el del nombre de su archivo. Solo si el título
// es el nombre entero del archivo: es lo que pasa con lo bajado de YouTube, donde el artista es
// el canal («Coldplay - Sparks», de «Somber Sounds»). nil = calza, o no está claro.
func delNombre(archivo, titulo, artista string, escritos artistasEscritos) *DelNombre {
	base := strings.TrimSuffix(archivo, filepath.Ext(archivo))
	if strings.TrimSpace(artista) == "" || paraBuscar(titulo) != paraBuscar(base) {
		return nil
	}
	a, t, ok := metadatos.ArtistaYTitulo(base, escritos.tiene)
	if !ok || paraBuscar(a) == paraBuscar(artista) {
		return nil
	}
	if e := escritos[paraBuscar(a)]; e != "" {
		a = e
	}
	return &DelNombre{Artista: a, Titulo: t}
}

// NotaOtroArtista empieza la nota de los discos que MarcarOtroArtista deja para revisar.
const NotaOtroArtista = "Según el archivo: "

// MarcarOtroArtista deja en «Para revisar» los discos con canciones cuyo archivo dice otro artista
// (Martin, 29-12-2026). No cambia nada: decide él. Cada disco se deja una sola vez, y no los que
// ya guardó a mano o quitó de la lista. Devuelve cuántos dejó.
func (b *Biblioteca) MarcarOtroArtista() (int, error) {
	escritos, err := b.artistasEscritos()
	if err != nil {
		return 0, err
	}
	filas, err := b.bd.Query(`SELECT c.disco_id, c.ruta, c.titulo, c.artista FROM canciones c
		WHERE c.artista <> '' AND c.oculta = 0 AND NOT EXISTS (SELECT 1 FROM arreglos r WHERE r.disco_id = c.disco_id
			AND (r.estado IN ('revisado', 'ignorado') OR r.nota LIKE ? || '%')) ORDER BY c.disco_id, c.id`, NotaOtroArtista)
	if err != nil {
		return 0, err
	}
	notas := map[int64]string{}
	var discos []int64
	for filas.Next() {
		var disco int64
		var ruta, titulo, artista string
		if err := filas.Scan(&disco, &ruta, &titulo, &artista); err != nil {
			filas.Close()
			return 0, err
		}
		if d := delNombre(filepath.Base(filepath.FromSlash(ruta)), titulo, artista, escritos); d != nil && notas[disco] == "" {
			notas[disco] = d.Artista
			discos = append(discos, disco)
		}
	}
	filas.Close()
	if err := filas.Err(); err != nil {
		return 0, err
	}
	for i, disco := range discos {
		// Si MusicBrainz ya lo había dejado para revisar, es la misma fila, con mejor dato.
		r, err := b.bd.Exec(`UPDATE arreglos SET estado = 'dudoso', nota = ?, coincidencia = 0
			WHERE disco_id = ? AND estado IN ('dudoso', 'sin_resultado')`, NotaOtroArtista+notas[disco], disco)
		if err != nil {
			return i, err
		}
		if n, _ := r.RowsAffected(); n > 0 {
			continue
		}
		titulo, artista := b.NombreDisco(disco)
		if _, err := b.RegistrarArreglo(Arreglo{Disco: disco, Estado: ArregloDudoso, Titulo: titulo, Artista: artista,
			AntesTitulo: titulo, AntesArtista: artista, Nota: NotaOtroArtista + notas[disco]}, nil, nil); err != nil {
			return i, err
		}
	}
	return len(discos), nil
}
