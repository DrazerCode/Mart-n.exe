package biblioteca

import (
	"os"
	"path/filepath"
	"testing"

	"github.com/DrazerCode/Mart-n.exe/internal/metadatos"
)

func TestAplicarPatron(t *testing.T) {
	e := metadatos.Etiquetas{Titulo: "Luz: de calle?", ArtistaDisco: "Marea Lenta", Disco: "Hilo de cobre", Anio: 2023, Pista: 3}
	casos := map[string]string{
		PatronPorDefecto: filepath.Join("Marea Lenta", "Hilo de cobre", "03 Luz_ de calle_.mp3"),
		"{artista}/{año} - {disco}/{nº} - {título}": filepath.Join("Marea Lenta", "2023 - Hilo de cobre", "03 - Luz_ de calle_.mp3"),
	}
	for patron, esperado := range casos {
		if got := AplicarPatron(patron, e, "track03.MP3", "Descargas"); got != esperado {
			t.Errorf("%s: %q, se esperaba %q", patron, got, esperado)
		}
	}
	// Sin año ni pista: los separadores sobrantes se limpian. Dos CD: 2-01.
	vacio := metadatos.Etiquetas{Titulo: "Algo"}
	if got := AplicarPatron("{artista}/{año} - {disco}/{nº} - {título}", vacio, "x.mp3", "Sueltas"); got != filepath.Join("Artista desconocido", "Sueltas", "Algo.mp3") {
		t.Errorf("vacío: %q", got)
	}
	dos := metadatos.Etiquetas{Titulo: "B", Disco: "D", Artista: "A", Pista: 1, NumDisco: 2, TotalDiscos: 2}
	if got := AplicarPatron(PatronPorDefecto, dos, "b.flac", ""); got != filepath.Join("A", "D", "2-01 B.flac") {
		t.Errorf("dos CD: %q", got)
	}
}

func TestRenombrarDisco(t *testing.T) {
	b := abrir(t)
	raiz := copiarMusica(t)
	b.AgregarCarpeta(raiz)
	b.Leer(nil)
	d := discoDe(t, b, "Los Prisioneros")
	canciones, _ := b.Canciones(d.ID)
	b.RegistrarEscucha(canciones[0].ID)

	plan, err := b.PlanRenombrar(d.ID, PatronPorDefecto)
	if err != nil || len(plan) != 2 || plan[0].Igual {
		t.Fatalf("plan: %+v %v", plan, err)
	}
	if _, err := os.Stat(filepath.Join(raiz, plan[0].Antes)); err != nil {
		t.Fatalf("el plan no partió de la ruta real: %v", err)
	}
	res, err := b.Renombrar(d.ID, PatronPorDefecto)
	if err != nil || res.Movidas != 2 || len(res.Errores) != 0 {
		t.Fatalf("renombrar: %+v %v", res, err)
	}
	for _, r := range plan {
		if _, err := os.Stat(filepath.Join(raiz, r.Despues)); err != nil {
			t.Errorf("no quedó en %s", r.Despues)
		}
	}
	if _, err := os.Stat(filepath.Join(raiz, plan[0].Antes)); !os.IsNotExist(err) {
		t.Error("el archivo viejo debería haberse movido")
	}
	despues, _ := b.Canciones(d.ID)
	if len(despues) != 2 || despues[0].ID != canciones[0].ID || despues[0].Escuchas != 1 {
		t.Errorf("la canción debería conservar id y escuchas: %+v", despues)
	}
	ruta, _ := b.RutaCancion(despues[0].ID)
	if _, err := os.Stat(ruta); err != nil {
		t.Errorf("RutaCancion apunta a un archivo que no existe: %s", ruta)
	}
	// Con otro patrón, la carpeta vieja queda vacía y se borra (la de Los Prisioneros no).
	if res, _ := b.Renombrar(d.ID, "{artista}/{año} - {disco}/{nº} - {título}"); res.Movidas != 2 {
		t.Fatalf("segundo patrón: %+v", res)
	}
	if _, err := os.Stat(filepath.Join(raiz, "Los Prisioneros", "La Voz de los 80")); !os.IsNotExist(err) {
		t.Error("la carpeta vieja vacía debería haberse borrado")
	}
	if _, err := os.Stat(filepath.Join(raiz, "Los Prisioneros")); err != nil {
		t.Error("la carpeta del artista sigue en uso")
	}
	// Una segunda pasada no tiene nada que hacer, y la lectura no ve cambios.
	plan, _ = b.PlanRenombrar(d.ID, "{artista}/{año} - {disco}/{nº} - {título}")
	if !plan[0].Igual || !plan[1].Igual {
		t.Errorf("segunda pasada: %+v", plan)
	}
	r, _ := b.Leer(nil)
	if r.Nuevas+r.Borradas+r.Actualizadas != 0 {
		t.Errorf("la lectura después de renombrar encontró cambios: %+v", r)
	}
}
