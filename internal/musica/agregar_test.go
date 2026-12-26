package musica

import (
	"bytes"
	"context"
	"errors"
	"image"
	"image/jpeg"
	"os"
	"path/filepath"
	"slices"
	"sync"
	"testing"
	"time"

	"github.com/DrazerCode/Mart-n.exe/internal/biblioteca"
	"github.com/DrazerCode/Mart-n.exe/internal/extraer"
	"github.com/DrazerCode/Mart-n.exe/internal/metadatos"
)

// Reemplaza internet y los programas. Cada video dice qué pasa con él.
type falsoExtractor struct {
	mu     sync.Mutex
	infos  map[string]extraer.Info
	fallas map[string]error
	frenar map[string]chan struct{} // Bajar espera aquí
	bajo   []string
	mp3    []byte
}

func agregadorDePrueba(t *testing.T) (*Servicio, *falsoExtractor) {
	s, _, ficha, _ := servicioDePrueba(t)
	ruta, _ := s.bib.RutaCancion(ficha.Canciones[0].ID)
	mp3, err := os.ReadFile(ruta)
	if err != nil {
		t.Fatal(err)
	}
	// Lo que sale de convertir no trae etiquetas.
	limpio := filepath.Join(t.TempDir(), "limpio.mp3")
	os.WriteFile(limpio, mp3, 0o644)
	if err := metadatos.EscribirSinPortada(limpio, metadatos.Etiquetas{}); err != nil {
		t.Fatal(err)
	}
	mp3, _ = os.ReadFile(limpio)
	f := &falsoExtractor{infos: map[string]extraer.Info{}, fallas: map[string]error{}, frenar: map[string]chan struct{}{}, mp3: mp3}
	var tapa bytes.Buffer
	jpeg.Encode(&tapa, image.NewRGBA(image.Rect(0, 0, 300, 300)), nil)

	a, b, c, d, e, g, h := mirarVideo, mirarArchivo, portadaVideo, bajarVideo, convertirAMP3, prepararTodo, trasAgregar
	trasAgregar = func(*Servicio) {}
	mirarVideo = func(_ context.Context, _, id string) (extraer.Info, error) { return f.infos[id], f.fallas["mirar "+id] }
	mirarArchivo = func(context.Context, string, string) (int64, error) { return 5000, nil }
	portadaVideo = func(context.Context, string) []byte { return tapa.Bytes() }
	bajarVideo = func(ctx context.Context, _, id, dir string, avance func(float64)) (string, error) {
		f.mu.Lock()
		f.bajo = append(f.bajo, id)
		falla, freno := f.fallas[id], f.frenar[id]
		f.mu.Unlock()
		avance(.5)
		if freno != nil {
			select {
			case <-freno:
			case <-ctx.Done():
				return "", ctx.Err()
			}
		}
		return filepath.Join(dir, "audio.m4a"), falla
	}
	convertirAMP3 = func(_ context.Context, _, _, salida string, _ int64, _ func(float64)) error {
		return os.WriteFile(salida, f.mp3, 0o644)
	}
	prepararTodo = func(context.Context, string, func(int64, int64)) error { return nil }
	ctx, cancelar := context.WithCancel(context.Background())
	s.ctx = ctx
	s.bib.PonerArregloAutomatico(false)
	s.iniciarAgregador()
	t.Cleanup(func() {
		cancelar()
		time.Sleep(50 * time.Millisecond)
		mirarVideo, mirarArchivo, portadaVideo, bajarVideo, convertirAMP3, prepararTodo, trasAgregar = a, b, c, d, e, g, h
	})
	return s, f
}

func esperarQue(t *testing.T, que string, f func() bool) {
	t.Helper()
	for fin := time.Now().Add(8 * time.Second); time.Now().Before(fin); time.Sleep(10 * time.Millisecond) {
		if f() {
			return
		}
	}
	t.Fatal("no pasó: " + que)
}

const (
	v1, v2, v3 = "aaaaaaaaaa1", "aaaaaaaaaa2", "aaaaaaaaaa3"
)

