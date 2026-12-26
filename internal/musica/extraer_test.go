package musica

import (
	"bytes"
	"context"
	"errors"
	"image"
	"image/jpeg"
	"os"
	"path/filepath"
	"testing"

	"github.com/DrazerCode/Mart-n.exe/internal/metadatos"
)

func TestGuardarAudio(t *testing.T) {
	s, _, ficha, _ := servicioDePrueba(t)
	origen, _ := s.bib.RutaCancion(ficha.Canciones[0].ID)
	datos, err := os.ReadFile(origen)
	if err != nil {
		t.Fatal(err)
	}
	mp3 := filepath.Join(t.TempDir(), "listo"+filepath.Ext(origen))
	os.WriteFile(mp3, datos, 0o644)
	var tapa bytes.Buffer
	jpeg.Encode(&tapa, image.NewRGBA(image.Rect(0, 0, 300, 300)), nil)

	id, err := s.guardarAudio(mp3, AudioNuevo{Titulo: "Tema: nuevo", Artista: "Los Nuevos", Anio: 2020}, tapa.Bytes())
	if err != nil {
		t.Fatal(err)
	}
	ruta, err := s.bib.RutaCancion(id)
	if err != nil || filepath.Base(filepath.Dir(ruta)) != "Sin disco" || filepath.Base(filepath.Dir(filepath.Dir(ruta))) != "Los Nuevos" {
		t.Errorf("%s %v", ruta, err)
	}
	e, err := metadatos.Leer(ruta)
	if err != nil || e.Titulo != "Tema: nuevo" || e.Artista != "Los Nuevos" || e.Anio != 2020 || e.Pista != 0 || !e.Portada {
		t.Errorf("%+v %v", e, err)
	}
	if _, err := os.Stat(mp3); err == nil {
		t.Error("debía moverse, no copiarse")
	}
}

// Una tarea a la vez, y se puede cancelar.
func TestCancelarAudio(t *testing.T) {
	s, _, _, _ := servicioDePrueba(t)
	empezo, fin := make(chan bool), make(chan error)
	go func() {
		fin <- s.extrayendo(func(ctx context.Context) error { close(empezo); <-ctx.Done(); return ctx.Err() })
	}()
	<-empezo
	if s.extrayendo(func(context.Context) error { return nil }) == nil {
		t.Error("ya había una en curso")
	}
	s.CancelarAudio()
	if err := <-fin; !errors.Is(err, errCancelado) {
		t.Error(err)
	}
	if err := s.extrayendo(func(context.Context) error { return nil }); err != nil {
		t.Error(err)
	}
}
