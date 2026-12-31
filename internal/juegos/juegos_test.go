package juegos

import (
	"os"
	"path/filepath"
	"testing"
	"time"
)

func TestLeerNombre(t *testing.T) {
	casos := map[string]Nombre{
		"Super Metroid (JU) (M2) [!].smc":                             {Titulo: "Super Metroid", Region: "Japón y Estados Unidos"},
		"Legend of Zelda, The - A Link to the Past (U) [!].smc":       {Titulo: "The Legend of Zelda: A Link to the Past", Orden: "Legend of Zelda: A Link to the Past", Region: "Estados Unidos"},
		"Lion King, The (U) [!].smc":                                  {Titulo: "The Lion King", Orden: "Lion King", Region: "Estados Unidos"},
		"Simpsons, The - Krusty's Super Fun House (U) (V1.1) [!].smc": {Titulo: "The Simpsons: Krusty's Super Fun House", Orden: "Simpsons: Krusty's Super Fun House", Region: "Estados Unidos", Version: "1.1"},
		"Chrono Trigger Esp (U) [!].smc":                              {Titulo: "Chrono Trigger", Region: "Estados Unidos", Espanol: true},
		"Terranigma NTSC.sfc":                                         {Titulo: "Terranigma"},
		"Rudra's Trearuse - 1.02.smc":                                 {Titulo: "Rudra's Trearuse", Version: "1.02"},
		"Joe & Mac 2 - Lost in the Tropics (U) [!].smc":               {Titulo: "Joe & Mac 2: Lost in the Tropics", Region: "Estados Unidos"},
		"Pop'n TwinBee (NTSC).smc":                                    {Titulo: "Pop'n TwinBee"},
		"Secret of Mana (S) [!].smc":                                  {Titulo: "Secret of Mana", Region: "España", Espanol: true},
		"Star Fox (USA) (Rev 2).sfc":                                  {Titulo: "Star Fox", Region: "Estados Unidos", Version: "2"},
		"B.O.B. (U) [!].smc":                                          {Titulo: "B.O.B.", Region: "Estados Unidos"},
		"Doom [T+Spa].smc":                                            {Titulo: "Doom", Espanol: true},
		"Mario Kart (USA, Europe) (En,Fr,Es).sfc":                     {Titulo: "Mario Kart", Region: "Estados Unidos y Europa", Espanol: true},
		"(U) [!].smc":                                                 {Titulo: "(U) [!]", Region: "Estados Unidos"},
	}
	for archivo, quiero := range casos {
		if quiero.Orden == "" {
			quiero.Orden = quiero.Titulo
		}
		if n := LeerNombre(archivo); n != quiero {
			t.Errorf("%s:\n  salió  %+v\n  quería %+v", archivo, n, quiero)
		}
	}
}

func escribir(t *testing.T, ruta, contenido string) {
	t.Helper()
	if err := os.MkdirAll(filepath.Dir(ruta), 0o755); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(ruta, []byte(contenido), 0o644); err != nil {
		t.Fatal(err)
	}
}

func nuevo(t *testing.T) *Catalogo {
	t.Helper()
	c, err := Abrir(t.TempDir())
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { c.Cerrar() })
	return c
}

func leer(t *testing.T, c *Catalogo, cambios, total int) []Juego {
	t.Helper()
	n, err := c.Leer()
	if err != nil {
		t.Fatal(err)
	}
	l, err := c.Juegos()
	if err != nil {
		t.Fatal(err)
	}
	if n != cambios || len(l) != total {
		t.Fatalf("cambios %d (quería %d), juegos %d (quería %d)", n, cambios, len(l), total)
	}
	return l
}

func TestLeerCarpeta(t *testing.T) {
	c, dir := nuevo(t), t.TempDir()
	escribir(t, filepath.Join(dir, "Doom (U) [!].smc"), "doom")
	escribir(t, filepath.Join(dir, "rpg", "Terranigma NTSC.SFC"), "terranigma")
	escribir(t, filepath.Join(dir, "leeme.txt"), "no es un juego")
	if err := c.AgregarCarpeta(dir); err != nil {
		t.Fatal(err)
	}
	if err := c.AgregarCarpeta(dir); err != ErrCarpetaRepetida {
		t.Fatalf("repetida: %v", err)
	}
	l := leer(t, c, 2, 2)
	leer(t, c, 0, 2) // sin cambios
	if l[0].Titulo != "Doom" || l[0].Consola != "snes" || !l[0].Disponible {
		t.Fatalf("%+v", l[0])
	}

	// Lo jugado y la marca siguen al juego si su archivo cambia de carpeta.
	doom := l[0].ID
	c.PonerFavorito(doom, true)
	s, _ := c.EmpezarSesion(doom)
	c.SumarTiempo(s, 30*time.Second)
	c.SumarTiempo(s, 12*time.Second)
	os.MkdirAll(filepath.Join(dir, "accion"), 0o755)
	if err := os.Rename(filepath.Join(dir, "Doom (U) [!].smc"), filepath.Join(dir, "accion", "Doom (U) [!].smc")); err != nil {
		t.Fatal(err)
	}
	l = leer(t, c, 2, 2) // salió de un lado y apareció en otro
	if l[0].ID != doom || !l[0].Favorito || l[0].Veces != 1 || l[0].Segundos != 42 || l[0].UltimaVez == 0 {
		t.Fatalf("se perdió lo jugado: %+v", l[0])
	}
	if ruta, consola, err := c.Archivo(doom); err != nil || consola.ID != "snes" || filepath.Base(filepath.Dir(ruta)) != "accion" {
		t.Fatalf("%s %v %v", ruta, consola, err)
	}

	// Una sesión que no llegó a abrir no cuenta.
	s, _ = c.EmpezarSesion(doom)
	c.BorrarSesion(s)

	// Quitar la carpeta y volver a agregarla conserva lo jugado.
	carpetas, _ := c.Carpetas()
	c.QuitarCarpeta(carpetas[0].ID)
	leer(t, c, 0, 0)
	if err := c.AgregarCarpeta(dir); err != nil {
		t.Fatal(err)
	}
	if l = leer(t, c, 0, 2); l[0].Segundos != 42 || l[0].Veces != 1 {
		t.Fatalf("%+v", l[0])
	}
}