func TestColaDeAudio(t *testing.T) {
	s, f := agregadorDePrueba(t)
	f.infos[v1] = extraer.Info{Titulo: "Tema: uno", Artista: "Los Nuevos", Anio: 2020, DuracionMs: 1000}
	f.infos[v2] = extraer.Info{Titulo: "Sin artista", DuracionMs: 1000}
	f.infos[v3] = extraer.Info{Titulo: "Falla", Artista: "X", DuracionMs: 1000}
	f.fallas[v3] = extraer.ErrVideo("el video es privado")
	f.frenar[v1] = make(chan struct{})

	r, err := s.AgregarEnlaces("https://youtu.be/"+v1+"\nhttps://youtu.be/"+v2+" , https://youtu.be/"+v3+" hola https://youtu.be/"+v1, 0)
	if err != nil || r != (ResultadoAgregar{Agregados: 3, EnCola: 1, Malos: 1}) {
		t.Fatalf("%+v %v", r, err)
	}
	ver := func() ColaAudio { c, _ := s.ColaAudio(); return c }
	// Mientras el primero baja, los demás ya se miraron: el segundo pide su artista.
	esperarQue(t, "todos mirados", func() bool {
		c := ver()
		return len(c.Cola) == 3 && c.Cola[1].Estado == biblioteca.AudioRevisar && c.Cola[2].Estado == biblioteca.AudioEspera && len(c.Activos) == 1 && c.Activos[0].Fase == "bajando"
	})
	c := ver()
	if c.Cola[1].Problema != "Falta el artista" || c.Cola[0].Portada == "" {
		t.Errorf("%+v", c.Cola)
	}
	// Se corrige mientras baja: vale lo corregido.
	if err := s.EditarAudio(c.Cola[0].ID, "Tema: uno", "Los Corregidos", "Disco", 0); err != nil {
		t.Error(err)
	}
	close(f.frenar[v1])
	esperarQue(t, "termina el primero y falla el tercero", func() bool { return len(ver().Historial) == 2 })
	c = ver()
	mal, bien := c.Historial[0], c.Historial[1]
	if mal.Estado != biblioteca.AudioError {
		mal, bien = bien, mal
	}
	if mal.Problema != "el video es privado" || mal.Tamano != 0 || bien.Cancion == 0 {
		t.Errorf("%+v %+v", mal, bien)
	}
	ruta, err := s.bib.RutaCancion(bien.Cancion)
	if err != nil || filepath.Base(filepath.Dir(ruta)) != "Disco" || filepath.Base(filepath.Dir(filepath.Dir(ruta))) != "Los Corregidos" {
		t.Errorf("%s %v", ruta, err)
	}
	if st, err := os.Stat(ruta); err != nil || st.Size() != bien.Tamano {
		t.Errorf("tamaño: %d %v", bien.Tamano, err)
	}
	if e, err := metadatos.Leer(ruta); err != nil || e.Titulo != "Tema: uno" || e.Artista != "Los Corregidos" || e.Anio != 2020 || !e.Portada {
		t.Errorf("%+v %v", e, err)
	}
	// Reintentar, ahora sin falla, y completar el que faltaba con una canción que ya existe.
	f.mu.Lock()
	f.fallas[v3] = nil
	f.mu.Unlock()
	s.ReintentarAudio(mal.ID)
	if err := s.EditarAudio(c.Cola[0].ID, "Sin artista", "Alguien", "", 0); err != nil {
		t.Error(err)
	}
	esperarQue(t, "terminan todos", func() bool { c := ver(); return len(c.Cola) == 0 && len(c.Historial) == 3 })
	s.VaciarHistorialAudio()
	if h := ver().Historial; len(h) != 0 {
		t.Errorf("%+v", h)
	}
}

func TestRepetida(t *testing.T) {
	s, f := agregadorDePrueba(t)
	todas, _ := s.bib.TodasLasCanciones()
	f.infos[v1] = extraer.Info{Titulo: todas[0].Titulo, Artista: todas[0].Artista, DuracionMs: 1}
	s.AgregarEnlaces("youtu.be/"+v1, 0)
	esperarQue(t, "avisa que ya está", func() bool {
		c, _ := s.ColaAudio()
		return len(c.Cola) == 1 && c.Cola[0].Problema == "Ya está en tu Colección"
	})
}

