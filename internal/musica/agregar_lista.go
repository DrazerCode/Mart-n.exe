package musica

// Listas de YouTube en «Agregar» (0.10.17): se muestran sus videos, Martin elige cuáles y entran a
// la misma cola que los demás (agregar.go), si quiere con una marca para todos.

import (
	"errors"
	"strings"
	"time"

	"github.com/DrazerCode/Mart-n.exe/internal/biblioteca"
	"github.com/DrazerCode/Mart-n.exe/internal/extraer"
)

// EnlaceLista: una lista encontrada en lo que se pegó. Video: al que apunta el enlace, si apunta a uno.
type EnlaceLista struct {
	Lista string `json:"lista"`
	Video string `json:"video"`
	Mix   bool   `json:"mix"`
}

type EnlacesPegados struct {
	Listas []EnlaceLista `json:"listas"`
	Resto  string        `json:"resto"` // lo demás, para AgregarEnlaces
}

func partirEnlaces(texto string) []string {
	return strings.FieldsFunc(texto, func(c rune) bool { return strings.ContainsRune(" ,;\t\r\n", c) })
}

// SepararEnlaces aparta las listas de los videos sueltos. Un video dentro de una lista solo cuenta
// como lista si se pegó solo (ahí la página pregunta); entre varios, se toma el video.
func (s *Servicio) SepararEnlaces(texto string) EnlacesPegados {
	r := EnlacesPegados{Listas: []EnlaceLista{}}
	partes := partirEnlaces(texto)
	var resto []string
	for _, e := range partes {
		if lista, video := extraer.Lista(e); lista != "" && (video == "" || len(partes) == 1) {
			r.Listas = append(r.Listas, EnlaceLista{lista, video, extraer.EsMix(lista)})
		} else {
			resto = append(resto, e)
		}
	}
	r.Resto = strings.Join(resto, " ")
	return r
}

// VideoElegible: un video de la lista, y si ya se tiene.
type VideoElegible struct {
	Video      string                   `json:"video"`
	Titulo     string                   `json:"titulo"`
	Artista    string                   `json:"artista"`
	DuracionMs int64                    `json:"duracionMs"`
	EnCola     bool                     `json:"enCola"`
	Agregado   bool                     `json:"agregado"` // este mismo video ya es una canción
	Parecida   *biblioteca.Coincidencia `json:"parecida"` // una canción que se llama igual
}

type ListaElegible struct {
	Titulo string          `json:"titulo"`
	Canal  string          `json:"canal"`
	Videos []VideoElegible `json:"videos"`
	Total  int             `json:"total"`
	Faltan int             `json:"faltan"`
}

// MirarLista trae los videos de la lista para elegir. No agrega nada.
func (s *Servicio) MirarLista(lista, video string) (r ListaElegible, err error) {
	// Se arma de nuevo el enlace, para que solo pasen identificadores válidos.
	enlace := "https://www.youtube.com/watch?v=" + video + "&list=" + lista
	if lista, video = extraer.Lista(enlace); lista == "" {
		return r, errors.New("ese enlace no es de una lista de YouTube")
	}
	if err := s.bib.PuedeAgregar(); err != nil {
		return r, err
	}
	var avisado time.Time
	avance := func(hecho, total int64) { // la primera vez se bajan las herramientas (id 0 = no es de la cola)
		if total > 0 && (hecho == total || time.Since(avisado) > 250*time.Millisecond) {
			avisado = time.Now()
			emitirAgregar(EventoAgregarAvance, AvanceAudio{Fase: "herramientas", Avance: float64(hecho) / float64(total)})
		}
	}
	if err := prepararTodo(s.ctx, s.carpetaExtractor(), avance); err != nil {
		return r, err
	}
	var l extraer.InfoLista
	if err := s.conYtdlp(s.ctx, 0, func() (err error) { l, err = mirarLista(s.ctx, s.carpetaExtractor(), lista, video); return }); err != nil {
		return r, err
	}
	conocidos, err := s.bib.VideosConocidos()
	if err != nil {
		return r, err
	}
	buscar := make([]biblioteca.Audio, len(l.Videos))
	for i, v := range l.Videos {
		buscar[i] = biblioteca.Audio{ID: int64(i), Titulo: v.Titulo, Artista: v.Artista}
	}
	iguales, err := s.bib.Coincidencias(buscar)
	if err != nil {
		return r, err
	}
	r = ListaElegible{Titulo: l.Titulo, Canal: l.Canal, Total: l.Total, Faltan: l.Faltan, Videos: []VideoElegible{}}
	for i, v := range l.Videos {
		e := VideoElegible{Video: v.ID, Titulo: v.Titulo, Artista: v.Artista, DuracionMs: v.DuracionMs}
		if enCola, hay := conocidos[v.ID]; hay {
			e.EnCola, e.Agregado = enCola, !enCola
		}
		if c, hay := iguales[int64(i)]; hay {
			e.Parecida = &c
		}
		r.Videos = append(r.Videos, e)
	}
	return r, nil
}

// VideoElegido: lo que vuelve de la ventana.
type VideoElegido struct {
	Video   string `json:"video"`
	Titulo  string `json:"titulo"`
	Artista string `json:"artista"`
}

// AgregarDeLista pone en la cola los videos elegidos. marca: la que llevarán las canciones ("" =
// ninguna); se crea si no existe. para: como en AgregarEnlaces.
func (s *Servicio) AgregarDeLista(videos []VideoElegido, marca string, para int64) (r ResultadoAgregar, err error) {
	if err := s.bib.PuedeAgregar(); err != nil {
		return r, err
	}
	var lista []biblioteca.Audio
	for _, v := range videos {
		id, err := extraer.Video("https://youtu.be/" + v.Video)
		if err != nil {
			r.Malos++
			continue
		}
		lista = append(lista, biblioteca.Audio{Video: id, Titulo: v.Titulo, Artista: v.Artista, Provisorio: true})
	}
	if len(lista) > 0 && strings.TrimSpace(marca) != "" {
		id, err := s.bib.CrearMarca(marca)
		if err != nil {
			return r, err
		}
		emitirAgregar(EventoListas, nil)
		for i := range lista {
			lista[i].MarcaID = id
		}
	}
	return r, s.encolar(&r, lista, para)
}
