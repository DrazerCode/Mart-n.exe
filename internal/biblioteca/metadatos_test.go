package biblioteca

import (
	"bytes"
	"image"
	"image/color"
	"image/png"
	"testing"

	"github.com/DrazerCode/Mart-n.exe/internal/metadatos"
)

func discoDe(t *testing.T, b *Biblioteca, artista string) Disco {
	t.Helper()
	discos, _ := b.Discos()
	for _, d := range discos {
		if d.Artista == artista {
			return d
		}
	}
	t.Fatalf("no está el disco de %s", artista)
	return Disco{}
}

func portadaRoja(t *testing.T) []byte {
	img := image.NewRGBA(image.Rect(0, 0, 40, 40))
	for i := 0; i < 40*40; i++ {
		img.Set(i%40, i/40, color.RGBA{220, 20, 20, 255})
	}
	var buf bytes.Buffer
	png.Encode(&buf, img)
	return buf.Bytes()
}

func TestEditarDiscoEntero(t *testing.T) {
	b := abrir(t)
	if _, err := b.AgregarCarpeta(copiarMusica(t)); err != nil {
		t.Fatal(err)
	}
	if _, err := b.Leer(nil); err != nil {
		t.Fatal(err)
	}
	d := discoDe(t, b, "Los Prisioneros")
	canciones, _ := b.Canciones(d.ID)
	b.RegistrarEscucha(canciones[0].ID)
	b.Calificar(canciones[0].ID, 4)

	ficha, err := b.FichaDisco(d.ID)
	if err != nil || len(ficha.Canciones) != 2 || !ficha.Canciones[0].Editable {
		t.Fatalf("ficha: %+v %v", ficha, err)
	}
	var cambios []CambioEtiquetas
	for _, c := range ficha.Canciones {
		e := c.Etiquetas
		e.Disco = "La voz de los '80"
		e.Anio = 1984
		e.Genero = "Rock latino"
		e.Sello = "EMI"
		cambios = append(cambios, CambioEtiquetas{ID: c.ID, Etiquetas: e})
	}
	portada, _, _, err := metadatos.PrepararPortada(portadaRoja(t))
	if err != nil {
		t.Fatal(err)
	}
	res, err := b.GuardarMetadatos(d.ID, cambios, portada)
	if err != nil || res.Guardadas != 2 || len(res.Errores) != 0 {
		t.Fatalf("guardar: %+v %v", res, err)
	}
	if res.Disco != d.ID {
		t.Errorf("el disco debería conservar su id (%d), quedó %d", d.ID, res.Disco)
	}
	nuevo := discoDe(t, b, "Los Prisioneros")
	if nuevo.ID != d.ID || nuevo.Titulo != "La voz de los '80" || nuevo.Genero != "Rock latino" || nuevo.Agregado != d.Agregado {
		t.Errorf("disco después de editar: %+v (antes %+v)", nuevo, d)
	}
	if nuevo.Portada == d.Portada || nuevo.Portada == "" || nuevo.Color == d.Color {
		t.Errorf("la portada debería ser la nueva: %q (antes %q)", nuevo.Portada, d.Portada)
	}
	despues, _ := b.Canciones(d.ID)
	if despues[0].ID != canciones[0].ID || despues[0].Escuchas != 1 || despues[0].Calificacion != 4 {
		t.Errorf("se perdieron escuchas o estrellas: %+v", despues[0])
	}
	ficha, _ = b.FichaDisco(d.ID)
	if ficha.Canciones[0].Etiquetas.Sello != "EMI" || ficha.Canciones[0].Etiquetas.Disco != "La voz de los '80" {
		t.Errorf("las etiquetas no quedaron en el archivo: %+v", ficha.Canciones[0].Etiquetas)
	}
	// La base ya está al día: una lectura no encuentra nada que cambiar.
	r, _ := b.Leer(nil)
	if r.Actualizadas != 0 || r.Nuevas != 0 || r.Borradas != 0 {
		t.Errorf("después de guardar, la lectura encontró cambios: %+v", r)
	}
}

