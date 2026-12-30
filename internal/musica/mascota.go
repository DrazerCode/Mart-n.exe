package musica

// Mascota (0.11.4): lo que pide frontend/js/mascota/vida.js. Ver biblioteca/mascota.go.

import (
	"time"

	"github.com/DrazerCode/Mart-n.exe/internal/biblioteca"
)

func (s *Servicio) LeerMascota() (string, error)       { return s.bib.LeerMascota() }
func (s *Servicio) GuardarMascota(estado string) error { return s.bib.GuardarMascota(estado) }

// HabitosMascota: qué se hizo entre dos momentos (Unix).
func (s *Servicio) HabitosMascota(desde, hasta int64) (biblioteca.Habitos, error) {
	return s.bib.Habitos(desde, hasta, time.Local)
}

func (s *Servicio) MetasMascota() (biblioteca.Metas, error) { return s.bib.Metas(time.Now()) }
