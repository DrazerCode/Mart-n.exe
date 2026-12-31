package juegos

import (
	"bytes"
	"encoding/binary"
	"hash/crc32"
	"io"
	"os"
	"path/filepath"
	"regexp"
	"strings"
)

// De qué consola es un archivo y cuál juego es, mirando su contenido. Solo se lee.

// compartidas: extensiones que usa más de una consola (o que no siempre son juegos: un .md
// también es un documento).
var compartidas = []string{".iso", ".rvz", ".cue", ".md"}

func trozo(f io.ReaderAt, desde int64, largo int) []byte {
	b := make([]byte, largo)
	n, _ := f.ReadAt(b, desde)
	return b[:n]
}

func consolaPorContenido(ruta string) string {
	f, err := os.Open(ruta)
	if err != nil {
		return ""
	}
	defer f.Close()
	switch strings.ToLower(filepath.Ext(ruta)) {
	case ".md":
		if bytes.HasPrefix(trozo(f, 0x100, 5), []byte("SEGA")) || bytes.HasPrefix(trozo(f, 0x101, 4), []byte("SEGA")) {
			return "md"
		}
	case ".rvz":
		switch b := trozo(f, 0x48, 4); {
		case bytes.Equal(b, []byte{0, 0, 0, 1}):
			return "gc"
		case bytes.Equal(b, []byte{0, 0, 0, 2}):
			return "wii"
		}
	case ".iso":
		if bytes.Equal(trozo(f, 0x1c, 4), []byte{0xc2, 0x33, 0x9f, 0x3d}) {
			return "gc"
		}
		if bytes.Equal(trozo(f, 0x18, 4), []byte{0x5d, 0x1c, 0x9e, 0xa3}) {
			return "wii"
		}
		return deSony(f, 16*2048+8) // el sector 16 de un CD dice de qué sistema es
	case ".cue":
		if pista := pistaDeCue(ruta); pista != "" {
			if p, err := os.Open(pista); err == nil {
				defer p.Close()
				return deSony(p, 16*2352+24+8)
			}
		}
	}
	return ""
}

func deSony(f io.ReaderAt, donde int64) string {
	switch sistema := trozo(f, donde, 11); {
	case bytes.HasPrefix(sistema, []byte("PSP GAME")):
		return "psp"
	case bytes.Equal(sistema, []byte("PLAYSTATION")) && !bytes.Contains(trozo(f, 0, comienzo), []byte("BOOT2")): // BOOT2 = PlayStation 2
		return "psx"
	}
	return ""
}

const comienzo = 2 << 20 // cuánto del disco se mira para encontrar su código

var rePista = regexp.MustCompile(`(?i)FILE\s+"([^"]+)"`)

// pistaDeCue: un .cue es un texto que dice cuál es el archivo con el disco.
func pistaDeCue(ruta string) string {
	f, err := os.Open(ruta)
	if err != nil {
		return ""
	}
	defer f.Close()
	if m := rePista.FindSubmatch(trozo(f, 0, 4096)); m != nil {
		return filepath.Join(filepath.Dir(ruta), filepath.Base(filepath.FromSlash(string(m[1]))))
	}
	return ""
}

var (
	rePS1 = regexp.MustCompile(`(?:S[CL][EUP][SMD]|PAPX|PCPX|SIPS)_\d{3}\.\d{2}`)
	rePSP = regexp.MustCompile(`[UN][CLP][A-Z]{2}-\d{5}`)
	// En las bases, el código de GameCube y Wii viene como «DL-DOL-GW7P-EUR» o como «GW7P01».
	reNintendo = regexp.MustCompile(`^(?:DL-)?(?:DOL|RVL)-(\w{4})|^(\w{4})\w{2}$`)
)

