package biblioteca

// Vigilante: mira las carpetas y vuelve a leer cuando algo cambia, para que
// una canción nueva aparezca sola. También revisa cada 20 s si se conectó
// una unidad (USB, disco externo) que antes no estaba.

import (
	"context"
	"io/fs"
	"os"
	"path/filepath"
	"time"

	"github.com/fsnotify/fsnotify"
)

// Vigilar corre hasta que se cancela ctx. Llama a alCambiar después de cada lectura con cambios.
func (b *Biblioteca) Vigilar(ctx context.Context, alCambiar func(Resultado)) error {
	w, err := fsnotify.NewWatcher()
	if err != nil {
		return err
	}
	defer w.Close()

	vigiladas := map[string]bool{}
	conectadas := map[int64]bool{}
	agregar := func(raiz string) {
		filepath.WalkDir(raiz, func(ruta string, d fs.DirEntry, err error) error {
			if err == nil && d.IsDir() && !vigiladas[ruta] {
				if w.Add(ruta) == nil { // fsnotify no mira subcarpetas solo: se agrega cada una
					vigiladas[ruta] = true
				}
			}
			return nil
		})
	}
	revisarUnidades := func() bool {
		carpetas, err := b.Carpetas()
		if err != nil {
			return false
		}
		hayNueva := false
		for _, c := range carpetas {
			if c.Conectada {
				agregar(c.Ruta)
				if !conectadas[c.ID] {
					hayNueva = true
				}
			}
			conectadas[c.ID] = c.Conectada
		}
		return hayNueva
	}
	revisarUnidades()

	leer := func() {
		if res, err := b.Leer(nil); err == nil && (res.Nuevas+res.Actualizadas+res.Borradas > 0) {
			alCambiar(res)
		}
	}

	espera := time.NewTimer(time.Hour)
	espera.Stop()
	reloj := time.NewTicker(20 * time.Second)
	defer reloj.Stop()
	for {
		select {
		case <-ctx.Done():
			return nil
		case ev := <-w.Events:
			if ev.Has(fsnotify.Create) {
				if info, err := os.Stat(ev.Name); err == nil && info.IsDir() {
					agregar(ev.Name)
				}
			}
			// Esperar 3 s sin cambios antes de leer: copiar un disco genera muchos eventos.
			espera.Reset(3 * time.Second)
		case <-w.Errors:
		case <-espera.C:
			leer()
		case <-reloj.C:
			if revisarUnidades() {
				leer() // se conectó una unidad: leer lo que haya cambiado mientras no estaba
			}
		}
	}
}
