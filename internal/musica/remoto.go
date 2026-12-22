package musica

import (
	"encoding/json"

	"github.com/DrazerCode/Mart-n.exe/internal/biblioteca"
	"github.com/DrazerCode/Mart-n.exe/internal/remoto"
)

// fuenteRemoto: lo que la página del teléfono puede leer y cambiar de la biblioteca
// (la interfaz remoto.Fuente). Los cambios pasan por Servicio, igual que los de la app de
// escritorio, para que las páginas abiertas en el PC también se enteren.
// RutaPortada y RutaCancion vienen directo de *biblioteca.Biblioteca.
type fuenteRemoto struct {
	*biblioteca.Biblioteca
	servicio *Servicio
}

func (f fuenteRemoto) Discos() (any, error)               { return f.Biblioteca.Discos() }
func (f fuenteRemoto) Canciones(disco int64) (any, error) { return f.Biblioteca.Canciones(disco) }

// Leer atiende GET leer/<que>/<n>. Para agregar una lectura basta otra línea.
func (f fuenteRemoto) Leer(que string, n int64) (any, error) {
	s := f.servicio
	switch que {
	case "canciones":
		return s.TodasLasCanciones()
	case "listas":
		return s.Listas()
	case "lista":
		return s.CancionesDeLista(n)
	case "listasDe": // en qué listas está la canción n
		return s.ListasDeCancion(n)
	case "letra":
		return s.Letra(n)
	case "descubrir": // n = la vuelta («Actualizar») que se ve en el PC
		return s.Descubrir(int(n))
	case "mezclas":
		return s.Mezclas(int(n))
	case "nueva":
		return s.MusicaNueva()
	}
	return nil, remoto.ErrNoExiste
}

// Hacer atiende POST hacer/<accion>.
func (f fuenteRemoto) Hacer(accion string, valor json.RawMessage) (any, error) {
	s := f.servicio
	var v struct {
		ID        int64   `json:"id"`
		Nombre    string  `json:"nombre"`
		Estado    string  `json:"estado"`
		Canciones []int64 `json:"canciones"`
	}
	if err := json.Unmarshal(valor, &v); err != nil {
		return nil, err
	}
	switch accion {
	case "crearLista": // devuelve el id de la lista nueva
		return s.CrearLista(v.Nombre, v.Canciones)
	case "agregarALista": // devuelve cuántas se agregaron (las repetidas se saltan)
		return s.AgregarALista(v.ID, v.Canciones)
	case "quitarDeLista":
		return true, s.QuitarDeLista(v.ID, v.Canciones)
	case "marcarDescubrimiento":
		return true, s.MarcarDescubrimiento(v.ID, v.Estado)
	}
	return nil, remoto.ErrNoExiste
}
