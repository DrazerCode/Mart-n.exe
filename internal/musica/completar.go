package musica

// Completar discos (0.6.4): después de cada vuelta del arreglo automático, los
// discos que recibieron canciones nuevas copian sus datos (año, género, sello,
// portada…) a las canciones que no los tienen. Ver biblioteca/completar.go.

import (
	"context"
)

func (s *Servicio) vueltaCompletar(ctx context.Context) {
	ids, hasta, err := s.bib.DiscosConNovedades()
	if err != nil {
		return
	}
	escritas := 0
	for _, id := range ids {
		if ctx.Err() != nil {
			return // no se marca: la próxima vez sigue
		}
		n, _ := s.bib.CompletarDisco(id)
		escritas += n
	}
	s.bib.DiscosCompletados(hasta)
	if escritas > 0 {
		go s.avisarCambio()
	}
}

// ---------- Lo que llama la interfaz ----------

// ValoresUsados: géneros y artistas ya usados en la colección (para sugerir al escribir).
func (s *Servicio) ValoresUsados() (map[string][]string, error) { return s.bib.ValoresUsados() }

// GuardarLetra escribe (o borra, si va vacía) la letra de una canción.
func (s *Servicio) GuardarLetra(id int64, letra string) error {
	if err := s.bib.GuardarLetra(id, letra); err != nil {
		return err
	}
	e := s.EstadoLetras()
	e.Cancion = id
	emitirLetras(e)
	return nil
}
