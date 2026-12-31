package juegos

import (
	"bytes"
	"context"
	"errors"
	"fmt"
	"image/png"
	"net/http"
	"net/http/httptest"
	"net/url"
	"path/filepath"
	"strings"
	"testing"
)

func fisico(t *testing.T, c *Catalogo, id int64) Fisico {
	t.Helper()
	l, err := c.Fisicos()
	if err != nil {
		t.Fatal(err)
	}
	for _, f := range l {
		if f.ID == id {
			return f
		}
	}
	t.Fatalf("no está el %d", id)
	return Fisico{}
}

func TestFisicos(t *testing.T) {
	c := nuevo(t)
	for _, f := range []Fisico{{Consola: "switch"}, {Consola: "atari", Titulo: "Pong"}, {Consola: "switch", Titulo: "x", Desde: "2021-13"}, {Consola: "switch", Titulo: "x", Desde: "ayer"}} {
		if _, err := c.GuardarFisico(f); err == nil {
			t.Errorf("no debería guardar %+v", f)
		}
	}
	id, err := c.GuardarFisico(Fisico{Consola: "switch", Titulo: "  Metroid Dread ", Estado: "raro", Avance: 180, Desde: "2021-12"})
	if err != nil {
		t.Fatal(err)
	}
	f := fisico(t, c, id)
	if f.Titulo != "Metroid Dread" || f.Estado != "sin" || f.Avance != 100 || f.Notas == nil || f.Terminado != "" {
		t.Fatalf("%+v", f)
	}
	// Terminarlo pone la fecha de hoy, respeta la que se escribe, y volver atrás la quita.
	f.Estado = "terminado"
	c.GuardarFisico(f)
	if f = fisico(t, c, id); f.Terminado != hoy() {
		t.Fatal(f.Terminado)
	}
	f.Terminado = "1998"
	c.GuardarFisico(f)
	if f = fisico(t, c, id); f.Terminado != "1998" {
		t.Fatal(f.Terminado)
	}
	f.Estado = "jugando"
	c.GuardarFisico(f)
	if f = fisico(t, c, id); f.Terminado != "" {
		t.Fatal(f.Terminado)
	}

	c.Anotar(id, "Partí")
	c.Anotar(id, "   ")
	c.Anotar(id, "Llegué a Ferenia")
	if f = fisico(t, c, id); len(f.Notas) != 2 || f.Notas[0].Texto != "Llegué a Ferenia" {
		t.Fatalf("%+v", f.Notas)
	}
	c.CambiarNota(f.Notas[0].ID, "Llegué a Ghavoran")
	c.CambiarNota(f.Notas[1].ID, "")
	if f = fisico(t, c, id); len(f.Notas) != 1 || f.Notas[0].Texto != "Llegué a Ghavoran" {
		t.Fatalf("%+v", f.Notas)
	}
	c.BorrarFisico(id)
	var quedan int
	c.bd.QueryRow(`SELECT count(*) FROM notas`).Scan(&quedan)
	if l, _ := c.Fisicos(); len(l) != 0 || quedan != 0 {
		t.Fatal(l, quedan)
	}
}

