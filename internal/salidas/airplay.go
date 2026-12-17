// Paquete salidas: mandar la música a otros aparatos de la red (v0.4).
//
// Por ahora: parlantes AirPlay (HomePod, HomePod mini, AirPort Express, receptores
// con shairport-sync) usando AirPlay 1, también llamado RAOP: audio ALAC sin cifrar
// por RTP, controlado con RTSP. Los HomePod lo siguen aceptando (lo comprobaron
// pyatv y la biblioteca Elixir «airplay»).
//
// No depende de Wails: podrá ser una herramienta aparte.
package salidas

import (
	"context"
	"fmt"
	"net"
	"sort"
	"strings"
	"time"

	"github.com/grandcat/zeroconf"
)

// Parlante es un aparato AirPlay encontrado en la red.
type Parlante struct {
	Nombre string `json:"nombre"` // «HomePod de la pieza»
	Modelo string `json:"modelo"` // «AudioAccessory5,1» = HomePod mini
	Tipo   string `json:"tipo"`   // en palabras: «HomePod mini»
	IP     string `json:"ip"`
	Puerto int    `json:"puerto"`
	// Datos del anuncio (txt): et = cifrados que acepta, pw = pide contraseña, etc.
	Datos map[string]string `json:"-"`
}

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

// Buscar escucha los anuncios «_raop._tcp» de la red durante «espera».
func Buscar(ctx context.Context, espera time.Duration) ([]Parlante, error) {
	// Solo IPv4: algunos equipos no tienen IPv6 activo y la búsqueda fallaría entera.
	r, err := zeroconf.NewResolver(zeroconf.SelectIPTraffic(zeroconf.IPv4))
	if err != nil {
		return nil, err
	}
	entradas := make(chan *zeroconf.ServiceEntry)
	vistos := map[string]Parlante{}
	listo := make(chan struct{})
	go func() {
		for e := range entradas {
			p, ok := parlanteDe(e)
			if ok {
				vistos[p.IP+":"+fmt.Sprint(p.Puerto)] = p
			}
		}
		close(listo)
	}()
	ctx, cancelar := context.WithTimeout(ctx, espera)
	defer cancelar()
	if err := r.Browse(ctx, "_raop._tcp", "local.", entradas); err != nil {
		return nil, err
	}
	<-ctx.Done()
	<-listo
	lista := make([]Parlante, 0, len(vistos))
	for _, p := range vistos {
		lista = append(lista, p)
	}
	sort.Slice(lista, func(i, j int) bool { return lista[i].Nombre < lista[j].Nombre })
	return lista, nil
}

func parlanteDe(e *zeroconf.ServiceEntry) (Parlante, bool) {
	var ip net.IP
	if len(e.AddrIPv4) > 0 {
		ip = e.AddrIPv4[0]
	} else if len(e.AddrIPv6) > 0 {
		ip = e.AddrIPv6[0]
	} else {
		return Parlante{}, false
	}
	datos := map[string]string{}
	for _, t := range e.Text {
		if k, v, ok := strings.Cut(t, "="); ok {
			datos[k] = v
		}
	}
	p := Parlante{
		Nombre: nombreRAOP(e.Instance),
		Modelo: datos["am"],
		IP:     ip.String(),
		Puerto: e.Port,
		Datos:  datos,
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
