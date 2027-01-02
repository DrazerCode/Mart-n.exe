package juegos

import (
	"bytes"
	"crypto/sha1"
	"encoding/hex"
	"errors"
	"image"
	"math"
)

// El lomo real de un juego físico: una foto o un escaneo que Martin pega o elige. Se guarda junto
// a las portadas, solo en este PC. Sin él, la interfaz dibuja uno (js/videojuegos/fisicos.js).

const (
	ladoLomo    = 1000       // px del alto: nítido también en una pantalla con aumento
	maxPixeles  = 80_000_000 // una imagen mayor ocuparía demasiada memoria al abrirla
	maxArchivo  = 40 << 20   // bytes
	lomoDelgado = 0.28       // ancho / alto: hasta aquí, la imagen es un lomo
	cubiertaMin = 1.1        // ancho / alto: desde aquí, una carátula completa (atrás, lomo y frente)
	cubiertaMax = 2.4        // hasta aquí
)

var ErrNoEsLomo = errors.New("esa imagen no es un lomo")

// PonerLomo guarda el lomo de un juego. Acepta el lomo solo, derecho o acostado, y la carátula
// completa extendida, de la que saca la franja del medio. «proporcion» es el ancho / alto del lomo
// de esa consola. Sin datos, lo quita y vuelve el dibujado.
func (c *Catalogo) PonerLomo(id int64, datos []byte, proporcion float64) error {
	if len(datos) == 0 {
		_, err := c.bd.Exec(`UPDATE fisicos SET lomo = '' WHERE id = ?`, id)
		return err
	}
	medidas, _, err := image.DecodeConfig(bytes.NewReader(datos))
	if err != nil || len(datos) > maxArchivo || medidas.Width <= 0 || medidas.Height <= 0 || medidas.Width*medidas.Height > maxPixeles {
		return ErrImagen
	}
	img, _, err := image.Decode(bytes.NewReader(datos))
	if err != nil {
		return ErrImagen
	}
	if img, err = sacarLomo(img, proporcion); err != nil {
		return err
	}
	h := sha1.Sum(datos)
	huella := hex.EncodeToString(h[:8])
	if err := c.guardarImagen(huella, img, ladoLomo); err != nil {
		return err
	}
	_, err = c.bd.Exec(`UPDATE fisicos SET lomo = ? WHERE id = ?`, huella, id)
	return err
}

func sacarLomo(img image.Image, proporcion float64) (image.Image, error) {
	r := img.Bounds()
	switch forma := float64(r.Dx()) / float64(r.Dy()); {
	case forma <= lomoDelgado:
		return img, nil
	case forma >= 1/lomoDelgado:
		return parar(img), nil
	case forma >= cubiertaMin && forma <= cubiertaMax && proporcion > 0 && proporcion <= lomoDelgado:
		ancho := max(1, int(math.Round(float64(r.Dy())*proporcion)))
		x := r.Min.X + (r.Dx()-ancho)/2
		franja := image.Rect(x, r.Min.Y, x+ancho, r.Max.Y)
		if s, ok := img.(interface {
			SubImage(image.Rectangle) image.Image
		}); ok {
			return s.SubImage(franja), nil
		}
	}
	return nil, ErrNoEsLomo
}

// parar gira un lomo acostado un cuarto hacia la derecha: el título queda de arriba hacia abajo.
func parar(img image.Image) image.Image {
	r := img.Bounds()
	n := image.NewRGBA(image.Rect(0, 0, r.Dy(), r.Dx()))
	for y := range r.Dy() {
		for x := range r.Dx() {
			n.Set(r.Dy()-1-y, x, img.At(r.Min.X+x, r.Min.Y+y))
		}
	}
	return n
}
