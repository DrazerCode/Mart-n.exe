package biblioteca

// Duración de una canción sin decodificar el audio (rápido):
//   - MP3: se lee la cabecera "Xing"/"Info"/"VBRI" (número total de cuadros);
//     si no hay, se calcula con el tamaño y la tasa de bits (MP3 de tasa fija).
//   - FLAC: el bloque STREAMINFO trae el total de muestras.
//   - Otros formatos: 0 (se completa al reproducir).

import (
	"encoding/binary"
	"io"
	"os"
)

func duracion(f *os.File, ext string) int64 {
	switch ext {
	case ".mp3":
		return duracionMP3(f)
	case ".flac":
		return duracionFLAC(f)
	}
	return 0
}

// Tasas de bits (kbps) por índice: [versión MPEG1 / MPEG2-2.5][capa 1..3][índice]
var tasas = [2][3][16]int{
	{ // MPEG1
		{0, 32, 64, 96, 128, 160, 192, 224, 256, 288, 320, 352, 384, 416, 448, 0},
		{0, 32, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320, 384, 0},
		{0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320, 0},
	},
	{ // MPEG2 y 2.5
		{0, 32, 48, 56, 64, 80, 96, 112, 128, 144, 160, 176, 192, 224, 256, 0},
		{0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160, 0},
		{0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160, 0},
	},
}

var frecuencias = map[int][3]int{ // versión → frecuencias de muestreo
	3: {44100, 48000, 32000}, // MPEG1
	2: {22050, 24000, 16000}, // MPEG2
	0: {11025, 12000, 8000},  // MPEG2.5
}

func duracionMP3(f *os.File) int64 {
	info, err := f.Stat()
	if err != nil {
		return 0
	}
	buf, i, inicio := buscarCuadroMP3(f)
	if i >= 0 {
		h := buf[i : i+4]
		version := int(h[1]>>3) & 3
		capa := 4 - int(h[1]>>1)&3
		iTasa := int(h[2] >> 4)
		iFrec := int(h[2]>>2) & 3
		fila := 0
		if version != 3 {
			fila = 1
		}
		frec := frecuencias[version][iFrec]
		muestras := map[int]int{1: 384, 2: 1152, 3: 1152}[capa]
		if capa == 3 && version != 3 {
			muestras = 576
		}
		mono := h[3]>>6 == 3

		// 3. ¿Cabecera Xing/Info (VBR)? Su posición depende de versión y canales.
		desp := 4 + 32
		switch {
		case version == 3 && mono, version != 3 && !mono:
			desp = 4 + 17
		case version != 3 && mono:
			desp = 4 + 9
		}
		if i+desp+12 <= len(buf) {
			x := buf[i+desp:]
			if string(x[:4]) == "Xing" || string(x[:4]) == "Info" {
				if binary.BigEndian.Uint32(x[4:8])&1 != 0 {
					cuadros := int64(binary.BigEndian.Uint32(x[8:12]))
					return cuadros * int64(muestras) * 1000 / int64(frec)
				}
			}
		}
		if i+36+18 <= len(buf) && string(buf[i+36:i+40]) == "VBRI" {
			cuadros := int64(binary.BigEndian.Uint32(buf[i+36+14 : i+36+18]))
			return cuadros * int64(muestras) * 1000 / int64(frec)
		}

		// 4. Tasa fija: bytes de audio × 8 / bits por segundo.
		kbps := tasas[fila][capa-1][iTasa]
		audio := info.Size() - inicio - int64(i)
		fin := make([]byte, 3)
		if _, err := f.ReadAt(fin, info.Size()-128); err == nil && string(fin) == "TAG" {
			audio -= 128 // etiqueta ID3v1 al final
		}
		return audio * 8 / int64(kbps)
	}
	return 0
}

// buscarCuadroMP3 lee el comienzo del archivo y devuelve dónde está el primer
// cuadro de audio válido (i = -1 si no hay), contado desde «inicio» (fin de la etiqueta ID3v2).
func buscarCuadroMP3(f *os.File) (buf []byte, i int, inicio int64) {
	// 1. Saltar la etiqueta ID3v2 del inicio (si existe).
	cab := make([]byte, 10)
	if _, err := f.ReadAt(cab, 0); err == nil && string(cab[:3]) == "ID3" {
		tam := int64(cab[6])<<21 | int64(cab[7])<<14 | int64(cab[8])<<7 | int64(cab[9])
		inicio = 10 + tam
		if cab[5]&0x10 != 0 { // tiene pie
			inicio += 10
		}
	}
	// 2. Buscar el primer cuadro de audio (11 bits en 1) en los siguientes 64 KB.
	buf = make([]byte, 64*1024)
	n, _ := f.ReadAt(buf, inicio)
	buf = buf[:n]
	for i := 0; i+4 <= len(buf); i++ {
		if buf[i] != 0xFF || buf[i+1]&0xE0 != 0xE0 {
			continue
		}
		h := buf[i : i+4]
		version := int(h[1]>>3) & 3 // 3=MPEG1, 2=MPEG2, 0=MPEG2.5
		capa := 4 - int(h[1]>>1)&3  // 1, 2 o 3
		iTasa := int(h[2] >> 4)
		iFrec := int(h[2]>>2) & 3
		if version == 1 || capa == 4 || iTasa == 0 || iTasa == 15 || iFrec == 3 {
			continue // no es un cuadro válido
		}
		return buf, i, inicio
	}
	return buf, -1, inicio
}

// mp3Mono: ¿el MP3 es de un solo canal? (go-mp3 lo entrega duplicado en estéreo.)
func mp3Mono(f *os.File) bool {
	buf, i, _ := buscarCuadroMP3(f)
	return i >= 0 && buf[i+3]>>6 == 3
}

func duracionFLAC(f *os.File) int64 {
	b := make([]byte, 4+4+34)
	if _, err := io.ReadFull(io.NewSectionReader(f, 0, int64(len(b))), b); err != nil || string(b[:4]) != "fLaC" {
		return 0
	}
	si := b[8:] // STREAMINFO (siempre es el primer bloque)
	frec := int64(si[10])<<12 | int64(si[11])<<4 | int64(si[12])>>4
	total := int64(si[13]&0x0F)<<32 | int64(binary.BigEndian.Uint32(si[14:18]))
	if frec == 0 {
		return 0
	}
	return total * 1000 / frec
}
