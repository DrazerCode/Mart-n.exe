package juegos

import (
	"bytes"
	"context"
	"encoding/binary"
	"fmt"
	"hash/crc32"
	"image"
	"image/png"
	"net/http"
	"net/http/httptest"
	"net/url"
	"os"
	"path/filepath"
	"strings"
	"testing"
)

// rdb arma una base como las de RetroArch.
func rdb(lista ...Conocido) []byte {
	var b bytes.Buffer
	b.WriteString("RARCHDB\x00")
	b.Write(make([]byte, 8))
	texto := func(s string) {
		if len(s) < 32 {
			b.WriteByte(0xa0 | byte(len(s)))
		} else {
			b.Write([]byte{0xd9, byte(len(s))})
		}
		b.WriteString(s)
	}
	for _, c := range lista {
		b.WriteByte(0x87)
		texto("name")
		texto(c.Nombre)
		texto("crc")
		b.Write([]byte{0xc4, 4})
		binary.Write(&b, binary.BigEndian, c.CRC)
		texto("serial")
		texto(c.Serie)
		texto("releaseyear")
		b.Write([]byte{0xcd, byte(c.Anio >> 8), byte(c.Anio)})
		texto("genre")
		texto(c.Genero)
		texto("developer")
		texto(c.Estudio)
		texto("users")
		b.WriteByte(byte(c.Jugadores))
	}
	b.WriteByte(0xc0)
	return b.Bytes()
}

func TestLeerRDB(t *testing.T) {
	quiero := Conocido{Nombre: "Doom (USA)", CRC: 0xCAFE0001, Serie: "SNS-AD-USA", Anio: 1995, Genero: "Shooter", Estudio: "id Software con un nombre bien largo", Jugadores: 1}
	b := rdb(quiero, Conocido{Nombre: "Otro"})
	l, err := leerRDB(b)
	if err != nil || len(l) != 2 || l[0] != quiero {
		t.Fatalf("%v %+v", err, l)
	}
	for n := range len(b) { // cortada en cualquier parte: error o menos juegos, nunca una caída
		leerRDB(b[:n])
	}
	if _, err := leerRDB([]byte("<html>no es una base</html>")); err == nil {
		t.Fatal("aceptó cualquier cosa")
	}
}

func TestReconocer(t *testing.T) {
	k := prepararConocidos([]Conocido{
		{Nombre: "Super Mario World (USA)", CRC: 1, Anio: 1991, Genero: "Platform"},
		{Nombre: "Super Mario World (Europe)", CRC: 2},
		{Nombre: "Super Mario World (USA)[h1]", CRC: 3},
		{Nombre: "Chrono Trigger (Japan)", CRC: 4, Anio: 1995, Genero: "Role playing games", Estudio: "Square"},
		{Nombre: "Chrono Trigger (USA)", CRC: 5},
		{Nombre: "Chrono Trigger (USA) (Beta)", CRC: 6},
		{Nombre: "Skyblazer (USA)"}, {Nombre: "Contra III - The Alien Wars (USA)"},
		{Nombre: "Doremi Fantasy - Milon no Dokidoki Daibouken (Japan)"},
		{Nombre: "Mega Man X (USA)"}, {Nombre: "Pocky & Rocky (USA)"},
		{Nombre: "Agent Under Fire (Europe)", Serie: "DL-DOL-GW7P-EUR"},
		{Nombre: "Suikoden (Europe)", Serie: "SLES-00527"},
	}, []string{"Pocky _ Rocky (USA)", "Super Mario World (USA)", "Chrono Trigger (Japan)"})
	casos := []struct {
		archivo string
		crcs    []uint32
		serie   string
		quiero  string
	}{
		{"cualquier cosa.smc", []uint32{2}, "", "Super Mario World (Europe)"},
		{"retocado.smc", []uint32{3}, "", "Super Mario World (USA)"},
		{"x.smc", []uint32{99, 5}, "", "Chrono Trigger (USA)"},
		{"Chrono Trigger Esp (U) [!].smc", []uint32{99}, "", "Chrono Trigger (USA)"},
		{"Chrono Trigger (J).smc", nil, "", "Chrono Trigger (Japan)"},
		{"Sky Blazer (S) [!].smc", nil, "", "Skyblazer (USA)"},
		{"Contra III - The Alien Wars Restoration.smc", nil, "", "Contra III - The Alien Wars (USA)"},
		{"Doremi Fantasy (S).smc", nil, "", "Doremi Fantasy - Milon no Dokidoki Daibouken (Japan)"},
		{"Mega Man X 3 (U).smc", nil, "", ""}, // otra entrega: no se adivina
		{"Mega Man (U).smc", nil, "", ""},
		{"Rudra's Trearuse - 1.02.smc", nil, "", ""},
		{"juego.iso", nil, claveSerie("GW7P69"), "Agent Under Fire (Europe)"},
		{"juego.cue", nil, claveSerie("SLES_005.27"), "Suikoden (Europe)"},
	}
	for _, c := range casos {
		if r := k.reconocer(c.archivo, c.crcs, c.serie); r != c.quiero {
			t.Errorf("%s: salió «%s», quería «%s»", c.archivo, r, c.quiero)
		}
	}
	// Lo que falta en una edición se toma de otra.
	if d := k.datosDe("Chrono Trigger (USA)"); d.Anio != 1995 || d.Genero != "Rol" || d.Estudio != "Square" {
		t.Errorf("%+v", d)
	}
	for oficial, caja := range map[string]string{"Pocky & Rocky (USA)": "Pocky _ Rocky (USA)", "Chrono Trigger (USA)": "Chrono Trigger (Japan)", "Skyblazer (USA)": ""} {
		if r := k.cajaDe(oficial); r != caja {
			t.Errorf("caja de %s: «%s»", oficial, r)
		}
	}
}

