package juegos

import (
	"bytes"
	"context"
	"encoding/binary"
	"fmt"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"testing"
)

// relleno hace un archivo inventado, siempre igual.
func relleno(n int) []byte {
	b := make([]byte, n)
	for i := range b {
		b[i] = byte(i*7 + i>>8)
	}
	return b
}

// Lo esperado se calculó con rcheevos, la biblioteca que usa RetroArch, sobre estos mismos archivos.
func TestHuellaDeLogros(t *testing.T) {
	const n64, entero = "a542bd79ce05e5f48383eb764416d218", "fa98487784a1796aabc71e31da9a11b3"
	nes := relleno(40976)
	copy(nes, "NES\x1a")
	snes := relleno(65536 + 512)
	z64 := relleno(4096)
	copy(z64, []byte{0x80, 0x37, 0x12, 0x40})
	v64, le64 := bytes.Clone(z64), bytes.Clone(z64)
	for i := 0; i < len(z64); i += 4 {
		v64[i], v64[i+1], v64[i+2], v64[i+3] = z64[i+1], z64[i], z64[i+3], z64[i+2]
		le64[i], le64[i+1], le64[i+2], le64[i+3] = z64[i+3], z64[i+2], z64[i+1], z64[i]
	}
	nds := relleno(20000)
	for donde, v := range map[int]uint32{0x20: 0x1000, 0x2c: 0x300, 0x30: 0x2000, 0x3c: 0x200, 0x68: 0x3000} {
		binary.LittleEndian.PutUint32(nds[donde:], v)
	}
	for _, x := range []struct {
		consola string
		datos   []byte
		quiero  string
	}{
		{"nes", nes, "008eba0aa97226fc307682b19e2a4d96"},
		{"snes", snes, "ca3b1dc5864e965ab81018297ef0e467"},
		{"snes", snes[512:], "ca3b1dc5864e965ab81018297ef0e467"},
		{"n64", z64, n64}, {"n64", v64, n64}, {"n64", le64, n64},
		{"gba", relleno(5000), entero}, {"gb", relleno(5000), entero}, {"md", relleno(5000), entero},
		{"nds", nds, "0437608dbbc7bf6420fa0f0d1743f62b"},
		{"nds", nds[:0x2100], ""}, // recortado
	} {
		ruta := filepath.Join(t.TempDir(), "x")
		os.WriteFile(ruta, x.datos, 0o644)
		consola, _ := buscarConsola(x.consola)
		if h, err := huellaDeLogros(ruta, consola); err != nil || h != x.quiero {
			t.Errorf("%s: %s %v, quería %s", x.consola, h, err, x.quiero)
		}
	}
}

func TestClavesDeLogros(t *testing.T) {
	for titulo, quiero := range map[string]string{
		"Legend of Zelda, The: A Link to the Past":   clave("Legend of Zelda A Link to the Past"),
		"Pokemon Red Version | Pokemon Blue Version": "pokemonredversion,pokemonblueversion",
		"~Hack~ Super Mario World":                   "",
		"Super Metroid [Subset - Bonus]":             "",
	} {
		if r := strings.Join(clavesDeLogros(titulo), ","); r != quiero {
			t.Errorf("%s: %q, quería %q", titulo, r, quiero)
		}
	}
}

// raFalso responde como la API de RetroAchievements.
type raFalso struct {
	progreso string
	listas   int
}

