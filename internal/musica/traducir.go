package musica

// Letra traducida (0.10.5): lo que llaman el panel de la letra y Ajustes. Traduce DeepL
// (internal/traducir) con la clave de Martin; la clave nunca vuelve a la interfaz.

import (
	"errors"

	"github.com/DrazerCode/Mart-n.exe/internal/traducir"
)

// LetraTraducida: una línea por cada línea de la letra ("" = no hace falta).
type LetraTraducida struct {
	Lineas     []string `json:"lineas"`
	FaltaClave bool     `json:"faltaClave"` // no hay clave de DeepL en Ajustes
	Espanol    bool     `json:"espanol"`    // la letra ya está en español
}

// TraducirLetra devuelve la traducción guardada, o la pide a DeepL y la guarda.
func (s *Servicio) TraducirLetra(cancion int64, lineas []string) (LetraTraducida, error) {
	if r := s.bib.Traduccion(cancion, lineas); r != nil {
		return LetraTraducida{Lineas: r}, nil
	}
	if traducir.YaEnEspanol(lineas) {
		return LetraTraducida{Espanol: true}, nil
	}
	clave := s.bib.ClaveDeepL()
	if clave == "" {
		return LetraTraducida{FaltaClave: true}, nil
	}
	r, err := traducir.Lineas(s.ctx, clave, lineas)
	if err != nil {
		return LetraTraducida{}, err
	}
	return LetraTraducida{Lineas: r}, s.bib.GuardarTraduccion(cancion, lineas, r)
}

// TraducirLineas sirve a otras áreas (los logros de Videojuegos): main.go se la pasa, y así la clave no sale de aquí.
func (s *Servicio) TraducirLineas(lineas []string) ([]string, error) {
	clave := s.bib.ClaveDeepL()
	if clave == "" {
		return nil, errors.New("falta la clave de DeepL en Ajustes")
	}
	return traducir.Lineas(s.ctx, clave, lineas)
}

// EstadoDeepL: si hay clave y cuánto se ha usado este mes.
type EstadoDeepL struct {
	Clave bool `json:"clave"`
	traducir.Uso
	Problema string `json:"problema"`
}

func (s *Servicio) EstadoDeepL() EstadoDeepL {
	clave := s.bib.ClaveDeepL()
	if clave == "" {
		return EstadoDeepL{}
	}
	u, err := traducir.VerUso(s.ctx, clave)
	e := EstadoDeepL{Clave: true, Uso: u}
	if err != nil {
		e.Problema = err.Error()
	}
	return e
}

// PonerClaveDeepL guarda la clave ("" la quita). Antes la prueba: una mala no se guarda.
func (s *Servicio) PonerClaveDeepL(clave string) (EstadoDeepL, error) {
	if clave != "" {
		if _, err := traducir.VerUso(s.ctx, clave); errors.Is(err, traducir.ErrClave) {
			return EstadoDeepL{Problema: "DeepL no aceptó esa clave"}, nil
		}
	}
	if err := s.bib.PonerClaveDeepL(clave); err != nil {
		return EstadoDeepL{}, err
	}
	return s.EstadoDeepL(), nil
}