func TestGeneros(t *testing.T) {
	for en, es := range map[string]string{"Role playing games": "Rol", "Action RPG": "Rol", "Race, Driving": "Carreras", "Racing / Driving": "Carreras",
		"Fighting": "Peleas", "Beat'em Up": "Beat 'em up", "Shoot'em Up": "Naves", "Puzzle-Game": "Puzle", "Action": "Acción", "": "", "Data / Pictures": "Otros"} {
		if r := generoEnEspanol(en); r != es {
			t.Errorf("%s: %s", en, r)
		}
	}
}

func TestHuellasYContenido(t *testing.T) {
	dir := t.TempDir()
	ruta := func(n string) string { return filepath.Join(dir, n) }
	cuerpo := strings.Repeat("abcdefgh", 256) // 2 KB
	escribir(t, ruta("a.smc"), strings.Repeat("\x00", 512)+cuerpo)
	snes, _ := buscarConsola("snes")
	h, err := huellasDe(ruta("a.smc"), snes)
	if err != nil || len(h) != 2 || h[0] != crc32.ChecksumIEEE([]byte(cuerpo)) {
		t.Fatalf("cabecera de copiador: %v %x", err, h)
	}
	// Un juego de Nintendo 64 da la misma huella en sus tres formatos.
	n64, _ := buscarConsola("n64")
	escribir(t, ruta("a.z64"), "\x80\x37\x12\x40ABCD")
	escribir(t, ruta("a.v64"), "\x37\x80\x40\x12BADC")
	escribir(t, ruta("a.n64"), "\x40\x12\x37\x80DCBA")
	for _, n := range []string{"a.v64", "a.n64"} {
		x, _ := huellasDe(ruta("a.z64"), n64)
		y, _ := huellasDe(ruta(n), n64)
		if len(y) != 1 || x[0] != y[0] {
			t.Errorf("%s: %x %x", n, x, y)
		}
	}

	con := func(largo int, partes map[int]string) string {
		b := make([]byte, largo)
		for i, p := range partes {
			copy(b[i:], p)
		}
		return string(b)
	}
	escribir(t, ruta("gc.iso"), con(64, map[int]string{0: "GW7P69", 0x1c: "\xc2\x33\x9f\x3d"}))
	escribir(t, ruta("psp.iso"), con(40000, map[int]string{16*2048 + 8: "PSP GAME", 38000: "ULUS-10432|"}))
	escribir(t, ruta("ps1.bin"), con(60000, map[int]string{16*2352 + 32: "PLAYSTATION", 50000: "BOOT = cdrom:\\SLES_005.27;1"}))
	escribir(t, ruta("ps1.cue"), "FILE \"ps1.bin\" BINARY\n  TRACK 01 MODE2/2352\n")
	escribir(t, ruta("ps2.iso"), con(40000, map[int]string{16*2048 + 8: "PLAYSTATION", 38000: "BOOT2 = cdrom0:"}))
	escribir(t, ruta("LEEME.md"), con(600, map[int]string{0: "# Un documento"}))
	escribir(t, ruta("sonic.md"), con(600, map[int]string{0x100: "SEGA MEGA DRIVE"}))
	for archivo, quiero := range map[string][2]string{"gc.iso": {"gc", "GW7P"}, "psp.iso": {"psp", "ULUS10432"}, "ps1.cue": {"psx", "SLES00527"},
		"ps2.iso": {}, "LEEME.md": {}, "sonic.md": {"md", ""}, "ps1.bin": {}} {
		c, _ := consolaDe(ruta(archivo))
		if c.ID != quiero[0] || c.ID != "" && serieDe(ruta(archivo), c) != quiero[1] {
			t.Errorf("%s: %s %s", archivo, c.ID, serieDe(ruta(archivo), c))
		}
	}
}

