package biblioteca

import (
	"os"
	"path/filepath"
	"testing"

	"github.com/DrazerCode/Mart-n.exe/internal/metadatos"
)

func TestArreglarNombres(t *testing.T) {
	b := abrir(t)
	carpeta := t.TempDir()
	mp3, err := os.ReadFile("testdata/musica/Sueltas/sin etiquetas.mp3")
	if err != nil {
		t.Fatal(err)
	}
	for _, n := range []string{"Los Inventados - Uno.mp3", "los inventados - Dos.mp3", "Otra Banda - Tres.mp3", "Sin guion.mp3", "04 - Cuatro.mp3"} {
		if err := os.WriteFile(filepath.Join(carpeta, n), mp3, 0o644); err != nil {
			t.Fatal(err)
		}
	}
	// Con otro título en las etiquetas, el nombre del archivo no manda.
	editada := filepath.Join(carpeta, "Alguien - Cinco.mp3")
	os.WriteFile(editada, mp3, 0o644)
	if err := metadatos.Escribir(editada, metadatos.Etiquetas{Titulo: "Puesto a mano"}, nil); err != nil {
		t.Fatal(err)
	}
	if _, err := b.AgregarCarpeta(carpeta); err != nil {
		t.Fatal(err)
	}
	if _, err := b.Leer(nil); err != nil {
		t.Fatal(err)
	}

	n, _, err := b.ArreglarNombres()
	if err != nil || n != 3 {
		t.Fatalf("cambiadas: %d %v, se esperaban 3", n, err)
	}
	quien := func() map[string]string {
		m := map[string]string{}
		todas, _ := b.TodasLasCanciones()
		for _, c := range todas {
			m[c.Titulo] = c.Artista
		}
		return m
	}
	if m := quien(); m["Uno"] == "" || m["Uno"] != m["Dos"] || m["Tres"] != "Otra Banda" || m["Puesto a mano"] != "" || m["Sin guion"] != "" {
		t.Fatalf("artistas: %v", m)
	}
	if e, _ := metadatos.Leer(filepath.Join(carpeta, "Otra Banda - Tres.mp3")); e.Artista != "Otra Banda" || e.Titulo != "Tres" {
		t.Fatalf("no quedó en el archivo: %+v", e)
	}
	if n, _, _ := b.ArreglarNombres(); n != 0 {
		t.Fatalf("otra vuelta cambió %d", n)
	}

	// Deshacer lo devuelve, y no se vuelve a hacer.
	r, _ := b.Arreglos()
	if len(r.Arreglados) != 2 {
		t.Fatalf("un arreglo por artista: %+v", r.Arreglados)
	}
	for _, a := range r.Arreglados {
		if _, err := b.DeshacerArreglo(a.ID); err != nil {
			t.Fatal(err)
		}
	}
	if m := quien(); m["Otra Banda - Tres"] != "" || m["Tres"] != "" || len(m) != 6 {
		t.Fatalf("al deshacer: %v", m)
	}
	if n, _, _ := b.ArreglarNombres(); n != 0 {
		t.Fatalf("rehízo lo que se deshizo: %d", n)
	}
}
