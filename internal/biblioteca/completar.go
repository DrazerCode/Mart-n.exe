package biblioteca

// Completar discos (pedido de Martin, 0.6.4): los datos propios del disco (artista
// del disco, año, género, sello, total de discos y portada) son los mismos para
// todas sus canciones. Si unas canciones los tienen y otras no (por ejemplo, una
// canción que llegó después), se copian a las que les faltan. Solo se rellena lo
// vacío y solo cuando las que lo tienen están de acuerdo en un único valor.

import (
	"strconv"
	"time"

	"github.com/DrazerCode/Mart-n.exe/internal/metadatos"
)

// comun: el único valor no vacío de un campo entre las canciones ("" si no hay o hay varios).
func comun(canciones []CancionEditable, campo func(metadatos.Etiquetas) string) string {
	v := ""
	for _, c := range canciones {
		if !c.Editable {
			continue
		}
		x := campo(c.Etiquetas)
		if x == "" || x == "0" {
			continue
		}
		if v != "" && v != x {
			return ""
		}
		v = x
	}
	return v
}

var camposDisco = []struct {
	leer  func(metadatos.Etiquetas) string
	poner func(*metadatos.Etiquetas, string)
}{
	{func(e metadatos.Etiquetas) string { return e.ArtistaDisco }, func(e *metadatos.Etiquetas, v string) { e.ArtistaDisco = v }},
	{func(e metadatos.Etiquetas) string { return strconv.Itoa(e.Anio) }, func(e *metadatos.Etiquetas, v string) { e.Anio, _ = strconv.Atoi(v) }},
	{func(e metadatos.Etiquetas) string { return e.Genero }, func(e *metadatos.Etiquetas, v string) { e.Genero = v }},
	{func(e metadatos.Etiquetas) string { return e.Sello }, func(e *metadatos.Etiquetas, v string) { e.Sello = v }},
	{func(e metadatos.Etiquetas) string { return strconv.Itoa(e.TotalDiscos) }, func(e *metadatos.Etiquetas, v string) { e.TotalDiscos, _ = strconv.Atoi(v) }},
}

// DatosDisco: lo que comparten las canciones de un disco, para ponérselo a otra que se le suma.
type DatosDisco struct {
	Etiquetas metadatos.Etiquetas // solo los campos del disco; lo que no se sabe queda vacío
	Portada   []byte
}

func (b *Biblioteca) DatosDisco(disco int64) (DatosDisco, error) {
	var r DatosDisco
	ficha, err := b.FichaDisco(disco)
	if err != nil {
		return r, err
	}
	// De respaldo, lo que sabe la base (canciones que no se pueden leer, o que no están de acuerdo).
	if err := b.bd.QueryRow(`SELECT anio, genero FROM discos WHERE id = ?`, disco).Scan(&r.Etiquetas.Anio, &r.Etiquetas.Genero); err != nil {
		return r, err
	}
	for _, c := range camposDisco {
		if v := comun(ficha.Canciones, c.leer); v != "" {
			c.poner(&r.Etiquetas, v)
		}
	}
	// Con estos dos se agrupa: tienen que ser los del disco, tal cual.
	r.Etiquetas.Disco, r.Etiquetas.ArtistaDisco = ficha.Titulo, ficha.Artista
	for _, c := range ficha.Canciones {
		if !c.Editable || !c.Etiquetas.Portada {
			continue
		}
		if ruta, err := b.RutaCancion(c.ID); err == nil {
			if r.Portada = metadatos.LeerPortada(ruta); len(r.Portada) > 0 {
				break
			}
		}
	}
	return r, nil
}

