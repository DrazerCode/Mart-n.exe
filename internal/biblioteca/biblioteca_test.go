package biblioteca

import (
	"encoding/json"
	"io"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"
)

// copiarMusica copia testdata/musica a una carpeta temporal (las pruebas la modifican).
func copiarMusica(t *testing.T) string {
	t.Helper()
	destino := filepath.Join(t.TempDir(), "musica")
	err := filepath.Walk("testdata/musica", func(ruta string, info os.FileInfo, err error) error {
		if err != nil {
			return err
		}
		rel, _ := filepath.Rel("testdata/musica", ruta)
		d := filepath.Join(destino, rel)
		if info.IsDir() {
			return os.MkdirAll(d, 0o755)
		}
		origen, err := os.Open(ruta)
		if err != nil {
			return err
		}
		defer origen.Close()
		f, err := os.Create(d)
		if err != nil {
			return err
		}
		defer f.Close()
		_, err = io.Copy(f, origen)
		return err
	})
	if err != nil {
		t.Fatal(err)
	}
	return destino
}

func abrir(t *testing.T) *Biblioteca {
	t.Helper()
	b, err := Abrir(t.TempDir())
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { b.Cerrar() })
	return b
}

func TestLecturaCompleta(t *testing.T) {
	b := abrir(t)
	carpeta := copiarMusica(t)
	if _, err := b.AgregarCarpeta(carpeta); err != nil {
		t.Fatal(err)
	}
	if _, err := b.AgregarCarpeta(carpeta); err != ErrCarpetaRepetida {
		t.Errorf("agregar dos veces la misma carpeta: se esperaba ErrCarpetaRepetida, llegó %v", err)
	}

	res, err := b.Leer(nil)
	if err != nil {
		t.Fatal(err)
	}
	if res.Nuevas != 5 {
		t.Fatalf("se esperaban 5 canciones nuevas, hubo %d", res.Nuevas)
	}

	r, _ := b.Resumen()
	if r.Canciones != 5 || r.Discos != 3 || r.Artistas != 3 {
		t.Errorf("resumen = %+v; se esperaban 5 canciones, 3 discos, 3 artistas", r)
	}

	discos, _ := b.Discos()
	var prisioneros *Disco
	for i := range discos {
		if discos[i].Artista == "Los Prisioneros" {
			prisioneros = &discos[i]
		}
	}
	if prisioneros == nil {
		t.Fatal("no está el disco de Los Prisioneros")
	}
	if prisioneros.Anio != 1984 || prisioneros.Genero != "Rock" || prisioneros.Canciones != 2 {
		t.Errorf("disco mal leído: %+v", prisioneros)
	}
	if prisioneros.Portada == "" || prisioneros.Color == "" {
		t.Errorf("el disco debería tener portada y color: %+v", prisioneros)
	}
	for _, lado := range tamanosPortada {
		if _, err := os.Stat(b.RutaPortada(prisioneros.Portada, lado)); err != nil {
			t.Errorf("falta la miniatura de %d px", lado)
		}
	}

	canciones, _ := b.Canciones(prisioneros.ID)
	if len(canciones) != 2 || canciones[0].Titulo != "Canción 1" || canciones[1].Pista != 2 {
		t.Errorf("canciones mal ordenadas o leídas: %+v", canciones)
	}
	ruta, err := b.RutaCancion(canciones[0].ID)
	if err != nil || filepath.Base(ruta) != "01.mp3" {
		t.Errorf("RutaCancion = %q, %v", ruta, err)
	}
}

func TestSinEtiquetasUsaNombres(t *testing.T) {
	f := leerFicha("testdata/musica/Sueltas/sin etiquetas.mp3")
	if f.titulo != "sin etiquetas" || f.album != sinDisco || f.artistaDisco != "Artista desconocido" {
		t.Errorf("ficha = %+v", f)
	}
}

func TestDuraciones(t *testing.T) {
	casos := map[string]int64{ // milisegundos según ffprobe
		"Los Prisioneros/La Voz de los 80/01.mp3": 2037, // con cabecera Xing/Info
		"Banda B/Sin Xing/01.mp3":                 3030, // tasa fija, sin cabecera
		"Banda B/Sin Xing/02.flac":                4000,
		"Sueltas/sin etiquetas.mp3":               1044,
	}
	for archivo, esperada := range casos {
		d := leerFicha(filepath.Join("testdata/musica", archivo)).duracionMs
		if d < esperada-80 || d > esperada+80 { // tolerancia: ±80 ms
			t.Errorf("%s: duración %d ms, se esperaba ~%d", archivo, d, esperada)
		}
	}
}