// serieDe lee el código que el fabricante puso dentro del juego ("" si no lo encuentra).
func serieDe(ruta string, consola Consola) string {
	if strings.EqualFold(filepath.Ext(ruta), ".cue") {
		ruta = pistaDeCue(ruta)
	}
	f, err := os.Open(ruta)
	if err != nil {
		return ""
	}
	defer f.Close()
	switch consola.ID {
	case "nds":
		return claveSerie(string(trozo(f, 0x0c, 4)))
	case "gc", "wii":
		donde := int64(0)
		switch strings.ToLower(filepath.Ext(ruta)) {
		case ".rvz":
			donde = 0x58
		case ".wbfs":
			donde = 0x200
		}
		return claveSerie(string(trozo(f, donde, 6)))
	case "3ds":
		ncch := int64(0)
		if string(trozo(f, 0x100, 4)) == "NCSD" {
			if b := trozo(f, 0x120, 4); len(b) == 4 {
				ncch = int64(binary.LittleEndian.Uint32(b)) * 0x200
			}
		}
		return claveSerie(strings.TrimRight(string(trozo(f, ncch+0x150, 16)), "\x00"))
	case "psx":
		return claveSerie(string(rePS1.Find(trozo(f, 0, comienzo))))
	case "psp":
		return claveSerie(string(rePSP.Find(trozo(f, 0, comienzo))))
	}
	return ""
}

// claveSerie deja igual un código escrito de varias formas: «SLES_005.27» y «SLES-00527».
func claveSerie(s string) string {
	s = strings.ToUpper(strings.TrimSpace(s))
	if m := reNintendo.FindStringSubmatch(s); m != nil {
		return m[1] + m[2]
	}
	return strings.Map(func(r rune) rune {
		if r >= 'A' && r <= 'Z' || r >= '0' && r <= '9' {
			return r
		}
		return -1
	}, s)
}

// huellasDe calcula el CRC32 de un cartucho. Son varias porque algunos archivos llevan una
// cabecera que las bases no cuentan, y los de Nintendo 64 pueden venir con los bytes cambiados.
func huellasDe(ruta string, consola Consola) ([]uint32, error) {
	f, err := os.Open(ruta)
	if err != nil {
		return nil, err
	}
	defer f.Close()
	info, err := f.Stat()
	if err != nil {
		return nil, err
	}
	cabecera := int64(0)
	switch {
	case consola.ID == "nes" && string(trozo(f, 0, 3)) == "NES":
		cabecera = 16
	case consola.ID == "snes" && info.Size()%1024 == 512:
		cabecera = 512
	}
	girar := func([]byte) {}
	if consola.ID == "n64" {
		girar = giroN64(trozo(f, 0, 2))
	}
	var lista []uint32
	for _, desde := range []int64{cabecera, 0} {
		if desde == 0 && len(lista) > 0 && cabecera == 0 {
			break
		}
		h, b := crc32.NewIEEE(), make([]byte, 1<<20)
		r := io.NewSectionReader(f, desde, info.Size()-desde)
		for {
			n, err := io.ReadFull(r, b)
			girar(b[:n])
			h.Write(b[:n])
			if err == io.EOF || err == io.ErrUnexpectedEOF {
				break
			} else if err != nil {
				return nil, err
			}
		}
		lista = append(lista, h.Sum32())
	}
	return lista, nil
}

// giroN64 deja los bytes de Nintendo 64 en el orden del cartucho, según cómo comienza el archivo.
func giroN64(comienzo []byte) func([]byte) {
	switch {
	case bytes.Equal(comienzo, []byte{0x37, 0x80}): // .v64: de a dos
		return func(b []byte) {
			for i := 0; i+1 < len(b); i += 2 {
				b[i], b[i+1] = b[i+1], b[i]
			}
		}
	case bytes.Equal(comienzo, []byte{0x40, 0x12}): // .n64: de a cuatro
		return func(b []byte) {
			for i := 0; i+3 < len(b); i += 4 {
				b[i], b[i+1], b[i+2], b[i+3] = b[i+3], b[i+2], b[i+1], b[i]
			}
		}
	}
	return func([]byte) {}
}
