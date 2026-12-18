package metadatos

// FLAC: comentarios Vorbis y bloque PICTURE con github.com/go-flac.
// Se usa para el «gemelo» FLAC de un MP3 (modo FLAC): al editar el MP3 se
// escriben los mismos datos en el FLAC para que sigan emparejados.

import (
	"bytes"
	"image"
	"net/http"
	"os"
	"strings"

	"github.com/go-flac/flacpicture"
	"github.com/go-flac/flacvorbis"
	flac "github.com/go-flac/go-flac"
)

// Campos Vorbis que maneja el editor (los demás se conservan tal cual).
var camposVorbis = []string{"TITLE", "ARTIST", "ALBUM", "ALBUMARTIST", "DATE", "YEAR", "GENRE",
	"TRACKNUMBER", "TRACKTOTAL", "TOTALTRACKS", "DISCNUMBER", "DISCTOTAL", "TOTALDISCS",
	"ORGANIZATION", "LABEL", "COMPOSER", "BPM", "INITIALKEY", "KEY"}

func comentarios(f *flac.File) (*flacvorbis.MetaDataBlockVorbisComment, int) {
	for i, m := range f.Meta {
		if m.Type == flac.VorbisComment {
			if c, err := flacvorbis.ParseFromMetaDataBlock(*m); err == nil {
				return c, i
			}
		}
	}
	return flacvorbis.New(), -1
}

func primero(c *flacvorbis.MetaDataBlockVorbisComment, claves ...string) string {
	for _, k := range claves {
		if v, _ := c.Get(k); len(v) > 0 && strings.TrimSpace(v[0]) != "" {
			return strings.TrimSpace(v[0])
		}
	}
	return ""
}

func leerFLAC(ruta string) (Etiquetas, error) {
	a, err := os.Open(ruta)
	if err != nil {
		return Etiquetas{}, err
	}
	defer a.Close()
	f, err := flac.ParseMetadata(a) // solo la cabecera: no carga el audio
	if err != nil {
		return Etiquetas{}, err
	}
	c, _ := comentarios(f)
	e := Etiquetas{
		Titulo:       primero(c, "TITLE"),
		Artista:      primero(c, "ARTIST"),
		Disco:        primero(c, "ALBUM"),
		ArtistaDisco: primero(c, "ALBUMARTIST", "ALBUM ARTIST"),
		Anio:         numero(primero(c, "DATE", "YEAR")),
		Genero:       primero(c, "GENRE"),
		Sello:        primero(c, "ORGANIZATION", "LABEL"),
		Compositor:   primero(c, "COMPOSER"),
		BPM:          numero(primero(c, "BPM")),
		Tono:         primero(c, "INITIALKEY", "KEY"),
	}
	e.Pista, e.TotalPistas = deTotal(primero(c, "TRACKNUMBER"))
	if t := numero(primero(c, "TRACKTOTAL", "TOTALTRACKS")); t > 0 {
		e.TotalPistas = t
	}
	e.NumDisco, e.TotalDiscos = deTotal(primero(c, "DISCNUMBER"))
	if t := numero(primero(c, "DISCTOTAL", "TOTALDISCS")); t > 0 {
		e.TotalDiscos = t
	}
	for _, m := range f.Meta {
		if m.Type == flac.Picture {
			if p, err := flacpicture.ParseFromMetaDataBlock(*m); err == nil {
				e.Portada = true
				if cfg, _, err := image.DecodeConfig(bytes.NewReader(p.ImageData)); err == nil {
					e.PortadaAncho, e.PortadaAlto = cfg.Width, cfg.Height
				}
				if p.PictureType == flacpicture.PictureTypeFrontCover {
					break
				}
			}
		}
	}
	return e, nil
}

func escribirFLAC(ruta string, e Etiquetas, portada []byte, quitar bool) error {
	f, err := flac.ParseFile(ruta)
	if err != nil {
		return err
	}
	viejo, pos := comentarios(f)
	nuevo := &flacvorbis.MetaDataBlockVorbisComment{Vendor: viejo.Vendor}
	// Conservar los comentarios que el editor no maneja (ReplayGain, letra…).
	for _, cmt := range viejo.Comments {
		clave, _, _ := strings.Cut(cmt, "=")
		manejado := false
		for _, k := range camposVorbis {
			if strings.EqualFold(clave, k) {
				manejado = true
				break
			}
		}
		if !manejado {
			nuevo.Comments = append(nuevo.Comments, cmt)
		}
	}
	agregar := func(k, v string) {
		if v != "" {
			nuevo.Add(k, v)
		}
	}
	agregar("TITLE", e.Titulo)
	agregar("ARTIST", e.Artista)
	agregar("ALBUM", e.Disco)
	agregar("ALBUMARTIST", e.ArtistaDisco)
	agregar("DATE", texto(e.Anio))
	agregar("GENRE", e.Genero)
	agregar("TRACKNUMBER", texto(e.Pista))
	agregar("TRACKTOTAL", texto(e.TotalPistas))
	agregar("DISCNUMBER", texto(e.NumDisco))
	agregar("DISCTOTAL", texto(e.TotalDiscos))
	agregar("ORGANIZATION", e.Sello)
	agregar("COMPOSER", e.Compositor)
	agregar("BPM", texto(e.BPM))
	agregar("INITIALKEY", e.Tono)
	bloque := nuevo.Marshal()
	if pos >= 0 {
		f.Meta[pos] = &bloque
	} else {
		f.Meta = append(f.Meta, &bloque)
	}

	if len(portada) > 0 || quitar {
		var meta []*flac.MetaDataBlock
		for _, m := range f.Meta {
			if m.Type != flac.Picture {
				meta = append(meta, m)
			}
		}
		f.Meta = meta
		if len(portada) > 0 {
			p, err := flacpicture.NewFromImageData(flacpicture.PictureTypeFrontCover, "Front cover", portada, http.DetectContentType(portada))
			if err != nil {
				return err
			}
			b := p.Marshal()
			f.Meta = append(f.Meta, &b)
		}
	}

	// Escribir en un archivo temporal y reemplazar: si algo falla, el original queda intacto.
	tmp := ruta + "-etiquetas"
	if err := os.WriteFile(tmp, f.Marshal(), 0o644); err != nil {
		os.Remove(tmp)
		return err
	}
	if err := os.Rename(tmp, ruta); err != nil {
		os.Remove(tmp)
		return err
	}
	return nil
}