func (f *raFalso) ServeHTTP(w http.ResponseWriter, r *http.Request) {
	q := r.URL.Query()
	if q.Get("y") != "secreta" {
		w.WriteHeader(http.StatusUnauthorized)
		return
	}
	switch filepath.Base(r.URL.Path) {
	case "API_GetUserProfile.php":
		fmt.Fprintf(w, `{"User":%q}`, q.Get("u"))
	case "API_GetGameList.php":
		f.listas++
		if q.Get("i") != "3" {
			fmt.Fprint(w, `[]`)
			return
		}
		fmt.Fprint(w, `[{"Title":"Chrono Trigger","ID":10,"NumAchievements":2,"Hashes":["FA98487784A1796AABC71E31DA9A11B3"]},
			{"Title":"Super Metroid","ID":11,"NumAchievements":40,"Hashes":["00"]},
			{"Title":"~Hack~ Otra cosa","ID":12,"NumAchievements":5,"Hashes":[]}]`)
	case "API_GetUserCompletionProgress.php":
		fmt.Fprint(w, f.progreso)
	case "API_GetGameInfoAndUserProgress.php":
		fmt.Fprint(w, `{"NumAwardedToUser":1,"Achievements":{
			"1":{"Title":"Pendiente","Points":5,"BadgeName":"100","DisplayOrder":1},
			"2":{"Title":"Ganado","Description":"Gana","Points":10,"BadgeName":"101","DisplayOrder":2,"DateEarned":"2026-12-30 12:00:00"}}}`)
	}
}

func TestLogros(t *testing.T) {
	ctx := context.Background()
	falso := &raFalso{progreso: `{"Total":1,"Results":[{"GameID":10,"Title":"Chrono Trigger","MaxPossible":2,"NumAwarded":1,"HighestAwardKind":null,"HighestAwardDate":null}]}`}
	srv := httptest.NewServer(falso)
	antes := servidorLogros
	servidorLogros = srv.URL + "/"
	t.Cleanup(func() { servidorLogros = antes; srv.Close() })

	juegos := t.TempDir()
	os.WriteFile(filepath.Join(juegos, "Lo que sea.smc"), relleno(5000), 0o644) // se reconoce por la huella
	os.WriteFile(filepath.Join(juegos, "Super Metroid (T-Spa).smc"), []byte("traducido"), 0o644)
	os.WriteFile(filepath.Join(juegos, "Sin logros.smc"), []byte("nada"), 0o644)
	c, err := Abrir(t.TempDir())
	if err != nil {
		t.Fatal(err)
	}
	defer c.Cerrar()
	c.AgregarCarpeta(juegos)
	c.Leer()
	buscar := func(archivo string) Juego {
		l, err := c.Juegos()
		if err != nil {
			t.Fatal(err)
		}
		for _, j := range l {
			if strings.HasPrefix(j.Archivo, archivo) {
				return j
			}
		}
		t.Fatal("no está", archivo)
		return Juego{}
	}
	actualizar := func() Novedades {
		n, err := c.ActualizarLogros(ctx)
		if err != nil {
			t.Fatal(err)
		}
		return n
	}

	actualizar() // sin cuenta no pide nada
	if err := c.PonerCuenta(ctx, "alguien", "mala"); err != ErrCuenta || falso.listas != 0 || c.Cuenta().Puesta {
		t.Fatal("una clave mala no se guarda", err, falso.listas)
	}
	if err := c.PonerCuenta(ctx, " alguien ", "secreta"); err != nil {
		t.Fatal(err)
	}
	if n := actualizar(); len(n.Terminados) != 0 {
		t.Fatal("todavía no hay terminados", n)
	}
	chrono, metroid := buscar("Lo que sea"), buscar("Super Metroid")
	if chrono.Logros != 2 || chrono.Ganados != 1 || chrono.OtraVersion {
		t.Errorf("%+v", chrono)
	}
	if metroid.Logros != 40 || !metroid.OtraVersion {
		t.Errorf("%+v", metroid)
	}
	if j := buscar("Sin logros"); j.Logros != 0 || j.OtraVersion {
		t.Errorf("%+v", j)
	}

	// Terminado allá: se marca aquí, una sola vez.
	falso.progreso = `{"Total":1,"Results":[{"GameID":10,"Title":"Chrono Trigger","MaxPossible":2,"NumAwarded":2,"HighestAwardKind":"beaten-softcore","HighestAwardDate":"2026-12-30T15:00:00+00:00"}]}`
	n := actualizar()
	if len(n.Terminados) != 1 || n.Terminados[0].Consola != "snes" || len(n.Antes) != 1 || len(n.Antes[0].Terminados) != 0 {
		t.Fatalf("%+v", n)
	}
	if j := buscar("Lo que sea"); j.Terminado != diaDe("2026-12-30T15:00:00+00:00") {
		t.Errorf("%+v", j)
	}
	c.PonerTerminado(chrono.ID, "")
	if n := actualizar(); len(n.Terminados) != 0 || buscar("Lo que sea").Terminado != "" {
		t.Error("si Martin dice que no, es que no")
	}
	if falso.listas != 1 {
		t.Error("la lista de una consola se pide una vez al mes, no", falso.listas)
	}

	l, err := c.LogrosDe(ctx, chrono.ID)
	if err != nil || len(l.Lista) != 2 || l.Lista[0].Titulo != "Ganado" || l.Lista[0].Ganado == 0 || l.Lista[1].Ganado != 0 {
		t.Fatalf("%v %+v", err, l)
	}

	// Las descripciones se traducen una sola vez; los títulos no.
	pedidas := []string{}
	traducir := func(l []string) ([]string, error) { pedidas = append(pedidas, l...); return []string{"Gánalo"}, nil }
	if l.Faltan != true {
		t.Error("falta traducir")
	}
	if x, err := c.Traducciones(); err != nil || x != (Traducciones{0, 1}) {
		t.Error("falta el que ya jugó, no los otros", err, x)
	}
	if _, err := c.TraducirLogros(chrono.ID, func([]string) ([]string, error) { return nil, ErrCuenta }); err == nil {
		t.Error("sin traductor no se da por traducido")
	}
	for range 2 {
		if m, err := c.TraducirLogros(chrono.ID, traducir); err != nil || m["Gana"] != "Gánalo" || len(pedidas) != 1 {
			t.Errorf("%v %v %v", err, m, pedidas)
		}
	}
	if x, _ := c.Traducciones(); x != (Traducciones{1, 0}) {
		t.Error(x)
	}
	if l, err := c.LogrosDe(ctx, chrono.ID); err != nil || l.Faltan || l.Lista[0].EnEspanol != "Gánalo" || l.Lista[0].Descripcion != "Gana" {
		t.Errorf("%v %+v", err, l)
	}

	// Sin conexión: los de la última vez, y ningún error muestra la clave.
	srv.Close()
	if l, err := c.LogrosDe(ctx, chrono.ID); err != nil || !l.DeAntes || len(l.Lista) != 2 {
		t.Errorf("%v %+v", err, l)
	}
	if _, err := c.LogrosDe(ctx, metroid.ID); err == nil || strings.Contains(err.Error(), "secreta") {
		t.Error("el error no puede traer la clave:", err)
	}
	if err := c.QuitarCuenta(); err != nil || buscar("Lo que sea").Logros != 0 || c.Cuenta().Puesta {
		t.Error("sin cuenta no hay logros", err)
	}
}

