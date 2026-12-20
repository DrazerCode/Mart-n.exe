package descubrir

import (
	"context"
	"os"
	"testing"
	"time"

	"github.com/DrazerCode/Mart-n.exe/internal/metadatos"
)

// Prueba contra los servicios reales: solo con DESCUBRIR_VIVO=1.
func TestVivo(t *testing.T) {
	if os.Getenv("DESCUBRIR_VIVO") == "" {
		t.Skip("DESCUBRIR_VIVO=1 para probar en vivo")
	}
	ctx, fin := context.WithTimeout(context.Background(), 3*time.Minute)
	defer fin()
	var gustos []Gusto
	for _, n := range []string{"Los Prisioneros", "Soda Stereo", "Radiohead"} {
		mbid, err := metadatos.BuscarArtista(ctx, n)
		t.Logf("%s → %q %v", n, mbid, err)
		if mbid != "" {
			gustos = append(gustos, Gusto{Nombre: n, MBID: mbid, Peso: 1})
		}
	}
	c, d, err := Generar(ctx, Pedido{Gustos: gustos, Tienes: map[string]bool{}, Evitar: map[string]bool{}, Semilla: 1, Canciones: 4, Discos: 3, PeriodoC: "hoy", PeriodoD: "semana"})
	if err != nil {
		t.Fatal(err)
	}
	for _, x := range append(c, d...) {
		t.Logf("%s | %s — %s (%s) %d%% segura=%v\n  %s\n  muestra=%v portada=%s\n  %v", x.Tipo, x.Artista, x.Titulo, x.Disco, x.Afinidad, x.Segura, x.Motivo, x.Muestra != "", x.Portada, x.Enlaces)
	}
}
