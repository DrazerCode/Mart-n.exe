package musica

import (
	"context"
	"slices"
	"testing"
	"time"

	"github.com/DrazerCode/Mart-n.exe/internal/biblioteca"
	"github.com/DrazerCode/Mart-n.exe/internal/extraer"
)

func TestSepararEnlaces(t *testing.T) {
	s := &Servicio{}
	const pl = "PLabcDEF_12-3456"
	lista, dentro := "https://youtube.com/playlist?list="+pl, "https://youtube.com/watch?v="+v1+"&list="+pl
	if r := s.SepararEnlaces(dentro); len(r.Listas) != 1 || r.Listas[0] != (EnlaceLista{pl, v1, false}) || r.Resto != "" {
		t.Errorf("%+v", r)
	}
	if r := s.SepararEnlaces(dentro + "\n" + lista + ", hola"); len(r.Listas) != 1 || r.Listas[0].Video != "" || r.Resto != dentro+" hola" {
		t.Errorf("%+v", r)
	}
	if r := s.SepararEnlaces("https://youtube.com/watch?v=" + v1 + "&list=RD" + v1); !r.Listas[0].Mix {
		t.Errorf("%+v", r)
	}
}

func TestListaDeYouTube(t *testing.T) {
	s, f := agregadorDePrueba(t)
	todas, _ := s.bib.TodasLasCanciones()
	antes := mirarLista
	t.Cleanup(func() { mirarLista = antes })
	mirarLista = func(context.Context, string, string, string) (extraer.InfoLista, error) {
		return extraer.InfoLista{Titulo: "Openings", Total: 3, Videos: []extraer.VideoLista{
			{ID: v1, Titulo: "Uno (TV)", Artista: "Canal", DuracionMs: 1000},
			{ID: v2, Titulo: todas[0].Titulo, Artista: todas[0].Artista, DuracionMs: 1000},
			{ID: v3, Titulo: "Tres", Artista: "Canal", DuracionMs: 1000},
		}}, nil
	}
	l, err := s.MirarLista("PLabcDEF_12-3456", "")
	if err != nil || len(l.Videos) != 3 || l.Videos[0].Parecida != nil || l.Videos[1].Parecida == nil || !l.Videos[1].Parecida.Misma {
		t.Fatalf("%+v %v", l, err)
	}
	if _, err := s.MirarLista("--exec", ""); err == nil {
		t.Error("eso no es una lista")
	}

	// El primero tiene datos mejores al mirarlo; del tercero solo se sabe lo de la lista.
	f.infos[v1] = extraer.Info{Titulo: "Uno", Artista: "La Banda", DuracionMs: 1000}
	f.infos[v3] = extraer.Info{DuracionMs: 1000}
	f.frenar[v1] = make(chan struct{})
	r, err := s.AgregarDeLista([]VideoElegido{{v1, "Uno (TV)", "Canal"}, {v3, "Tres", "Canal"}, {"malo", "x", "y"}}, " Anime ", 0)
	if err != nil || r != (ResultadoAgregar{Agregados: 2, Malos: 1}) {
		t.Fatalf("%+v %v", r, err)
	}
	esperarQue(t, "se miran", func() bool {
		c, _ := s.ColaAudio()
		return len(c.Cola) == 2 && c.Cola[1].Estado == biblioteca.AudioEspera
	})
	c, _ := s.ColaAudio()
	if c.Cola[0].Artista != "La Banda" || c.Cola[0].Marca != "Anime" || c.Cola[1].Titulo != "Tres" || c.Cola[1].Provisorio {
		t.Errorf("%+v", c.Cola)
	}
	if l, _ = s.MirarLista("PLabcDEF_12-3456", ""); !l.Videos[0].EnCola || l.Videos[1].EnCola {
		t.Errorf("%+v", l.Videos)
	}
	close(f.frenar[v1])
	esperarQue(t, "terminan", func() bool { c, _ := s.ColaAudio(); return len(c.Historial) == 2 })
	marcadas := 0
	todas, _ = s.bib.TodasLasCanciones()
	for _, x := range todas {
		if slices.Contains(x.Marcas, "Anime") {
			marcadas++
		}
	}
	if marcadas != 2 {
		t.Errorf("con la marca: %d", marcadas)
	}
	if l, _ = s.MirarLista("PLabcDEF_12-3456", ""); !l.Videos[0].Agregado || l.Videos[0].EnCola {
		t.Errorf("%+v", l.Videos[0])
	}
}

// Si YouTube bloquea, la cola se pausa y nada se pierde; al continuar, sigue desde ahí.
func TestBloqueoDeYouTube(t *testing.T) {
	s, f := agregadorDePrueba(t)
	for _, v := range []string{v1, v2} {
		f.infos[v] = extraer.Info{Titulo: v, Artista: "X", DuracionMs: 1000}
		f.fallas[v] = extraer.ErrBloqueo
	}
	s.AgregarEnlaces("youtu.be/"+v1+" youtu.be/"+v2, 0)
	esperarQue(t, "se pausa", func() bool { c, _ := s.ColaAudio(); return c.Pausada && len(c.Activos) == 0 })
	time.Sleep(50 * time.Millisecond)
	c, _ := s.ColaAudio()
	if c.Motivo == "" || len(c.Cola) != 2 || len(c.Historial) != 0 {
		t.Fatalf("%+v", c)
	}
	f.mu.Lock()
	clear(f.fallas)
	f.mu.Unlock()
	s.PausarCola(false)
	esperarQue(t, "terminan los dos", func() bool { c, _ := s.ColaAudio(); return len(c.Historial) == 2 && c.Motivo == "" })
}