// Cambiar el disco de una sola canción la saca a un disco nuevo.
func TestEditarUnaCancionLaMueve(t *testing.T) {
	b := abrir(t)
	b.AgregarCarpeta(copiarMusica(t))
	b.Leer(nil)
	d := discoDe(t, b, "Los Prisioneros")
	ficha, _ := b.FichaDisco(d.ID)
	e := ficha.Canciones[1].Etiquetas
	e.Disco = "Pateando piedras"
	e.Titulo = "Muevan las industrias"
	res, err := b.GuardarMetadatos(d.ID, []CambioEtiquetas{{ID: ficha.Canciones[1].ID, Etiquetas: e}}, nil)
	if err != nil || res.Guardadas != 1 {
		t.Fatal(res, err)
	}
	if res.Disco == d.ID {
		t.Error("la canción debería estar en otro disco")
	}
	viejo, _ := b.Canciones(d.ID)
	nuevo, _ := b.Canciones(res.Disco)
	if len(viejo) != 1 || len(nuevo) != 1 || nuevo[0].Titulo != "Muevan las industrias" {
		t.Errorf("viejo %+v, nuevo %+v", viejo, nuevo)
	}
}

// Una canción que quedó en el disco equivocado sale sola: las demás no cambian y solo se mueve su archivo.
func TestGuardarUnaCancion(t *testing.T) {
	b := abrir(t)
	b.AgregarCarpeta(copiarMusica(t))
	b.Leer(nil)
	discos, _ := b.Discos()
	for _, d := range discos {
		f, err := b.FichaDisco(d.ID)
		if err != nil || len(f.Canciones) < 2 || !f.Canciones[0].Editable || !f.Canciones[1].Editable {
			continue
		}
		queda, sale := f.Canciones[0], f.Canciones[1]
		rutaQueda, _ := b.RutaCancion(queda.ID)
		rutaSale, _ := b.RutaCancion(sale.ID)
		sale.Etiquetas.Disco, sale.Etiquetas.ArtistaDisco = "Otro disco", "Otro artista"
		r, err := b.GuardarMetadatos(d.ID, []CambioEtiquetas{{sale.ID, sale.Etiquetas}}, nil)
		if err != nil || r.Guardadas != 1 || r.Disco == d.ID {
			t.Fatalf("%+v %v", r, err)
		}
		if x, err := b.DiscoDeCancion(queda.ID); err != nil || x != d.ID {
			t.Errorf("la otra debía quedarse: %d %v", x, err)
		}
		if g, _ := b.FichaDisco(d.ID); len(g.Canciones) != len(f.Canciones)-1 || g.Titulo != f.Titulo || g.Canciones[0].Etiquetas != queda.Etiquetas {
			t.Errorf("el disco cambió: %+v", g)
		}
		// Ordenar solo una de un disco no mueve las demás.
		if len(f.Canciones) > 2 {
			t.Skip("disco más grande de lo esperado")
		}
		sale.Etiquetas.Disco, sale.Etiquetas.ArtistaDisco = queda.Etiquetas.Disco, queda.Etiquetas.ArtistaDisco
		b.GuardarMetadatos(r.Disco, []CambioEtiquetas{{sale.ID, sale.Etiquetas}}, nil)
		if m, err := b.Renombrar(d.ID, "Nuevo/{título}", sale.ID); err != nil || m.Movidas != 1 {
			t.Errorf("%+v %v", m, err)
		}
		if x, _ := b.RutaCancion(queda.ID); x != rutaQueda {
			t.Errorf("se movió la otra: %s", x)
		}
		if x, _ := b.RutaCancion(sale.ID); x == rutaSale {
			t.Error("debía moverse")
		}
		return
	}
	t.Fatal("no hay un disco de dos canciones")
}
