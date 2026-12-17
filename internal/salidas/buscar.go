// Paquete salidas: mandar la música a otros aparatos de la red (v0.4).
//
//   - AirPlay 1 (HomePod, AirPort…): airplay.go, raop.go.
//   - Google Cast (Chromecast, parlantes Nest, TV con Google TV): cast.go.
//   - DLNA / UPnP (radios WiFi, equipos de música, TV): dlna.go.
//
// No depende de Wails: podrá ser una herramienta aparte.
package salidas

import (
	"context"
	"fmt"
	"sort"
	"strings"
	"sync"
	"time"

	"github.com/grandcat/zeroconf"
)

const (
	ProtocoloAirPlay = "airplay"
	ProtocoloCast    = "cast"
	ProtocoloDLNA    = "dlna"
)

// Parlante es un aparato de la red que puede tocar la música.
type Parlante struct {
	Protocolo string `json:"protocolo"` // airplay, cast o dlna
	Nombre    string `json:"nombre"`    // «HomePod de la pieza»
	Modelo    string `json:"modelo"`    // «AudioAccessory5,1» = HomePod mini
	Tipo      string `json:"tipo"`      // en palabras: «HomePod mini»
	IP        string `json:"ip"`
	Puerto    int    `json:"puerto"`
	// Solo DLNA: dónde se le dan las órdenes (se guardan para reconectar sin buscar).
	Transporte string   `json:"transporte,omitempty"` // control de AVTransport (cargar, tocar)
	Control    string   `json:"control,omitempty"`    // control de RenderingControl (volumen)
	Formatos   []string `json:"formatos,omitempty"`   // tipos de audio que acepta (audio/mpeg, audio/wav…)
	// Datos del anuncio (txt): et = cifrados que acepta, pw = pide contraseña, etc.
	Datos map[string]string `json:"-"`
}

// Buscar escucha la red durante «espera» y devuelve todos los aparatos que encuentre.
func Buscar(ctx context.Context, espera time.Duration) ([]Parlante, error) {
	ctx, cancelar := context.WithTimeout(ctx, espera)
	defer cancelar()
	var (
		mu     sync.Mutex
		vistos = map[string]Parlante{}
		grupo  sync.WaitGroup
		fallos []error
	)
	agregar := func(p Parlante) {
		mu.Lock()
		vistos[p.Protocolo+"|"+p.IP+":"+fmt.Sprint(p.Puerto)] = p
		mu.Unlock()
	}
	fallar := func(err error) {
		mu.Lock()
		fallos = append(fallos, err)
		mu.Unlock()
	}
	for _, b := range []struct {
		servicio string
		leer     func(*zeroconf.ServiceEntry) (Parlante, bool)
	}{{"_raop._tcp", parlanteRAOP}, {"_googlecast._tcp", parlanteCast}} {
		grupo.Add(1)
		go func() {
			defer grupo.Done()
			if err := buscarMDNS(ctx, b.servicio, b.leer, agregar); err != nil {
				fallar(err)
			}
		}()
	}
	grupo.Add(1)
	go func() {
		defer grupo.Done()
		if err := buscarDLNA(ctx, agregar); err != nil {
			fallar(err)
		}
	}()
	grupo.Wait()
	if len(vistos) == 0 && len(fallos) == 3 {
		return nil, fallos[0]
	}
	lista := make([]Parlante, 0, len(vistos))
	for _, p := range vistos {
		lista = append(lista, p)
	}
	sort.Slice(lista, func(i, j int) bool { return lista[i].Nombre < lista[j].Nombre })
	return lista, nil
}

// buscarMDNS escucha los anuncios de un servicio (Bonjour) hasta que se acabe el contexto.
func buscarMDNS(ctx context.Context, servicio string, leer func(*zeroconf.ServiceEntry) (Parlante, bool), agregar func(Parlante)) error {
	// Solo IPv4: algunos equipos no tienen IPv6 activo y la búsqueda fallaría entera.
	r, err := zeroconf.NewResolver(zeroconf.SelectIPTraffic(zeroconf.IPv4))
	if err != nil {
		return err
	}
	entradas := make(chan *zeroconf.ServiceEntry)
	listo := make(chan struct{})
	go func() {
		for e := range entradas {
			if p, ok := leer(e); ok {
				agregar(p)
			}
		}
		close(listo)
	}()
	if err := r.Browse(ctx, servicio, "local.", entradas); err != nil {
		return err
	}
	<-ctx.Done()
	<-listo
	return nil
}

// txt: los datos «clave=valor» de un anuncio.
func txt(e *zeroconf.ServiceEntry) map[string]string {
	datos := map[string]string{}
	for _, t := range e.Text {
		if k, v, ok := strings.Cut(t, "="); ok {
			datos[k] = v
		}
	}
	return datos
}

// ipDe: la dirección IPv4 del anuncio (o la IPv6 si no hay otra).
func ipDe(e *zeroconf.ServiceEntry) (string, bool) {
	if len(e.AddrIPv4) > 0 {
		return e.AddrIPv4[0].String(), true
	}
	if len(e.AddrIPv6) > 0 {
		return e.AddrIPv6[0].String(), true
	}
	return "", false
}