// La base de la 0.11.10 se actualiza sin perder lo jugado.
func TestActualizarLaBase(t *testing.T) {
	datos, dir := t.TempDir(), t.TempDir()
	escribir(t, filepath.Join(dir, "Doom (U).smc"), "doom")
	todas := migraciones
	migraciones = todas[:1]
	c, err := Abrir(datos)
	migraciones = todas
	if err != nil {
		t.Fatal(err)
	}
	if _, err := c.bd.Exec(`INSERT INTO carpetas (id, ruta) VALUES (1, ?);
		INSERT INTO juegos (id, carpeta_id, consola, archivo, tamano, agregado, favorito) VALUES (7, 1, 'snes', 'Doom (U).smc', 4, 1, 1);
		INSERT INTO sesiones (juego_id, inicio, segundos) VALUES (7, 100, 60)`, dir); err != nil {
		t.Fatal(err)
	}
	c.Cerrar()
	if c, err = Abrir(datos); err != nil {
		t.Fatal(err)
	}
	defer c.Cerrar()
	if l := leer(t, c, 0, 1); l[0].ID != 7 || !l[0].Favorito || l[0].Segundos != 60 || l[0].Reconocido {
		t.Fatalf("%+v", l[0])
	}
	if _, n, _ := c.pendientes(); n != 1 {
		t.Fatal(n)
	}
}

func TestCarpetaDesconectada(t *testing.T) {
	c, dir := nuevo(t), filepath.Join(t.TempDir(), "usb")
	escribir(t, filepath.Join(dir, "Doom (U).smc"), "doom")
	c.AgregarCarpeta(dir)
	l := leer(t, c, 1, 1)
	if err := os.Rename(dir, dir+"-fuera"); err != nil {
		t.Fatal(err)
	}
	if l = leer(t, c, 0, 1); l[0].Disponible { // sigue en el catálogo, pero no se puede jugar
		t.Fatal("dice disponible")
	}
	if _, _, err := c.Archivo(l[0].ID); err != ErrNoEsta {
		t.Fatal(err)
	}
}

func TestEmulador(t *testing.T) {
	c, dir := nuevo(t), t.TempDir()
	snes, _ := buscarConsola("snes")
	exe := filepath.Join(dir, "retroarch.exe")
	escribir(t, exe, "")
	c.PonerRetroArch(exe)
	if e := c.Emulador(snes); e.Falta != "nucleo" || e.Ruta != exe {
		t.Fatalf("%+v", e)
	}
	// Los núcleos pueden estar donde diga la configuración.
	bsnes := filepath.Join(dir, "cores", "bsnes_libretro"+extensionNucleo())
	escribir(t, bsnes, "")
	if e := c.Emulador(snes); e.Falta != "" || e.Nucleo != bsnes {
		t.Fatalf("%+v", e)
	}
	cfg := filepath.Join(dir, "retroarch.cfg")
	escribir(t, cfg, "video_vsync = \"true\"\nlibretro_directory = \":\\otros\"\n")
	if r := carpetaConfigurada(cfg, dir); r != filepath.Join(dir, "otros") {
		t.Fatal(r)
	}
	// El preferido (Snes9x) gana aunque haya otro.
	snes9x := filepath.Join(dir, "cores", "snes9x_libretro"+extensionNucleo())
	escribir(t, snes9x, "")
	e := c.Emulador(snes)
	if e.Nucleo != snes9x {
		t.Fatalf("%+v", e)
	}
	if o := e.Orden("juego.smc"); len(o.Args) != 5 || o.Args[4] != "juego.smc" || o.Dir != dir {
		t.Fatalf("%v", o.Args)
	}
}
