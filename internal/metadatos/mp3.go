package metadatos

// MP3: etiquetas ID3v2 con github.com/bogem/id3v2 (igual que en «Metadatos MP3»).

import (
	"bytes"
	"image"
	"net/http"
	"strconv"
	"strings"
	"unicode/utf16"

	"github.com/bogem/id3v2/v2"
)

func txt(t *id3v2.Tag, id string) string {
	return strings.TrimSpace(strings.TrimRight(t.GetTextFrame(id).Text, "\x00"))
}

func leerMP3(ruta string) (Etiquetas, error) {
	t, err := id3v2.Open(ruta, id3v2.Options{Parse: true})
	if err != nil {
		return Etiquetas{}, err
	}
	defer t.Close()
	e := Etiquetas{
		Titulo:       txt(t, "TIT2"),
		Artista:      txt(t, "TPE1"),
		Disco:        txt(t, "TALB"),
		ArtistaDisco: txt(t, "TPE2"),
		Genero:       LimpiarGenero(txt(t, "TCON")),
		Sello:        txt(t, "TPUB"),
		Compositor:   txt(t, "TCOM"),
		BPM:          numero(txt(t, "TBPM")),
		Tono:         txt(t, "TKEY"),
	}
	e.Anio = numero(txt(t, "TYER"))
	if e.Anio == 0 {
		e.Anio = numero(txt(t, "TDRC")) // ID3v2.4
	}
	e.Pista, e.TotalPistas = deTotal(txt(t, "TRCK"))
	e.NumDisco, e.TotalDiscos = deTotal(txt(t, "TPOS"))
	if img := portadaMP3(t); img != nil {
		e.Portada = true
		if c, _, err := image.DecodeConfig(bytes.NewReader(img)); err == nil {
			e.PortadaAncho, e.PortadaAlto = c.Width, c.Height
		}
	}
	return e, nil
}

// portadaMP3 devuelve la portada frontal (o la primera imagen que haya).
func portadaMP3(t *id3v2.Tag) []byte {
	var elegida []byte
	for _, f := range t.GetFrames("APIC") {
		if pf, ok := f.(id3v2.PictureFrame); ok {
			if elegida == nil || pf.PictureType == id3v2.PTFrontCover {
				elegida = pf.Picture
			}
		}
	}
	return elegida
}

// poner reemplaza un marco de texto. El cuerpo se arma a mano: en ISO-8859-1 si
// el texto cabe (ñ y tildes caben), si no en UTF-16 con BOM. (El UTF-16 que arma
// la librería deja un byte de más que otros lectores, como dhowden/tag, rechazan.)
func poner(t *id3v2.Tag, id, valor string) {
	t.DeleteFrames(id)
	if valor != "" {
		t.AddFrame(id, id3v2.UnknownFrame{Body: cuerpoTexto(valor)})
	}
}

func cuerpoTexto(s string) []byte {
	latin := []byte{0} // 0 = ISO-8859-1
	for _, r := range s {
		if r > 0xFF {
			latin = nil
			break
		}
		latin = append(latin, byte(r))
	}
	if latin != nil {
		return latin
	}
	return append([]byte{1}, utf16LE(s)...) // 1 = UTF-16
}

func escribirMP3(ruta string, e Etiquetas, portada []byte, quitar bool) error {
	t, err := id3v2.Open(ruta, id3v2.Options{Parse: true})
	if err != nil {
		return err
	}
	defer t.Close()

	// Pasar a ID3v2.3: se quitan los marcos de fecha (2.4 usa otros) y se reescribe el año.
	for _, id := range []string{"TDRC", "TYER", "TDAT", "TIME"} {
		t.DeleteFrames(id)
	}
	t.SetVersion(3)

	poner(t, "TIT2", e.Titulo)
	poner(t, "TPE1", e.Artista)
	poner(t, "TALB", e.Disco)
	poner(t, "TPE2", e.ArtistaDisco)
	poner(t, "TYER", texto(e.Anio))
	poner(t, "TCON", e.Genero)
	poner(t, "TRCK", conTotal(e.Pista, e.TotalPistas))
	poner(t, "TPOS", conTotal(e.NumDisco, e.TotalDiscos))
	poner(t, "TPUB", e.Sello)
	poner(t, "TCOM", e.Compositor)
	poner(t, "TBPM", texto(e.BPM))
	poner(t, "TKEY", e.Tono)

	if quitar {
		t.DeleteFrames("APIC")
	}
	if len(portada) > 0 {
		t.DeleteFrames("APIC")
		t.AddAttachedPicture(id3v2.PictureFrame{
			Encoding:    id3v2.EncodingISO,
			MimeType:    http.DetectContentType(portada),
			PictureType: id3v2.PTFrontCover,
			Description: "Front cover",
			Picture:     portada,
		})
	}
	return guardarMP3(t)
}

// guardarMP3 escribe el archivo. Save vuelve a armar TODOS los marcos, también los que no se
// tocaron, y a los que estaban en UTF-16 les deja un byte de más: otros lectores (dhowden/tag,
// el de la Colección) rechazan entonces el archivo entero. Por eso esos se arman aquí a mano.
func guardarMP3(t *id3v2.Tag) error {
	for id, marcos := range t.AllFrames() {
		nuevos := make([]id3v2.Framer, len(marcos))
		cambio := false
		for i, f := range marcos {
			nuevos[i] = f
			if cuerpo := enderezar(f); cuerpo != nil {
				nuevos[i], cambio = id3v2.UnknownFrame{Body: cuerpo}, true
			}
		}
		if !cambio {
			continue
		}
		t.DeleteFrames(id)
		for _, f := range nuevos {
			t.AddFrame(id, f)
		}
	}
	return t.Save()
}

