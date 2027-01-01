package musica

// Libreta (0.11.22): lo que pide frontend/js/mascota/libreta.js. Ver biblioteca/libreta.go.

import "github.com/DrazerCode/Mart-n.exe/internal/biblioteca"

func (s *Servicio) NotasLibreta() ([]biblioteca.NotaLibreta, error) { return s.bib.NotasLibreta() }
func (s *Servicio) AnotarLibreta(texto string) error                { return s.bib.AnotarLibreta(texto) }
func (s *Servicio) BorrarNotaLibreta(id int64) error                { return s.bib.BorrarNotaLibreta(id) }

func (s *Servicio) CambiarNotaLibreta(id int64, texto string) error {
	return s.bib.CambiarNotaLibreta(id, texto)
}
func (s *Servicio) MarcarNotaLibreta(id int64, lista bool) error {
	return s.bib.MarcarNotaLibreta(id, lista)
}