func TestCompletar(t *testing.T) {
	c, dir := nuevo(t), t.TempDir()
	escribir(t, filepath.Join(dir, "raro.smc"), "doom")
	escribir(t, filepath.Join(dir, "Desconocido.smc"), "nadie")
	c.AgregarCarpeta(dir)
	leer(t, c, 2, 2)

	var foto bytes.Buffer
	png.Encode(&foto, lisa(900, 600))
	caido := true
	pedidas := 0
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		switch {
		case caido:
			w.WriteHeader(503)
		case strings.HasSuffix(r.URL.Path, ".rdb"):
			w.Write(rdb(Conocido{Nombre: "Doom (USA)", CRC: crc32.ChecksumIEEE([]byte("doom")), Anio: 1995, Genero: "Shooter", Jugadores: 1}, Conocido{Nombre: "Otro & más (Spain) (Beta)"}, Conocido{Nombre: "Otro & más (Spain)"}))
		case strings.HasSuffix(r.URL.Path, "/Named_Boxarts/"):
			for _, n := range []string{"Doom (USA)", "Otro _ más (Spain)"} {
				fmt.Fprintf(w, "<a href=\"%s.png\">x</a>\n", url.PathEscape(n))
			}
		default:
			pedidas++
			w.Write(foto.Bytes())
		}
	}))
	defer srv.Close()
	antesB, antesP := servidorBases, servidorPortadas
	servidorBases, servidorPortadas = srv.URL+"/", srv.URL+"/"
	defer func() { servidorBases, servidorPortadas = antesB, antesP }()
	// Que no use la base del RetroArch de este PC.
	falso := filepath.Join(t.TempDir(), "retroarch.exe")
	escribir(t, falso, "")
	c.PonerRetroArch(falso)

	ctx := context.Background()
	if err := c.Completar(ctx, func(Avance) {}); err == nil {
		t.Fatal("sin servidor debería avisar")
	}
	caido = false
	var ultimo Avance
	if err := c.Completar(ctx, func(a Avance) { ultimo.Total = a.Total }); err != nil || ultimo.Total != 2 { // siguen pendientes
		t.Fatalf("%v %+v", err, ultimo)
	}
	l, _ := c.Juegos()
	raro, nadie := l[1], l[0]
	if raro.Titulo != "Doom" || raro.Anio != 1995 || raro.Genero != "Disparos" || raro.Portada == "" || !raro.Reconocido {
		t.Fatalf("%+v", raro)
	}
	if nadie.Reconocido || nadie.Titulo != "Desconocido" || nadie.Portada != "" {
		t.Fatalf("%+v", nadie)
	}
	f, err := os.Open(c.RutaPortada(raro.Portada))
	if err != nil {
		t.Fatal(err)
	}
	cfg, tipo, _ := image.DecodeConfig(f)
	f.Close()
	if tipo != "jpeg" || cfg.Width != 640 || cfg.Height != 426 {
		t.Fatal(tipo, cfg)
	}
	ultimo = Avance{}
	c.Completar(ctx, func(a Avance) { ultimo = a })
	if ultimo.Total != 0 || pedidas != 1 {
		t.Fatal("no debería volver a buscar", ultimo, pedidas)
	}

	// A mano.
	o, err := c.Buscar(ctx, nadie.ID, "MAS otro")
	if err != nil || len(o) != 1 || o[0].Nombre != "Otro & más (Spain)" || !o[0].Portada || o[0].Region != "España" {
		t.Fatalf("%v %+v", err, o)
	}
	if err := c.EsEste(ctx, nadie.ID, o[0].Nombre); err != nil {
		t.Fatal(err)
	}
	l, _ = c.Juegos()
	if !l[0].Reconocido || l[0].Titulo != "Otro & más" || l[0].Portada == "" || !l[0].Espanol {
		t.Fatalf("%+v", l[0])
	}
	// Si se borran las portadas, se piden otra vez, también la elegida a mano.
	os.RemoveAll(filepath.Join(c.carpeta, "portadas"))
	if err := c.Completar(ctx, func(a Avance) { ultimo.Total = a.Total }); err != nil || ultimo.Total != 2 {
		t.Fatalf("%v %+v", err, ultimo)
	}
	for _, j := range l {
		if _, err := os.Stat(c.RutaPortada(j.Portada)); err != nil {
			t.Fatal(err)
		}
	}
	// Si el archivo cambia, se busca de nuevo, salvo que lo haya elegido Martin.
	escribir(t, filepath.Join(dir, "raro.smc"), "otro doom")
	escribir(t, filepath.Join(dir, "Desconocido.smc"), "nadie más")
	leer(t, c, 2, 2)
	if p, n, _ := c.pendientes(); n != 1 || p["snes"][0].id != raro.ID {
		t.Fatalf("%+v", p)
	}
	if err := c.EsEste(ctx, nadie.ID, ""); err != nil { // que lo busque la app
		t.Fatal(err)
	}
	if _, n, _ := c.pendientes(); n != 2 {
		t.Fatal(n)
	}
}

func TestCarpetaDentroDeOtra(t *testing.T) {
	c, dir := nuevo(t), t.TempDir()
	escribir(t, filepath.Join(dir, "a.gba"), "a")
	escribir(t, filepath.Join(dir, "SNES", "b.smc"), "b")
	c.AgregarCarpeta(filepath.Join(dir, "SNES"))
	leer(t, c, 1, 1)
	c.AgregarCarpeta(dir)
	leer(t, c, 1, 2) // b no se repite
}

func lisa(an, al int) image.Image {
	img := image.NewGray(image.Rect(0, 0, an, al))
	for i := range img.Pix {
		img.Pix[i] = 200
	}
	return img
}
