package musica

// Cancionero (v0.10): lo que llama Ensayo › Cancionero. Todo está en biblioteca/cancionero.go.

import "github.com/DrazerCode/Mart-n.exe/internal/biblioteca"

// Cancionero: todas las hojas y los cancioneros propios.
func (s *Servicio) Cancionero() (biblioteca.Cancionero, error) { return s.bib.Cancionero() }

// HojaDeCancion: la hoja de una canción de la Colección (nil si no tiene).
func (s *Servicio) HojaDeCancion(cancion int64) (*biblioteca.Hoja, error) {
	return s.bib.HojaDeCancion(cancion)
}

// GuardarHoja crea o actualiza una hoja y devuelve su id.
func (s *Servicio) GuardarHoja(h biblioteca.Hoja) (int64, error) { return s.bib.GuardarHoja(h) }

func (s *Servicio) BorrarHoja(id int64) error { return s.bib.BorrarHoja(id) }

func (s *Servicio) CrearCancionero(nombre string) (int64, error) { return s.bib.CrearCancionero(nombre) }

func (s *Servicio) RenombrarCancionero(id int64, nombre string) error {
	return s.bib.RenombrarCancionero(id, nombre)
}

func (s *Servicio) BorrarCancionero(id int64) error { return s.bib.BorrarCancionero(id) }

// PonerEnCancionero agrega (si) o saca (no) una hoja de un cancionero.
func (s *Servicio) PonerEnCancionero(cancionero, hoja int64, si bool) error {
	return s.bib.PonerEnCancionero(cancionero, hoja, si)
}

// ElegirPortadaHoja abre el diálogo para elegir una imagen y la deja como portada de una canción
// del Cancionero. Devuelve su huella, o "" si se canceló.
func (s *Servicio) ElegirPortadaHoja(hoja int64) (string, error) {
	p, err := s.ElegirPortada()
	if err != nil || p == nil {
		return "", err
	}
	return s.bib.PonerPortadaHoja(hoja, p.Datos)
}

func (s *Servicio) QuitarPortadaHoja(hoja int64) error {
	_, err := s.bib.PonerPortadaHoja(hoja, nil)
	return err
}

// AnotarEnsayo suma tiempo de ensayo (ver biblioteca/ensayo.go).
func (s *Servicio) AnotarEnsayo(tramos []biblioteca.TramoEnsayo) error {
	return s.bib.AnotarEnsayo(tramos)
}
