package metadatos

// Arreglo automático (0.5.5): decidir si una propuesta es segura y aplicarla.
// Mismas reglas que la pantalla (frontend/js/coleccion/metadatos.js › cambiosSugeridos):
// los datos del disco van a todas las canciones; los de canción, solo a las que
// calzaron con una pista; nunca se borra un dato. El género solo se rellena si
// falta (el de MusicBrainz puede no ser el que Martin usa).

// CoincidenciaSegura es el mínimo para arreglar un disco sin preguntar.
const CoincidenciaSegura = 90

// Segura dice si una propuesta se puede aplicar sin que Martin la revise:
// reconocida por el sonido con al menos 90 % de las pistas, o por el nombre
// con TODAS las pistas calzando.
func Segura(p Propuesta) bool {
	if p.PorHuella {
		return p.Coincidencia >= CoincidenciaSegura
	}
	return p.Coincidencia >= 100
}

// AplicarPropuesta devuelve las etiquetas de cada canción con la propuesta puesta
// y cuántos campos distintos cambiaron (un campo en 10 canciones cuenta 1).
func AplicarPropuesta(actuales map[int64]Etiquetas, p Propuesta) (map[int64]Etiquetas, int) {
	nuevas := make(map[int64]Etiquetas, len(actuales))
	for id, e := range actuales {
		nuevas[id] = e
	}
	cambiados := map[string]bool{}
	texto := func(campo string, dst *string, v string) {
		if v != "" && *dst != v {
			*dst = v
			cambiados[campo] = true
		}
	}
	num := func(campo string, dst *int, v int) {
		if v != 0 && *dst != v {
			*dst = v
			cambiados[campo] = true
		}
	}
	for _, s := range p.Canciones {
		e, ok := nuevas[s.ID]
		if !ok {
			continue
		}
		n := s.Etiquetas
		texto("disco", &e.Disco, n.Disco)
		texto("artistaDisco", &e.ArtistaDisco, n.ArtistaDisco)
		num("anio", &e.Anio, n.Anio)
		if e.Genero == "" { // el género es cosa de gusto: solo se rellena si falta
			texto("genero", &e.Genero, n.Genero)
		}
		texto("sello", &e.Sello, n.Sello)
		if s.Encontrada {
			texto("titulo", &e.Titulo, n.Titulo)
			texto("artista", &e.Artista, n.Artista)
			num("pista", &e.Pista, n.Pista)
			num("totalPistas", &e.TotalPistas, n.TotalPistas)
			num("numDisco", &e.NumDisco, n.NumDisco)
			num("totalDiscos", &e.TotalDiscos, n.TotalDiscos)
		}
		nuevas[s.ID] = e
	}
	return nuevas, len(cambiados)
}
