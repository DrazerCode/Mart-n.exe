package biblioteca

// Portadas: de la imagen incrustada en el MP3 se guardan dos miniaturas JPEG
// (300 y 600 px) en la carpeta portadas/. El nombre es la "huella" (SHA-1) de la imagen,
// así una misma portada repetida en todas las canciones del disco se guarda una sola vez.

import (
	"bytes"
	"crypto/sha1"
	"encoding/hex"
	"fmt"
	"image"
	_ "image/gif"
	"image/jpeg"
	_ "image/png"
	"os"
	"path/filepath"

	"golang.org/x/image/draw"
)

var tamanosPortada = []int{300, 600}

// procesarPortada calcula la huella de la imagen y, la primera vez que la ve,
// crea las miniaturas y el color. Las canciones de un mismo disco traen la misma
// portada: solo una hace el trabajo; las demás siguen de largo sin esperar
// (el color se consulta después con colorDe, cuando todos terminaron).
func (b *Biblioteca) procesarPortada(datos []byte) (huella string) {
	suma := sha1.Sum(datos)
	huella = hex.EncodeToString(suma[:])[:16]
	if _, yaEsta := b.colores.LoadOrStore(huella, &tareaPortada{}); yaEsta {
		return huella
	}
	t, _ := b.colores.Load(huella)
	tarea := t.(*tareaPortada)
	tarea.color, tarea.err = b.guardarPortada(huella, datos)
	return huella
}

type tareaPortada struct {
	color string
	err   error
}

// colorDe devuelve el color de una portada ya procesada; ok = false si falló.
func (b *Biblioteca) colorDe(huella string) (color string, ok bool) {
	t, existe := b.colores.Load(huella)
	if !existe || t.(*tareaPortada).err != nil {
		return "", false
	}
	return t.(*tareaPortada).color, true
}

// guardarPortada crea las miniaturas (si no existen) y devuelve el color promedio.
func (b *Biblioteca) guardarPortada(huella string, datos []byte) (color string, err error) {
	img, _, err := image.Decode(bytes.NewReader(datos))
	if err != nil {
		return "", fmt.Errorf("portada ilegible: %w", err)
	}
	// Primero la de 600 desde el original y luego la de 300 desde la de 600:
	// escalar una imagen ya pequeña es mucho más rápido.
	fuente := aRGBA(img)
	var chica image.Image
	for _, lado := range []int{600, 300} {
		miniatura := recortarCuadrado(fuente, lado)
		if err := guardarJPEG(b.RutaPortada(huella, lado), miniatura); err != nil {
			return "", err
		}
		fuente, chica = miniatura, miniatura
	}
	return colorPromedio(chica), nil
}

// aRGBA convierte la imagen a RGBA (los JPEG vienen en YCbCr, que se escala más lento).
func aRGBA(src image.Image) *image.RGBA {
	if r, ok := src.(*image.RGBA); ok {
		return r
	}
	dst := image.NewRGBA(src.Bounds())
	draw.Draw(dst, dst.Bounds(), src, src.Bounds().Min, draw.Src)
	return dst
}

// RutaPortada devuelve el archivo de la miniatura de una portada.
func (b *Biblioteca) RutaPortada(huella string, lado int) string {
	return filepath.Join(b.portadas, fmt.Sprintf("%s-%d.jpg", huella, lado))
}

// recortarCuadrado centra la imagen en un cuadrado y la escala a lado×lado.
func recortarCuadrado(src image.Image, lado int) *image.RGBA {
	r := src.Bounds()
	m := min(r.Dx(), r.Dy())
	x0, y0 := r.Min.X+(r.Dx()-m)/2, r.Min.Y+(r.Dy()-m)/2
	dst := image.NewRGBA(image.Rect(0, 0, lado, lado))
	draw.CatmullRom.Scale(dst, dst.Bounds(), src, image.Rect(x0, y0, x0+m, y0+m), draw.Src, nil)
	return dst
}

func guardarJPEG(ruta string, img image.Image) error {
	tmp := ruta + ".tmp"
	f, err := os.Create(tmp)
	if err != nil {
		return err
	}
	if err := jpeg.Encode(f, img, &jpeg.Options{Quality: 88}); err != nil {
		f.Close()
		return err
	}
	if err := f.Close(); err != nil {
		return err
	}
	return os.Rename(tmp, ruta) // se escribe aparte y se renombra: nunca queda un archivo a medias
}

// colorPromedio promedia una muestra de unos 64×64 puntos de la imagen y devuelve #RRGGBB.
func colorPromedio(src image.Image) string {
	r := src.Bounds()
	paso := max(1, max(r.Dx(), r.Dy())/64)
	var sr, sg, sb, n uint64
	for y := r.Min.Y; y < r.Max.Y; y += paso {
		for x := r.Min.X; x < r.Max.X; x += paso {
			cr, cg, cb, _ := src.At(x, y).RGBA()
			sr, sg, sb, n = sr+uint64(cr>>8), sg+uint64(cg>>8), sb+uint64(cb>>8), n+1
		}
	}
	if n == 0 {
		return ""
	}
	return fmt.Sprintf("#%02X%02X%02X", sr/n, sg/n, sb/n)
}
