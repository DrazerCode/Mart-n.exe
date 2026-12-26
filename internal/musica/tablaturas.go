package musica

// Tablaturas (v0.11): lo que llama Ensayo › Tablaturas. Todo está en biblioteca/tablaturas.go.

import "github.com/DrazerCode/Mart-n.exe/internal/biblioteca"

// Tablaturas: todas, por título.
func (s *Servicio) Tablaturas() ([]biblioteca.Tablatura, error) { return s.bib.Tablaturas() }

// GuardarTablatura crea o actualiza una tablatura y devuelve su id.
func (s *Servicio) GuardarTablatura(t biblioteca.Tablatura) (int64, error) {
	return s.bib.GuardarTablatura(t)
}

func (s *Servicio) BorrarTablatura(id int64) error { return s.bib.BorrarTablatura(id) }
