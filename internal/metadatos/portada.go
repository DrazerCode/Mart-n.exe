package metadatos

import (
	"bytes"
	"errors"
	"image"
	_ "image/gif"
	"image/jpeg"
	_ "image/png"
	"net/http"

	"golang.org/x/image/draw"
	_ "golang.org/x/image/webp"
)

// LadoMaximo de una portada que se incrusta en las canciones. Más grande no se
// nota en pantalla y engorda cada archivo del disco.
const LadoMaximo = 1200

// PrepararPortada deja la imagen lista para incrustarla: si ya es JPG o PNG y no
// pasa de LadoMaximo (ni de 1 MB) se deja tal cual; si no, se reduce y se guarda como JPG.
// Devuelve también su tamaño final.
func PrepararPortada(datos []byte) (lista []byte, ancho, alto int, err error) {
	img, _, err := image.Decode(bytes.NewReader(datos))
	if err != nil {
		return nil, 0, 0, errors.New("esa imagen no se puede leer (usa JPG o PNG)")
	}
	b := img.Bounds()
	tipo := http.DetectContentType(datos)
	if (tipo == "image/jpeg" || tipo == "image/png") && b.Dx() <= LadoMaximo && b.Dy() <= LadoMaximo && len(datos) <= 1<<20 {
		return datos, b.Dx(), b.Dy(), nil
	}
	ancho, alto = b.Dx(), b.Dy()
	if ancho > LadoMaximo || alto > LadoMaximo {
		if ancho >= alto {
			alto = alto * LadoMaximo / ancho
			ancho = LadoMaximo
		} else {
			ancho = ancho * LadoMaximo / alto
			alto = LadoMaximo
		}
	}
	dst := image.NewRGBA(image.Rect(0, 0, ancho, alto))
	draw.CatmullRom.Scale(dst, dst.Bounds(), img, b, draw.Src, nil)
	var buf bytes.Buffer
	if err := jpeg.Encode(&buf, dst, &jpeg.Options{Quality: 90}); err != nil {
		return nil, 0, 0, err
	}
	return buf.Bytes(), ancho, alto, nil
}