func TestPausarYQuitar(t *testing.T) {
	s, f := agregadorDePrueba(t)
	for _, v := range []string{v1, v2, v3} {
		f.infos[v] = extraer.Info{Titulo: v, Artista: "X", DuracionMs: 1000}
	}
	f.frenar[v1], f.frenar[v2] = make(chan struct{}), make(chan struct{})
	s.AgregarEnlaces("youtu.be/"+v1+" youtu.be/"+v2+" youtu.be/"+v3, 0)
	bajando := func(n int) func() bool {
		return func() bool { f.mu.Lock(); defer f.mu.Unlock(); return len(f.bajo) == n }
	}
	esperarQue(t, "baja el primero y mira los demás", func() bool {
		c, _ := s.ColaAudio()
		return bajando(1)() && c.Cola[2].Estado == biblioteca.AudioEspera
	})
	// En pausa, el que está en curso termina y no empieza otro.
	s.PausarCola(true)
	close(f.frenar[v1])
	esperarQue(t, "termina el primero", func() bool { c, _ := s.ColaAudio(); return len(c.Historial) == 1 && len(c.Activos) == 0 })
	time.Sleep(100 * time.Millisecond)
	if !bajando(1)() {
		t.Error("en pausa no debía empezar otro")
	}
	// Quitar el que está bajando lo corta y sigue con el que viene. No queda en el historial.
	s.PausarCola(false)
	esperarQue(t, "baja el segundo", bajando(2))
	c, _ := s.ColaAudio()
	s.QuitarAudio(c.Cola[0].ID)
	esperarQue(t, "sigue el tercero", func() bool {
		c, _ := s.ColaAudio()
		return len(c.Cola) == 0 && len(c.Historial) == 2 && len(c.Activos) == 0
	})
}

// Lo pendiente sigue ahí al volver a abrir, en pausa.
func TestColaAlReabrir(t *testing.T) {
	s, f := agregadorDePrueba(t)
	f.infos[v1] = extraer.Info{Titulo: "T", Artista: "X", DuracionMs: 1000}
	f.frenar[v1] = make(chan struct{})
	s.AgregarEnlaces("youtu.be/"+v1, 0)
	esperarQue(t, "está bajando", func() bool { f.mu.Lock(); defer f.mu.Unlock(); return len(f.bajo) == 1 })
	otro := &Servicio{carpetaDatos: s.carpetaDatos, bib: s.bib, ctx: s.ctx}
	otro.iniciarAgregador()
	c, _ := otro.ColaAudio()
	if len(c.Cola) != 1 || !c.Pausada || c.Cola[0].Estado != biblioteca.AudioEspera {
		t.Errorf("%+v", c)
	}
	// Los videos del PC toman el nombre del archivo.
	if r, err := otro.agregarArchivos([]string{filepath.Join("C:", "x", "Los Uno - Ensayo.mp4")}, 0); err != nil || r.Agregados != 1 {
		t.Error(r, err)
	}
	if err := otro.EditarAudio(999, "x", "", "", 0); !errors.Is(err, biblioteca.ErrSinAudio) {
		t.Error(err)
	}
}

// Al elegir un disco de la lista, la canción nueva cae en ese disco, con sus datos y su portada, y
// conserva su propio artista.
func TestAgregarAUnDisco(t *testing.T) {
	s, f := agregadorDePrueba(t)
	discos, _ := s.bib.Discos()
	i := slices.IndexFunc(discos, func(d biblioteca.Disco) bool { return d.Artista == "Los Prisioneros" })
	d := discos[i]
	f.infos[v1] = extraer.Info{Titulo: "Tema nuevo", DuracionMs: 1000, Anio: 2024}
	s.AgregarEnlaces("youtu.be/"+v1, 0)
	esperarQue(t, "pide el artista", func() bool {
		c, _ := s.ColaAudio()
		return len(c.Cola) == 1 && c.Cola[0].Estado == biblioteca.AudioRevisar
	})
	c, _ := s.ColaAudio()
	if err := s.EditarAudio(c.Cola[0].ID, "Tema nuevo", "Invitada", d.Titulo, d.ID); err != nil {
		t.Fatal(err)
	}
	esperarQue(t, "queda agregado", func() bool { c, _ = s.ColaAudio(); return len(c.Historial) == 1 })
	h := c.Historial[0]
	if h.Estado != biblioteca.AudioListo || h.DiscoID != d.ID || h.Artista != "Invitada" {
		t.Fatalf("%+v", h)
	}
	ruta, _ := s.bib.RutaCancion(h.Cancion)
	datos, err := s.bib.DatosDisco(d.ID)
	if err != nil {
		t.Fatal(err)
	}
	e, _ := metadatos.Leer(ruta)
	if e.Disco != d.Titulo || e.ArtistaDisco != d.Artista || e.Anio != datos.Etiquetas.Anio || e.Genero != d.Genero || e.Pista != 0 || !bytes.Equal(metadatos.LeerPortada(ruta), datos.Portada) {
		t.Errorf("%+v", e)
	}
}

