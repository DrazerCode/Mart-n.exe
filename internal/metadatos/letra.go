package metadatos

// Letras (v0.7): la letra va DENTRO del archivo, como la portada.
//   - MP3: marco USLT (letra sin sincronizar). Si es sincronizada se guarda en formato
//     LRC («[01:23.45] texto»), que es lo que leen la mayoría de los reproductores.
//   - FLAC: comentario LYRICS.
// El marco USLT se arma a mano por la misma razón que los de texto (ver cuerpoTexto).

import (
	"fmt"
	"os"
	"path/filepath"
	"regexp"
	"strings"
	"unicode/utf16"

	"github.com/bogem/id3v2/v2"
	"github.com/go-flac/flacvorbis"
	flac "github.com/go-flac/go-flac"
)

// LeerLetra devuelve la letra incrustada ("" si no tiene).
func LeerLetra(ruta string) string {
	switch strings.ToLower(filepath.Ext(ruta)) {
	case ".mp3":
		t, err := id3v2.Open(ruta, id3v2.Options{Parse: true, ParseFrames: []string{"USLT"}})
		if err != nil {
			return ""
		}
		defer t.Close()
		for _, f := range t.GetFrames("USLT") {
			if l, ok := f.(id3v2.UnsynchronisedLyricsFrame); ok && strings.TrimSpace(l.Lyrics) != "" {
				return limpiarLetra(l.Lyrics)
			}
		}
	case ".flac":
		f, err := flac.ParseFile(ruta)
		if err != nil {
			return ""
		}
		c, _ := comentarios(f)
		return limpiarLetra(primero(c, "LYRICS", "UNSYNCEDLYRICS"))
	}
	return ""
}

func limpiarLetra(s string) string {
	s = strings.ReplaceAll(strings.TrimRight(s, "\x00"), "\r\n", "\n")
	return strings.TrimSpace(strings.ReplaceAll(s, "\r", "\n"))
}

// EscribirLetra guarda la letra en el archivo ("" la borra). Lo demás no se toca.
func EscribirLetra(ruta, letra string) error {
	if _, err := os.Stat(ruta); err != nil {
		return fmt.Errorf("no se encuentra el archivo %s", filepath.Base(ruta))
	}
	letra = limpiarLetra(letra)
	switch strings.ToLower(filepath.Ext(ruta)) {
	case ".mp3":
		t, err := id3v2.Open(ruta, id3v2.Options{Parse: true})
		if err != nil {
			return err
		}
		defer t.Close()
		t.DeleteFrames("USLT")
		if letra != "" {
			t.AddFrame("USLT", id3v2.UnknownFrame{Body: cuerpoLetra(letra)})
		}
		return guardarMP3(t)
	case ".flac":
		f, err := flac.ParseFile(ruta)
		if err != nil {
			return err
		}
		viejo, pos := comentarios(f)
		nuevo := &flacvorbis.MetaDataBlockVorbisComment{Vendor: viejo.Vendor}
		for _, cmt := range viejo.Comments {
			clave, _, _ := strings.Cut(cmt, "=")
			if !strings.EqualFold(clave, "LYRICS") && !strings.EqualFold(clave, "UNSYNCEDLYRICS") {
				nuevo.Comments = append(nuevo.Comments, cmt)
			}
		}
		if letra != "" {
			nuevo.Add("LYRICS", letra)
		}
		bloque := nuevo.Marshal()
		if pos >= 0 {
			f.Meta[pos] = &bloque
		} else {
			f.Meta = append(f.Meta, &bloque)
		}
		tmp := ruta + "-letra"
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
	return ErrFormato
}

// cuerpoLetra arma un USLT: codificación, idioma («spa»), descripción vacía y el texto.
func cuerpoLetra(s string) []byte {
	latin := []byte{0, 's', 'p', 'a', 0}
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
	// UTF-16 con BOM: la descripción vacía es BOM + 0x00 0x00, y el texto lleva su propio BOM.
	cuerpo := []byte{1, 's', 'p', 'a', 0xFF, 0xFE, 0, 0, 0xFF, 0xFE}
	for _, u := range utf16.Encode([]rune(s)) {
		cuerpo = append(cuerpo, byte(u), byte(u>>8))
	}
	return cuerpo
}

var marcaTiempo = regexp.MustCompile(`(?m)^\s*\[\d{1,3}:\d{2}([.:]\d{1,3})?\]`)

// EsSincronizada: la letra trae tiempos (formato LRC).
func EsSincronizada(letra string) bool { return marcaTiempo.MatchString(letra) }
