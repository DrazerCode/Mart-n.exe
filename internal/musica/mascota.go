package musica

// Mascota (0.11.4): lo que piden frontend/js/mascota/vida.js y su rincón. Ver biblioteca/mascota.go.

func (s *Servicio) LeerMascota() (string, error)       { return s.bib.LeerMascota() }
func (s *Servicio) GuardarMascota(estado string) error { return s.bib.GuardarMascota(estado) }
func (s *Servicio) GenerosOidos() ([]string, error)    { return s.bib.GenerosOidos() }
