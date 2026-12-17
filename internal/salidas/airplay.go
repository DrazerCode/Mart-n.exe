package salidas

// Parlantes AirPlay (HomePod, HomePod mini, AirPort Express, receptores con
// shairport-sync) usando AirPlay 1, también llamado RAOP: audio ALAC sin cifrar
// por RTP, controlado con RTSP. Los HomePod lo siguen aceptando (lo comprobaron
// pyatv y la biblioteca Elixir «airplay»).

import (
	"strings"

	"github.com/grandcat/zeroconf"
)

// PideClave: el parlante pide contraseña (no soportado por ahora).
func (p Parlante) PideClave() bool { return p.Datos["pw"] == "true" }

// Clase: el modelo en palabras simples, para mostrar.
func (p Parlante) Clase() string {
	m := p.Modelo
	switch {
	case strings.HasPrefix(m, "AudioAccessory5"):
		return "HomePod mini"
	case strings.HasPrefix(m, "AudioAccessory"):
		return "HomePod"
	case strings.HasPrefix(m, "AirPort"):
		return "AirPort Express"
	case strings.HasPrefix(m, "AppleTV"):
		return "Apple TV"
	case m == "":
		return "AirPlay"
	}
	return m
}

// parlanteRAOP: un anuncio «_raop._tcp» → parlante AirPlay.
func parlanteRAOP(e *zeroconf.ServiceEntry) (Parlante, bool) {
	ip, ok := ipDe(e)
	if !ok {
		return Parlante{}, false
	}
	datos := txt(e)
	p := Parlante{
		Protocolo: ProtocoloAirPlay,
		Nombre:    nombreRAOP(e.Instance),
		Modelo:    datos["am"],
		IP:        ip,
		Puerto:    e.Port,
		Datos:     datos,
	}
	p.Tipo = p.Clase()
	return p, true
}

// nombreRAOP: el nombre del anuncio es «AABBCCDDEEFF@HomePod de la pieza»; se quita la MAC.
// zeroconf deja los espacios escapados («HomePod\ de\ la\ pieza»).
func nombreRAOP(instancia string) string {
	if _, nombre, ok := strings.Cut(instancia, "@"); ok {
		instancia = nombre
	}
	return strings.ReplaceAll(instancia, `\ `, " ")
}