// CompletarDisco copia los datos del disco a las canciones que no los tienen.
// Devuelve cuántas canciones se escribieron.
func (b *Biblioteca) CompletarDisco(disco int64) (int, error) {
	ficha, err := b.FichaDisco(disco)
	if err != nil {
		return 0, err
	}
	valores := make([]string, len(camposDisco))
	for k, c := range camposDisco {
		valores[k] = comun(ficha.Canciones, c.leer)
	}
	// Portada: la de una canción que la tenga, para las que no.
	var portada []byte
	conPortada, sinPortada := 0, 0
	for _, c := range ficha.Canciones {
		if !c.Editable {
			continue
		}
		if c.Etiquetas.Portada {
			conPortada++
			if portada == nil {
				if ruta, err := b.RutaCancion(c.ID); err == nil {
					portada = metadatos.LeerPortada(ruta)
				}
			}
		} else {
			sinPortada++
		}
	}
	var conDatos, soloPortada []CambioEtiquetas
	for _, c := range ficha.Canciones {
		if !c.Editable {
			continue
		}
		e := c.Etiquetas
		cambio := false
		for k, campo := range camposDisco {
			if valores[k] != "" {
				if x := campo.leer(e); x == "" || x == "0" {
					campo.poner(&e, valores[k])
					cambio = true
				}
			}
		}
		falta := !e.Portada && len(portada) > 0 && conPortada > 0 && sinPortada > 0
		switch {
		case falta:
			soloPortada = append(soloPortada, CambioEtiquetas{ID: c.ID, Etiquetas: e})
		case cambio:
			conDatos = append(conDatos, CambioEtiquetas{ID: c.ID, Etiquetas: e})
		}
	}
	n := 0
	if len(conDatos) > 0 {
		res, err := b.guardarMetadatos(disco, conDatos, nil, false)
		n += res.Guardadas
		if err != nil {
			return n, err
		}
	}
	if len(soloPortada) > 0 {
		res, err := b.guardarMetadatos(disco, soloPortada, portada, false)
		n += res.Guardadas
		if err != nil {
			return n, err
		}
	}
	return n, nil
}

// DiscosConNovedades: discos con canciones agregadas desde la última vez que se
// completaron (la primera vez, todos). Devuelve también la marca para guardar al terminar.
func (b *Biblioteca) DiscosConNovedades() ([]int64, int64, error) {
	desde, _ := strconv.ParseInt(b.ajuste("completar.desde"), 10, 64)
	ahora := time.Now().Unix()
	filas, err := b.bd.Query(`SELECT DISTINCT disco_id FROM canciones WHERE oculta = 0 AND agregada >= ? ORDER BY disco_id`, desde)
	if err != nil {
		return nil, ahora, err
	}
	defer filas.Close()
	var ids []int64
	for filas.Next() {
		var id int64
		if err := filas.Scan(&id); err != nil {
			return nil, ahora, err
		}
		ids = append(ids, id)
	}
	return ids, ahora, filas.Err()
}

// DiscosCompletados guarda hasta cuándo ya se revisó.
func (b *Biblioteca) DiscosCompletados(hasta int64) error {
	return b.ponerAjuste("completar.desde", strconv.FormatInt(hasta, 10))
}

// ValoresUsados: lo que ya se usó en la colección, para sugerirlo al escribir.
func (b *Biblioteca) ValoresUsados() (map[string][]string, error) {
	r := map[string][]string{}
	consultas := map[string]string{
		"genero":  `SELECT DISTINCT genero FROM discos WHERE genero <> '' ORDER BY genero COLLATE NOCASE`,
		"artista": `SELECT nombre FROM artistas WHERE nombre <> '' AND nombre <> 'Artista desconocido' AND EXISTS (SELECT 1 FROM discos d WHERE d.artista_id = artistas.id) ORDER BY nombre COLLATE NOCASE`,
	}
	for campo, q := range consultas {
		filas, err := b.bd.Query(q)
		if err != nil {
			return nil, err
		}
		lista := []string{}
		for filas.Next() {
			var v string
			if filas.Scan(&v) == nil {
				lista = append(lista, v)
			}
		}
		filas.Close()
		r[campo] = lista
	}
	// El artista de una canción puede ser un invitado: también cuentan.
	filas, err := b.bd.Query(`SELECT DISTINCT artista FROM canciones WHERE artista <> '' AND oculta = 0`)
	if err == nil {
		vistos := map[string]bool{}
		for _, v := range r["artista"] {
			vistos[v] = true
		}
		for filas.Next() {
			var v string
			if filas.Scan(&v) == nil && !vistos[v] {
				vistos[v] = true
				r["artista"] = append(r["artista"], v)
			}
		}
		filas.Close()
	}
	return r, nil
}