// enderezar arma el cuerpo de un marco en UTF-16 (nil = el marco se puede guardar como está).
func enderezar(f id3v2.Framer) []byte {
	utf := func(e id3v2.Encoding) bool {
		return e.Equals(id3v2.EncodingUTF16) || e.Equals(id3v2.EncodingUTF16BE)
	}
	// Con descripción: codificación, lo que va antes, descripción, su fin (0 0) y el texto.
	// Los dos textos van siempre en UTF-16, aunque quepan en ISO: comparten la codificación.
	conDescripcion := func(antes, descripcion string, resto []byte) []byte {
		cuerpo := append([]byte{1}, antes...)
		cuerpo = append(cuerpo, utf16LE(descripcion)...)
		return append(append(cuerpo, 0, 0), resto...)
	}
	limpio := func(s string) string { return strings.TrimRight(s, "\x00") }
	switch x := f.(type) {
	case id3v2.TextFrame:
		if utf(x.Encoding) {
			return cuerpoTexto(limpio(x.Text))
		}
	case id3v2.CommentFrame:
		if utf(x.Encoding) && len(x.Language) == 3 {
			return conDescripcion(x.Language, limpio(x.Description), utf16LE(limpio(x.Text)))
		}
	case id3v2.UnsynchronisedLyricsFrame:
		if utf(x.Encoding) && len(x.Language) == 3 {
			return conDescripcion(x.Language, limpio(x.ContentDescriptor), utf16LE(limpio(x.Lyrics)))
		}
	case id3v2.UserDefinedTextFrame:
		if utf(x.Encoding) {
			return conDescripcion("", limpio(x.Description), utf16LE(limpio(x.Value)))
		}
	case id3v2.PictureFrame:
		if utf(x.Encoding) {
			return conDescripcion(x.MimeType+"\x00"+string([]byte{x.PictureType}), limpio(x.Description), x.Picture)
		}
	}
	return nil
}

// utf16LE: el texto en UTF-16 con su BOM.
func utf16LE(s string) []byte {
	b := []byte{0xFF, 0xFE}
	for _, u := range utf16.Encode([]rune(s)) {
		b = append(b, byte(u), byte(u>>8))
	}
	return b
}

// LimpiarGenero convierte los géneros numéricos de ID3v1 («(17)», «17») a su nombre.
func LimpiarGenero(g string) string {
	g = strings.TrimSpace(strings.TrimRight(g, "\x00"))
	if strings.HasPrefix(g, "(") {
		if fin := strings.Index(g, ")"); fin > 0 {
			if resto := strings.TrimSpace(g[fin+1:]); resto != "" {
				return resto
			}
			g = g[1:fin]
		}
	}
	if n, err := strconv.Atoi(g); err == nil && n >= 0 && n < len(generosID3v1) {
		return generosID3v1[n]
	}
	return g
}

var generosID3v1 = []string{
	"Blues", "Classic Rock", "Country", "Dance", "Disco", "Funk", "Grunge", "Hip-Hop", "Jazz", "Metal",
	"New Age", "Oldies", "Other", "Pop", "R&B", "Rap", "Reggae", "Rock", "Techno", "Industrial",
	"Alternative", "Ska", "Death Metal", "Pranks", "Soundtrack", "Euro-Techno", "Ambient", "Trip-Hop", "Vocal", "Jazz+Funk",
	"Fusion", "Trance", "Classical", "Instrumental", "Acid", "House", "Game", "Sound Clip", "Gospel", "Noise",
	"AlternRock", "Bass", "Soul", "Punk", "Space", "Meditative", "Instrumental Pop", "Instrumental Rock", "Ethnic", "Gothic",
	"Darkwave", "Techno-Industrial", "Electronic", "Pop-Folk", "Eurodance", "Dream", "Southern Rock", "Comedy", "Cult", "Gangsta",
	"Top 40", "Christian Rap", "Pop/Funk", "Jungle", "Native American", "Cabaret", "New Wave", "Psychadelic", "Rave", "Showtunes",
	"Trailer", "Lo-Fi", "Tribal", "Acid Punk", "Acid Jazz", "Polka", "Retro", "Musical", "Rock & Roll", "Hard Rock",
	"Folk", "Folk-Rock", "National Folk", "Swing", "Fast Fusion", "Bebob", "Latin", "Revival", "Celtic", "Bluegrass",
	"Avantgarde", "Gothic Rock", "Progressive Rock", "Psychedelic Rock", "Symphonic Rock", "Slow Rock", "Big Band", "Chorus", "Easy Listening", "Acoustic",
	"Humour", "Speech", "Chanson", "Opera", "Chamber Music", "Sonata", "Symphony", "Booty Bass", "Primus", "Porn Groove",
	"Satire", "Slow Jam", "Club", "Tango", "Samba", "Folklore", "Ballad", "Power Ballad", "Rhythmic Soul", "Freestyle",
	"Duet", "Punk Rock", "Drum Solo", "A capella", "Euro-House", "Dance Hall",
}
