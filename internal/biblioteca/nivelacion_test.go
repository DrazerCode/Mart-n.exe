package biblioteca

import (
	"context"
	"io"
	"math"
	"os"
	"path/filepath"
	"testing"
)

func TestNivelacion(t *testing.T) {
	b := abrir(t)
	carpeta := copiarMusica(t)
	// Dos archivos que traen sus etiquetas ReplayGain (hechos con FFmpeg).
	for _, n := range []string{"con-rg.mp3", "con-rg.flac"} {
		o, _ := os.Open(filepath.Join("testdata", "replaygain", n))
		d, _ := os.Create(filepath.Join(carpeta, "Sueltas", n))
		io.Copy(d, o)
		o.Close()
		d.Close()
	}
	if _, err := b.AgregarCarpeta(carpeta); err != nil {
		t.Fatal(err)
	}
	if _, err := b.Leer(nil); err != nil {
		t.Fatal(err)
	}
	porTitulo := func() map[string]Cancion {
		todas, err := b.TodasLasCanciones()
		if err != nil {
			t.Fatal(err)
		}
		m := map[string]Cancion{}
		for _, c := range todas {
			m[c.Titulo] = c
		}
		return m
	}
	c := porTitulo()
	rg := c["Con RG"]
	if rg.Ganancia == nil || *rg.Ganancia != -6.5 || rg.GananciaDisco == nil || *rg.GananciaDisco != -7.25 || rg.Pico == nil || *rg.Pico != 0.988 {
		t.Fatalf("etiquetas del MP3 mal leídas: %+v", rg)
	}
	if f := c["con-rg"]; f.Ganancia == nil || *f.Ganancia != 3.1 {
		t.Fatalf("etiqueta del FLAC mal leída: %+v", f)
	}
	e, _ := b.EstadoVolumen()
	if e.Listas != 2 || e.Pendientes == 0 {
		t.Fatalf("antes de analizar: %+v", e)
	}

	var avisos int
	if err := b.AnalizarVolumen(context.Background(), func(EstadoVolumen) { avisos++ }); err != nil {
		t.Fatal(err)
	}
	e, _ = b.EstadoVolumen()
	if e.Pendientes != 0 || avisos == 0 {
		t.Fatalf("después de analizar: %+v (avisos %d)", e, avisos)
	}
	c = porTitulo()
	for titulo, x := range c {
		if x.Ganancia == nil {
			t.Errorf("%q sin ganancia (analisis fallido: %d)", titulo, e.Fallidas)
		}
	}
	// Disco de dos pistas medidas: su ganancia queda entre las de sus canciones.
	var delDisco []Cancion
	for _, x := range c {
		if x.Disco == "La Voz de los 80" {
			delDisco = append(delDisco, x)
		}
	}
	if len(delDisco) == 2 {
		a, z := *delDisco[0].Ganancia, *delDisco[1].Ganancia
		g := *delDisco[0].GananciaDisco
		if g < math.Min(a, z)-0.01 || g > math.Max(a, z)+0.01 || *delDisco[1].GananciaDisco != g {
			t.Errorf("ganancia de disco %.2f fuera de [%.2f, %.2f]", g, a, z)
		}
	}
	// El MP3 con etiquetas no se toca.
	if g := *c["Con RG"].Ganancia; g != -6.5 {
		t.Errorf("el análisis pisó la etiqueta: %.2f", g)
	}
}

func TestNumeroDB(t *testing.T) {
	for texto, esperado := range map[string]float64{"-6.54 dB": -6.54, "+2,1 dB": 2.1, " 0.5 ": 0.5, "3DB": 3, "-1.5 dB\x00": -1.5} {
		if v := numeroDB(texto); v == nil || *v != esperado {
			t.Errorf("%q → %v", texto, v)
		}
	}
	for _, malo := range []string{"", "abc", "999 dB"} {
		if v := numeroDB(malo); v != nil {
			t.Errorf("%q debería ser nil", malo)
		}
	}
}