func TestCuentaDeRetroArch(t *testing.T) {
	cfg := filepath.Join(t.TempDir(), "retroarch.cfg")
	os.WriteFile(cfg, []byte("cheevos_enable = \"true\"\ncheevos_username = \"alguien\"\n"), 0o644)
	if valorDeConfig(cfg, "cheevos_enable") != "true" || valorDeConfig(cfg, "cheevos_username") != "alguien" || valorDeConfig(cfg, "otra") != "" {
		t.Error("no se leyó la configuración")
	}
}

func TestInsignia(t *testing.T) {
	pedidas := 0
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		pedidas++
		if r.UserAgent() != programa { // el de verdad rechaza a quien no se presenta
			w.WriteHeader(http.StatusForbidden)
			return
		}
		w.Write([]byte("png"))
	}))
	antes := servidorInsignias
	servidorInsignias = srv.URL + "/"
	t.Cleanup(func() { servidorInsignias = antes; srv.Close() })
	c, err := Abrir(t.TempDir())
	if err != nil {
		t.Fatal(err)
	}
	defer c.Cerrar()
	for range 2 {
		ruta, err := c.Insignia(context.Background(), "250336")
		if b, _ := os.ReadFile(ruta); err != nil || string(b) != "png" {
			t.Fatal(ruta, err)
		}
	}
	if _, err := c.Insignia(context.Background(), "../juegos"); err == nil || pedidas != 1 {
		t.Error("solo números, y se baja una vez", err, pedidas)
	}
}