// Lo conseguido para una recomendación lleva sus datos, y la recomendación sale de «Guardados».
func TestAgregarParaUnaRecomendacion(t *testing.T) {
	s, f := agregadorDePrueba(t)
	antes := portadaApple
	portadaApple = func(context.Context, string) []byte { return portadaVideo(context.Background(), "") }
	t.Cleanup(func() { portadaApple = antes })
	dia, semana := periodos(time.Now())
	if err := s.bib.AgregarDescubrimientos([]biblioteca.Descubrimiento{
		{Periodo: dia, Tipo: "cancion", Artista: "Los Ñandúes", Titulo: "Corazón", Disco: "Papel", Anio: 1999},
		{Periodo: semana, Tipo: "disco", Artista: "Otra Banda", Titulo: "Entero", Anio: 2001},
	}); err != nil {
		t.Fatal(err)
	}
	r, _ := s.MusicaNueva()
	cancion, disco := r.Hoy[0], r.Semana[0]
	s.MarcarDescubrimiento(cancion.ID, "guardado")
	s.MarcarDescubrimiento(disco.ID, "guardado")

	f.infos[v1] = extraer.Info{Titulo: "corazon (lo que diga el video)", Artista: "Canal X", Anio: 2020, DuracionMs: 1000}
	if r, err := s.AgregarEnlaces("youtu.be/"+v1, cancion.ID); err != nil || r.Agregados != 1 {
		t.Fatal(r, err)
	}
	// Del disco, dos archivos propios: conservan su título, su número y el original queda donde estaba.
	dir := t.TempDir()
	uno, dos := filepath.Join(dir, "01 Primera.mp3"), filepath.Join(dir, "02 - Segunda.mp3")
	os.WriteFile(uno, f.mp3, 0o644)
	os.WriteFile(dos, f.mp3, 0o644)
	metadatos.Escribir(uno, metadatos.Etiquetas{Titulo: "La primera", Artista: "Mal escrito", Pista: 1, Genero: "Folk"}, nil)
	if r, err := s.agregarArchivos([]string{uno, dos}, disco.ID); err != nil || r.Agregados != 2 {
		t.Fatal(r, err)
	}
	esperarQue(t, "terminan los tres", func() bool { c, _ := s.ColaAudio(); return len(c.Historial) == 3 && len(c.Cola) == 0 })
	c, _ := s.ColaAudio()
	hay := map[string]metadatos.Etiquetas{}
	for _, h := range c.Historial {
		ruta, err := s.bib.RutaCancion(h.Cancion)
		if err != nil {
			t.Fatalf("%+v %v", h, err)
		}
		e, _ := metadatos.Leer(ruta)
		hay[e.Titulo] = e
	}
	if e := hay["Corazón"]; e.Artista != "Los Ñandúes" || e.Disco != "Papel" || e.Anio != 1999 || !e.Portada {
		t.Errorf("%+v", e)
	}
	if e := hay["La primera"]; e.Artista != "Otra Banda" || e.Disco != "Entero" || e.Anio != 2001 || e.Pista != 1 || e.Genero != "Folk" {
		t.Errorf("%+v", e)
	}
	if e := hay["Segunda"]; e.ArtistaDisco != "Otra Banda" {
		t.Errorf("%+v", hay)
	}
	if e, err := metadatos.Leer(uno); err != nil || e.Artista != "Mal escrito" {
		t.Errorf("el original cambió: %+v %v", e, err)
	}
	r, _ = s.MusicaNueva()
	if len(r.Guardados) != 0 || !r.Hoy[0].Tengo || !r.Semana[0].Tengo {
		t.Errorf("%+v", r)
	}
	if _, err := s.agregarArchivos([]string{uno}, 999); err == nil {
		t.Error("esa recomendación no existe")
	}
}