func TestPortadasFisicas(t *testing.T) {
	c := nuevo(t)
	var foto bytes.Buffer
	png.Encode(&foto, lisa(300, 400))
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if strings.HasSuffix(r.URL.Path, "/Named_Boxarts/") {
			for _, n := range []string{"Ico (USA)", "Ico (Europe)", "Final Fantasy X (USA)", "Final Fantasy X-2 (USA)"} {
				fmt.Fprintf(w, "<a href=\"%s.png\">x</a>\n", url.PathEscape(n))
			}
			return
		}
		w.Write(foto.Bytes())
	}))
	defer srv.Close()
	antes := servidorPortadas
	servidorPortadas = srv.URL + "/"
	defer func() { servidorPortadas = antes }()

	ctx := context.Background()
	l, err := c.BuscarCaja(ctx, "ps2", "fantasy final")
	if err != nil || len(l) != 2 || l[0].Titulo != "Final Fantasy X" || !l[0].Portada {
		t.Fatal(l, err)
	}
	if l, err := c.BuscarCaja(ctx, "switch", "zelda"); err != nil || len(l) != 0 {
		t.Fatal("de Switch no hay portadas en el servidor", l, err)
	}
	c.SoltarBusqueda()
	id, _ := c.GuardarFisico(Fisico{Consola: "ps2", Titulo: "Final Fantasy X", Caja: l[0].Nombre})
	c.GuardarFisico(Fisico{Consola: "ps5", Titulo: "Astro Bot"})
	if n, err := c.PortadasFisicas(ctx); n != 1 || err != nil {
		t.Fatal(n, err)
	}
	if n, _ := c.PortadasFisicas(ctx); n != 0 {
		t.Fatal("no debería bajarla de nuevo")
	}
	f := fisico(t, c, id)
	if f.Portada == "" {
		t.Fatal("sin portada")
	}
	// Los demás cambios no la tocan; otra caja, sí.
	f.Avance = 40
	c.GuardarFisico(f)
	if fisico(t, c, id).Portada != f.Portada {
		t.Fatal("perdió la portada")
	}
	f.Caja = "Final Fantasy X-2 (USA)"
	c.GuardarFisico(f)
	if fisico(t, c, id).Portada != "" {
		t.Fatal("se quedó con la portada del otro")
	}

	propia, mala := filepath.Join(t.TempDir(), "foto.png"), filepath.Join(t.TempDir(), "nota.png")
	escribir(t, propia, foto.String())
	escribir(t, mala, "no es una imagen")
	if err := c.PonerImagen(id, mala); !errors.Is(err, ErrImagen) {
		t.Fatal(err)
	}
	if err := c.PonerImagen(id, propia); err != nil {
		t.Fatal(err)
	}
	if f = fisico(t, c, id); f.Portada == "" || f.Caja != "" {
		t.Fatalf("%+v", f)
	}
}

func TestVitrina(t *testing.T) {
	c, dir := nuevo(t), t.TempDir()
	for _, n := range []string{"Doom (U).smc", "Doom (E).smc", "Super Metroid (U).smc", "EarthBound (U).smc"} {
		escribir(t, filepath.Join(dir, n), n)
	}
	c.AgregarCarpeta(dir)
	ids := map[string]int64{}
	for _, j := range leer(t, c, 4, 4) {
		ids[j.Archivo] = j.ID
	}
	c.bd.Exec(`INSERT INTO sesiones (juego_id, inicio, segundos) VALUES (?, 100, 60), (?, 300, 40)`, ids["Doom (U).smc"], ids["Super Metroid (U).smc"])
	if err := c.PonerTerminado(ids["Doom (U).smc"], "31-12-2026"); err == nil {
		t.Fatal("esa fecha no vale")
	}
	c.PonerTerminado(ids["Doom (U).smc"], "2026-12-30")
	c.PonerTerminado(ids["Doom (E).smc"], "2026-12-31") // el mismo juego
	c.PonerTerminado(ids["Super Metroid (U).smc"], "2026-11-02")
	c.GuardarFisico(Fisico{Consola: "snes", Titulo: "Super Metroid", Estado: "terminado", Terminado: "1998", Horas: 1})
	c.GuardarFisico(Fisico{Consola: "ps4", Titulo: "Bloodborne", Estado: "pausa"})
	c.GuardarFisico(Fisico{Consola: "ps4", Titulo: "Persona 5"})

	mirar := func() map[string]Repisa {
		l, err := c.Vitrina()
		if err != nil {
			t.Fatal(err)
		}
		m := map[string]Repisa{}
		for _, r := range l {
			m[r.Consola] = r
		}
		return m
	}
	m := mirar()
	s := m["snes"]
	if len(s.Terminados) != 2 || s.Total != 3 || s.Jugados != 2 || s.Segundos != 3700 || s.Primera != 100 || s.Ultima != 300 {
		t.Fatalf("%+v", s)
	}
	if a, b := s.Terminados[0], s.Terminados[1]; a.Titulo != "Doom" || a.Fecha != "2026-12-30" || a.Fisico || b.Fecha != "1998" || !b.Fisico {
		t.Fatalf("%+v", s.Terminados)
	}
	if p := m["ps4"]; len(p.Terminados) != 0 || p.Terminados == nil || p.Jugados != 1 || p.Total != 2 {
		t.Fatalf("%+v", p)
	}
	// Quitar la carpeta no vacía la vitrina.
	l, _ := c.Carpetas()
	c.QuitarCarpeta(l[0].ID)
	if s := mirar()["snes"]; len(s.Terminados) != 2 || s.Total != 1 || s.Segundos != 3700 {
		t.Fatalf("%+v", s)
	}
}