func TestLecturaIncremental(t *testing.T) {
	b := abrir(t)
	carpeta := copiarMusica(t)
	b.AgregarCarpeta(carpeta)
	b.Leer(nil)

	// Sin cambios: no se abre ningún archivo.
	res, _ := b.Leer(nil)
	if res.Nuevas+res.Actualizadas+res.Borradas != 0 || res.SinCambios != 5 {
		t.Errorf("segunda lectura debería no cambiar nada: %+v", res)
	}

	// Borrar un archivo y agregar otro.
	os.Remove(filepath.Join(carpeta, "Sueltas", "sin etiquetas.mp3"))
	datos, _ := os.ReadFile(filepath.Join(carpeta, "Banda B", "Sin Xing", "01.mp3"))
	os.WriteFile(filepath.Join(carpeta, "Banda B", "Sin Xing", "03 copia.mp3"), datos, 0o644)
	res, _ = b.Leer(nil)
	if res.Nuevas != 1 || res.Borradas != 1 {
		t.Errorf("se esperaba 1 nueva y 1 borrada: %+v", res)
	}
	r, _ := b.Resumen()
	if r.Discos != 2 { // el disco "Sueltas" quedó vacío y se borra
		t.Errorf("se esperaban 2 discos, hay %d", r.Discos)
	}
}

func TestCarpetaDesconectadaConservaCanciones(t *testing.T) {
	b := abrir(t)
	carpeta := copiarMusica(t)
	b.AgregarCarpeta(carpeta)
	b.Leer(nil)

	// Simula sacar el USB: la carpeta desaparece.
	os.Rename(carpeta, carpeta+"-fuera")
	res, _ := b.Leer(nil)
	if res.Desconectadas != 1 || res.Borradas != 0 {
		t.Errorf("con la unidad fuera no se debe borrar nada: %+v", res)
	}
	if r, _ := b.Resumen(); r.Canciones != 5 {
		t.Errorf("las canciones deben seguir en la colección: %+v", r)
	}
	carpetas, _ := b.Carpetas()
	if carpetas[0].Conectada {
		t.Error("la carpeta debería figurar como no conectada")
	}
}

func TestQuitarCarpeta(t *testing.T) {
	b := abrir(t)
	id, _ := b.AgregarCarpeta(copiarMusica(t))
	b.Leer(nil)
	if err := b.QuitarCarpeta(id); err != nil {
		t.Fatal(err)
	}
	if r, _ := b.Resumen(); r != (Resumen{}) {
		t.Errorf("tras quitar la carpeta la colección debería quedar vacía: %+v", r)
	}
}

func TestEscuchas(t *testing.T) {
	b := abrir(t)
	b.AgregarCarpeta(copiarMusica(t))
	b.Leer(nil)
	discos, _ := b.Discos()
	canciones, _ := b.Canciones(discos[0].ID)
	b.RegistrarEscucha(canciones[0].ID)
	b.RegistrarEscucha(canciones[0].ID)
	canciones, _ = b.Canciones(discos[0].ID)
	if canciones[0].Escuchas != 2 {
		t.Errorf("escuchas = %d, se esperaban 2", canciones[0].Escuchas)
	}
}

func TestNombreOrden(t *testing.T) {
	casos := map[string]string{"The Beatles": "Beatles, The", "Los Prisioneros": "Prisioneros, Los", "Blink-182": "Blink-182"}
	for nombre, esperado := range casos {
		if got := nombreOrden(nombre); got != esperado {
			t.Errorf("nombreOrden(%q) = %q", nombre, got)
		}
	}
}

