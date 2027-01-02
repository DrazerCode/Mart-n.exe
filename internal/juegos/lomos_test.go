package juegos

import (
	"bytes"
	"errors"
	"image"
	"image/color"
	"image/png"
	"os"
	"testing"
)

func enPNG(img image.Image) []byte {
	var b bytes.Buffer
	png.Encode(&b, img)
	return b.Bytes()
}

func TestPonerLomo(t *testing.T) {
	c := nuevo(t)
	id, _ := c.GuardarFisico(Fisico{Consola: "ps4", Titulo: "Ico"})
	const ps4 = 15.0 / 172
	guardado := func() image.Image {
		t.Helper()
		a, err := os.Open(c.RutaPortada(fisico(t, c, id).Lomo))
		if err != nil {
			t.Fatal(err)
		}
		defer a.Close()
		img, _, err := image.Decode(a)
		if err != nil {
			t.Fatal(err)
		}
		return img
	}

	if err := c.PonerLomo(id, enPNG(lisa(150, 1720)), ps4); err != nil {
		t.Fatal(err)
	}
	if m := guardado().Bounds(); m.Dy() != ladoLomo || m.Dx() != 87 {
		t.Fatal(m)
	}

	// Acostado: lo de la izquierda queda arriba.
	acostado := image.NewRGBA(image.Rect(0, 0, 800, 80))
	for y := range 80 {
		for x := range 800 {
			acostado.Set(x, y, color.Gray{uint8(255 * (x / 400))})
		}
	}
	if err := c.PonerLomo(id, enPNG(acostado), ps4); err != nil {
		t.Fatal(err)
	}
	g := guardado()
	arriba, _, _, _ := g.At(40, 100).RGBA()
	abajo, _, _, _ := g.At(40, 700).RGBA()
	if g.Bounds().Dx() != 80 || arriba > 0x2000 || abajo < 0xE000 {
		t.Fatal(g.Bounds(), arriba, abajo)
	}

	// La carátula completa: solo la franja del medio, que aquí es blanca.
	completa := image.NewRGBA(image.Rect(0, 0, 1000, 600))
	for y := range 600 {
		for x := range 1000 {
			completa.Set(x, y, color.Gray{map[bool]uint8{true: 255}[x >= 470 && x < 530]})
		}
	}
	if err := c.PonerLomo(id, enPNG(completa), ps4); err != nil {
		t.Fatal(err)
	}
	if g = guardado(); g.Bounds().Dx() != 52 {
		t.Fatal(g.Bounds())
	}
	if v, _, _, _ := g.At(3, 300).RGBA(); v < 0xE000 {
		t.Fatal("no es la franja del medio", v)
	}

	// Un frente no es un lomo, y lo que falla no toca el que había.
	antes := fisico(t, c, id).Lomo
	if err := c.PonerLomo(id, enPNG(lisa(400, 500)), ps4); !errors.Is(err, ErrNoEsLomo) {
		t.Fatal(err)
	}
	if err := c.PonerLomo(id, []byte("nada"), ps4); !errors.Is(err, ErrImagen) {
		t.Fatal(err)
	}
	// Los demás cambios lo dejan; otra consola es otra caja.
	f := fisico(t, c, id)
	f.Titulo = "ICO"
	c.GuardarFisico(f)
	if f = fisico(t, c, id); f.Lomo != antes || antes == "" {
		t.Fatal("perdió el lomo")
	}
	f.Consola = "ps3"
	c.GuardarFisico(f)
	if fisico(t, c, id).Lomo != "" {
		t.Fatal("se quedó con el lomo de la otra consola")
	}
	c.PonerLomo(id, enPNG(lisa(150, 1720)), ps4)
	if err := c.PonerLomo(id, nil, 0); err != nil || fisico(t, c, id).Lomo != "" {
		t.Fatal("no se quitó", err)
	}
}
