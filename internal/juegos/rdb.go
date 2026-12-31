package juegos

import (
	"encoding/binary"
	"errors"
	"strconv"
)

// Las bases de RetroArch (.rdb) dicen, de cada juego conocido de una consola, su nombre
// oficial, año, género, estudio y cuántos juegan. Por dentro son 16 bytes de cabecera y
// después una ficha tras otra en MessagePack (un JSON en binario), hasta un «nil».

// Conocido es un juego de esas bases.
type Conocido struct {
	Nombre    string // «Super Metroid (Japan, USA) (En,Ja)»
	CRC       uint32 // la huella del archivo (0 = no la dice)
	Serie     string // el código del fabricante («SLES-00527»)
	Anio      int
	Genero    string // en inglés, como viene
	Estudio   string
	Jugadores int
}

var errRDB = errors.New("la base de juegos está dañada")

func leerRDB(datos []byte) ([]Conocido, error) {
	if len(datos) < 17 || string(datos[:7]) != "RARCHDB" {
		return nil, errRDB
	}
	p := &msgpack{datos: datos, i: 16}
	var lista []Conocido
	for p.i < len(datos) && datos[p.i] != 0xc0 { // 0xc0 = nil: se acabó
		pares, ok := p.mapa()
		if !ok {
			return nil, errRDB
		}
		var c Conocido
		for range pares {
			clave := p.valor()
			v := p.valor()
			if p.mal {
				return nil, errRDB
			}
			switch clave.texto {
			case "name":
				c.Nombre = v.texto
			case "crc":
				if len(v.texto) == 4 {
					c.CRC = binary.BigEndian.Uint32([]byte(v.texto))
				}
			case "serial":
				c.Serie = v.texto
			case "releaseyear":
				c.Anio = v.comoNumero()
			case "genre":
				c.Genero = v.texto
			case "developer":
				c.Estudio = v.texto
			case "users":
				c.Jugadores = v.comoNumero()
			}
		}
		if c.Nombre != "" {
			lista = append(lista, c)
		}
	}
	return lista, nil
}

type dato struct {
	texto  string
	numero int
}

func (d dato) comoNumero() int {
	if d.texto != "" {
		n, _ := strconv.Atoi(d.texto)
		return n
	}
	return d.numero
}

// msgpack lee lo justo que usan estas bases: textos, bytes, números y mapas.
type msgpack struct {
	datos []byte
	i     int
	mal   bool
}

func (p *msgpack) tomar(n int) []byte {
	if p.mal || n < 0 || p.i+n > len(p.datos) {
		p.mal = true
		return make([]byte, min(max(n, 0), 8))
	}
	b := p.datos[p.i : p.i+n]
	p.i += n
	return b
}

func (p *msgpack) entero(bytes int) int {
	n := 0
	for _, b := range p.tomar(bytes) {
		n = n<<8 | int(b)
	}
	return n
}

func (p *msgpack) mapa() (int, bool) {
	switch t := p.tomar(1)[0]; {
	case p.mal:
		return 0, false
	case t&0xf0 == 0x80:
		return int(t & 0x0f), true
	case t == 0xde:
		return p.entero(2), !p.mal
	case t == 0xdf:
		return p.entero(4), !p.mal
	}
	return 0, false
}

func (p *msgpack) valor() dato {
	texto := func(n int) dato { return dato{texto: string(p.tomar(n))} }
	switch t := p.tomar(1)[0]; {
	case p.mal:
		return dato{}
	case t < 0x80:
		return dato{numero: int(t)}
	case t >= 0xe0:
		return dato{numero: int(int8(t))}
	case t&0xe0 == 0xa0:
		return texto(int(t & 0x1f))
	case t == 0xd9 || t == 0xc4:
		return texto(p.entero(1))
	case t == 0xda || t == 0xc5:
		return texto(p.entero(2))
	case t == 0xdb || t == 0xc6:
		return texto(p.entero(4))
	case t >= 0xcc && t <= 0xcf:
		return dato{numero: p.entero(1 << (t - 0xcc))}
	case t >= 0xd0 && t <= 0xd3:
		return dato{numero: p.entero(1 << (t - 0xd0))}
	case t == 0xc0 || t == 0xc2:
		return dato{}
	case t == 0xc3:
		return dato{numero: 1}
	default:
		p.mal = true
		return dato{}
	}
}