// TestVelocidad mide la lectura de una carpeta real. Solo corre si se indica la carpeta:
//
//	MARTIN_CARPETA_PRUEBA="D:\Música" go test -run Velocidad -v ./internal/biblioteca/
func TestVelocidad(t *testing.T) {
	carpeta := os.Getenv("MARTIN_CARPETA_PRUEBA")
	if carpeta == "" {
		t.Skip("define MARTIN_CARPETA_PRUEBA para medir con tu música")
	}
	b := abrir(t)
	b.AgregarCarpeta(carpeta)
	res, err := b.Leer(nil)
	if err != nil {
		t.Fatal(err)
	}
	r, _ := b.Resumen()
	t.Logf("primera lectura: %d canciones, %d discos en %.2f s", r.Canciones, r.Discos, res.Segundos)
	res, _ = b.Leer(nil)
	t.Logf("segunda lectura (sin cambios): %.3f s", res.Segundos)
}

// Sin música, las listas llegan vacías a la interfaz, no como null (ahí fallaban la
// Colección y Ajustes de una app recién instalada).
func TestColeccionVacia(t *testing.T) {
	b := abrir(t)
	carpetas, _ := b.Carpetas()
	discos, _ := b.Discos()
	todas, _ := b.TodasLasCanciones()
	canciones, _ := b.Canciones(1)
	inicio, err := b.Inicio(time.Now())
	if err != nil {
		t.Fatal(err)
	}
	for nombre, v := range map[string]any{"carpetas": carpetas, "discos": discos, "todas": todas, "canciones": canciones, "inicio": inicio} {
		if j, _ := json.Marshal(v); strings.Contains(string(j), "null") {
			t.Errorf("%s llega con null: %s", nombre, j)
		}
	}
}

func TestBuscarYTodas(t *testing.T) {
	b := abrir(t)
	if _, err := b.AgregarCarpeta(copiarMusica(t)); err != nil {
		t.Fatal(err)
	}
	if _, err := b.Leer(func(Progreso) {}); err != nil {
		t.Fatal(err)
	}
	ids, err := b.BuscarDiscos("voz de los")
	if err != nil || len(ids) != 1 {
		t.Fatalf("buscar por disco: %v %v", ids, err)
	}
	ids, _ = b.BuscarDiscos("100%")
	if len(ids) != 0 {
		t.Fatalf("el %% debe buscarse literal: %v", ids)
	}
	if _, err := b.bd.Exec(`UPDATE discos SET titulo = 'Último Ñandú' WHERE titulo LIKE 'La Voz%'`); err != nil {
		t.Fatal(err)
	}
	for _, q := range []string{"último", "ULTIMO", "ñandú", " nandu "} {
		if ids, _ := b.BuscarDiscos(q); len(ids) != 1 {
			t.Errorf("«%s» debe encontrar «Último Ñandú»: %v", q, ids)
		}
	}
	todas, err := b.TodasLasCanciones()
	if err != nil || len(todas) != 5 || todas[0].Disco == "" {
		t.Fatalf("todas: %d %v", len(todas), err)
	}
	discos, _ := b.Discos()
	for _, d := range discos {
		if d.DuracionMs <= 0 || d.ArtistaOrden == "" {
			t.Fatalf("disco sin duración u orden: %+v", d)
		}
	}
}

func TestLoMasEscuchado(t *testing.T) {
	b := abrir(t)
	if _, err := b.AgregarCarpeta(copiarMusica(t)); err != nil {
		t.Fatal(err)
	}
	if _, err := b.Leer(nil); err != nil {
		t.Fatal(err)
	}
	if r, err := b.LoMasEscuchado(0, 1000); err != nil || r.Primera != 0 || r.Escuchas != 0 || r.Canciones == nil || r.Artistas == nil || r.Discos == nil {
		t.Fatalf("sin escuchas: %+v %v", r, err)
	}
	todas, _ := b.TodasLasCanciones()
	a, c := todas[0], todas[len(todas)-1]
	b.bd.Exec(`UPDATE canciones SET artista = CASE id WHEN ? THEN 'Uno' WHEN ? THEN 'UNO' ELSE artista END`, a.ID, todas[1].ID)
	b.bd.Exec(`UPDATE canciones SET artista = 'Artista desconocido' WHERE id = ?`, c.ID)
	b.bd.Exec(`UPDATE discos SET titulo = 'Sin disco' WHERE id = ?`, c.DiscoID)
	for _, e := range [][2]int64{{a.ID, 50}, {a.ID, 100}, {a.ID, 150}, {todas[1].ID, 199}, {c.ID, 120}, {c.ID, 200}} {
		b.bd.Exec(`INSERT INTO escuchas (cancion_id, fecha) VALUES (?, ?)`, e[0], e[1])
	}
	r, err := b.LoMasEscuchado(100, 200) // el 100 entra y el 200 no
	if err != nil || r.Escuchas != 4 || r.Primera != 50 {
		t.Fatalf("período: %+v %v", r, err)
	}
	if len(r.Canciones) != 3 || r.Canciones[0].ID != a.ID || r.Canciones[0].Veces != 2 || r.Canciones[1].ID != todas[1].ID {
		t.Errorf("canciones: %+v", r.Canciones)
	}
	if len(r.Artistas) != 1 || r.Artistas[0].Veces != 3 {
		t.Errorf("artistas: el mismo sin importar mayúsculas, y sin el desconocido: %+v", r.Artistas)
	}
	total := 0
	for _, d := range r.Discos {
		if d.ID == c.DiscoID {
			t.Errorf("«Sin disco» no es un disco: %+v", d)
		}
		total += d.Veces
	}
	if total == 0 || r.Discos[0].Veces < 2 {
		t.Errorf("discos: %+v", r.Discos)
	}
}

func TestInicio(t *testing.T) {
	b := abrir(t)
	if _, err := b.AgregarCarpeta(copiarMusica(t)); err != nil {
		t.Fatal(err)
	}
	if _, err := b.Leer(func(Progreso) {}); err != nil {
		t.Fatal(err)
	}
	ahora := time.Now()
	vacio, err := b.Inicio(ahora)
	if err != nil || vacio.UltimaCancion != 0 || len(vacio.Recientes) != 0 || len(vacio.Agregados) == 0 {
		t.Fatalf("inicio sin escuchas: %+v %v", vacio, err)
	}
	todas, _ := b.TodasLasCanciones()
	a, c := todas[0], todas[len(todas)-1]
	escuchar := func(id int64, haceHoras int) {
		if _, err := b.bd.Exec(`INSERT INTO escuchas (cancion_id, fecha) VALUES (?, ?)`, id,
			ahora.Add(-time.Duration(haceHoras)*time.Hour).Unix()); err != nil {
			t.Fatal(err)
		}
	}
	escuchar(a.ID, 5)
	escuchar(a.ID, 4)
	escuchar(a.ID, 3)
	escuchar(c.ID, 1)
	escuchar(c.ID, 24*40) // fuera del mes: no cuenta en «más escuchadas» ni en la semana
	r, err := b.Inicio(ahora)
	if err != nil {
		t.Fatal(err)
	}
	if r.UltimaCancion != c.ID || r.UltimoDisco != c.DiscoID {
		t.Fatalf("última: %d/%d, se esperaba %d/%d", r.UltimaCancion, r.UltimoDisco, c.ID, c.DiscoID)
	}
	if len(r.MasEscuchadas) != 2 || r.MasEscuchadas[0].ID != a.ID || r.MasEscuchadas[0].Veces != 3 || r.MasEscuchadas[1].Veces != 1 {
		t.Fatalf("más escuchadas: %+v", r.MasEscuchadas)
	}
	if want := (3*a.DuracionMs + c.DuracionMs) / 1000; r.SegundosSemana < want-1 || r.SegundosSemana > want+1 {
		t.Fatalf("segundos semana: %d, se esperaba %d", r.SegundosSemana, want)
	}
	if r.Recientes[0].ID != c.DiscoID {
		t.Fatalf("recientes: %+v", r.Recientes)
	}
	h, err := b.Historial(3)
	if err != nil || len(h) != 3 || h[0].ID != c.ID || h[1].ID != a.ID || h[0].Fecha < h[1].Fecha || h[0].Disco == "" {
		t.Fatalf("historial: %+v %v", h, err)
	}
	if a.DiscoID != c.DiscoID && r.ArtistaSemana == "" {
		t.Fatalf("falta artista de la semana")
	}
	// Un recopilatorio no cuenta como artista: «Esta semana sonó mucho Varios artistas».
	if _, err := b.bd.Exec(`UPDATE artistas SET nombre = 'varios Artistas' WHERE nombre = ?`, r.ArtistaSemana); err != nil {
		t.Fatal(err)
	}
	if r, err := b.Inicio(ahora); err != nil || strings.EqualFold(r.ArtistaSemana, "varios artistas") {
		t.Fatalf("artista de la semana: %q %v", r.ArtistaSemana, err)
	}
}
