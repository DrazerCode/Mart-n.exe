package juegos

import (
	"regexp"
	"slices"
	"strings"
	"unicode"
)

// conocidos es la base de una consola lista para buscar en ella, con la lista de las portadas
// que hay para descargar.
type conocidos struct {
	lista     []Conocido
	porCRC    map[uint32]int
	porSerie  map[string][]int
	porTitulo map[string][]int
	cajas     map[string]bool     // nombres de portadas, tal como están en el servidor
	cajasDe   map[string][]string // clave del título → sus portadas
}

func prepararConocidos(lista []Conocido, cajas []string) *conocidos {
	k := &conocidos{lista: lista, porCRC: map[uint32]int{}, porSerie: map[string][]int{}, porTitulo: map[string][]int{},
		cajas: map[string]bool{}, cajasDe: map[string][]string{}}
	for i, c := range lista {
		// Los nombres con [corchetes] son copias retocadas: sirven por su huella, no por su título.
		retocado := strings.Contains(c.Nombre, "[")
		if j, hay := k.porCRC[c.CRC]; c.CRC != 0 && (!hay || strings.Contains(lista[j].Nombre, "[") && !retocado) {
			k.porCRC[c.CRC] = i
		}
		if retocado {
			continue
		}
		if s := claveSerie(c.Serie); s != "" {
			k.porSerie[s] = append(k.porSerie[s], i)
		}
		t := claveTitulo(leerOficial(c.Nombre))
		k.porTitulo[t] = append(k.porTitulo[t], i)
	}
	for _, n := range cajas {
		k.cajas[n] = true
		t := claveTitulo(leerOficial(n))
		k.cajasDe[t] = append(k.cajasDe[t], n)
	}
	return k
}

// reconocer dice qué juego es: por su huella, por su código o, si es una traducción o una
// versión retocada, por el título de su archivo. "" si no está seguro.
func (k *conocidos) reconocer(archivo string, crcs []uint32, serie string) string {
	n := LeerNombre(archivo)
	for _, crc := range crcs {
		if i, ok := k.porCRC[crc]; ok && crc != 0 {
			nombre := k.lista[i].Nombre
			if !strings.Contains(nombre, "[") {
				return nombre
			}
			n = leerOficial(nombre) // retocado: el original de ese título
			break
		}
	}
	if l := k.porSerie[serie]; serie != "" && len(l) > 0 {
		return mejor(k.nombres(l), n.Region)
	}
	t := claveTitulo(n)
	if l := k.porTitulo[t]; len(l) > 0 {
		return mejor(k.nombres(l), n.Region)
	}
	if t = k.parecido(n.Orden); t != "" {
		return mejor(k.nombres(k.porTitulo[t]), n.Region)
	}
	return ""
}

func (k *conocidos) nombres(l []int) []string {
	r := make([]string, len(l))
	for i, x := range l {
		r[i] = k.lista[x].Nombre
	}
	return r
}

// parecido busca un título al que solo le sobre o le falte el final: «Contra III - The Alien
// Wars Restoration», «Doremi Fantasy» (- Milon no…). Con más de un candidato, o si la
// diferencia lleva un número (sería otra entrega), no adivina.
func (k *conocidos) parecido(titulo string) string {
	mio := clave(titulo)
	if len(mio) < 8 {
		return ""
	}
	largo, candidatos := "", []string{}
	palabras := strings.Fields(titulo)
	for i := len(palabras) - 1; i >= 2; i-- { // quitándole palabras al final
		resto := strings.Join(palabras[i:], " ")
		if strings.ContainsFunc(resto, unicode.IsDigit) || reRomano.MatchString(resto) {
			break
		}
		if c := clave(strings.Join(palabras[:i], " ")); len(k.porTitulo[c]) > 0 {
			largo = c
			break
		}
	}
	if largo != "" {
		return largo
	}
	for t, l := range k.porTitulo { // o le falta el subtítulo
		if strings.HasPrefix(t, mio) {
			orden := leerOficial(k.lista[l[0]].Nombre).Orden
			antes, _, hay := strings.Cut(orden, ": ")
			if !hay || clave(antes) != mio {
				continue
			}
			candidatos = append(candidatos, t)
		}
	}
	if len(candidatos) == 1 {
		return candidatos[0]
	}
	return ""
}

var (
	reRomano = regexp.MustCompile(`\b[IVX]+\b`)
	reRaro   = regexp.MustCompile(`\((?:Beta|Proto|Demo|Sample|Aftermarket|Pirate|Unl|Hack|Kiosk|Program|Debug|Possible|Alt|Virtual Console|Disc [2-9])`)
)

// mejor elige entre varias ediciones del mismo juego: la de esa región, o si no la de Estados
// Unidos, la mundial, la de Europa… y nunca una de muestra si hay otra.
func mejor(nombres []string, region string) string {
	puntos := func(n string) int {
		r := leerOficial(n).Region
		p := 9
		if region != "" && r == region {
			p = 0
		} else if region != "" && r != "" && (strings.Contains(r, region) || strings.Contains(region, r)) {
			p = 1
		} else if i := slices.IndexFunc([]string{"Estados Unidos", "Mundial", "Europa", "España", "Japón"}, func(x string) bool { return strings.Contains(r, x) }); i >= 0 {
			p = 2 + i
		}
		if reRaro.MatchString(n) {
			p += 20
		}
		return p
	}
	return slices.MinFunc(nombres, func(a, b string) int {
		if d := puntos(a) - puntos(b); d != 0 {
			return d
		}
		if d := len(a) - len(b); d != 0 {
			return d
		}
		return strings.Compare(a, b)
	})
}

// datosDe junta lo que se sabe de un juego. Lo que no dice su propia ficha se toma de las otras
// ediciones del mismo título: el género o el estudio no cambian con la región.
func (k *conocidos) datosDe(oficial string) Conocido {
	d := Conocido{Nombre: oficial}
	l := k.porTitulo[claveTitulo(leerOficial(oficial))]
	poner := func(c Conocido) {
		if d.Anio == 0 {
			d.Anio = c.Anio
		}
		if d.Genero == "" {
			d.Genero = c.Genero
		}
		if d.Estudio == "" {
			d.Estudio = c.Estudio
		}
		if d.Jugadores == 0 {
			d.Jugadores = c.Jugadores
		}
	}
	for _, i := range l {
		if k.lista[i].Nombre == oficial {
			poner(k.lista[i])
		}
	}
	for _, i := range l {
		if !reRaro.MatchString(k.lista[i].Nombre) {
			poner(k.lista[i])
		}
	}
	d.Genero = generoEnEspanol(d.Genero)
	return d
}

// cajaDe devuelve el nombre de su portada en el servidor ("" si no hay ninguna).
func (k *conocidos) cajaDe(oficial string) string {
	if n := reProhibidos.ReplaceAllString(oficial, "_"); k.cajas[n] {
		return n
	}
	n := leerOficial(oficial)
	if l := k.cajasDe[claveTitulo(n)]; len(l) > 0 {
		return mejor(l, n.Region)
	}
	return ""
}

// En los nombres de las portadas, estos caracteres van como «_».
var reProhibidos = regexp.MustCompile("[&*/:`<>?\\\\|\"]")

// generos: cada base los escribe a su manera («Race, Driving», «Racing / Driving»). Gana la
// primera regla que calce.
var generos = []struct{ contiene, nombre string }{
	{"beat'em", "Beat 'em up"}, {"beat 'em", "Beat 'em up"},
	{"role", "Rol"}, {"rpg", "Rol"},
	{"survival horror", "Terror"},
	{"shoot'em", "Naves"}, {"shoot 'em", "Naves"},
	{"fishing", "Caza y pesca"}, {"hunting", "Caza y pesca"},
	{"fight", "Peleas"},
	{"rac", "Carreras"}, {"driving", "Carreras"}, {"motocross", "Carreras"},
	{"sport", "Deportes"}, {"basketball", "Deportes"}, {"football", "Deportes"}, {"soccer", "Deportes"}, {"wrestling", "Deportes"},
	{"boxing", "Deportes"}, {"tennis", "Deportes"}, {"baseball", "Deportes"}, {"golf", "Deportes"}, {"skate", "Deportes"},
	{"snowboard", "Deportes"}, {"bowling", "Deportes"}, {"rugby", "Deportes"}, {"billiard", "Deportes"}, {"hockey", "Deportes"},
	{"platform", "Plataformas"}, {"plataform", "Plataformas"},
	{"puzzle", "Puzle"}, {"breakout", "Puzle"}, {"thinking", "Puzle"},
	{"strategy", "Estrategia"},
	{"shooter", "Disparos"}, {"gun", "Disparos"},
	{"simulation", "Simulación"},
	{"adventure", "Aventura"}, {"interactive", "Aventura"}, {"novel", "Aventura"},
	{"pinball", "Pinball"},
	{"gambl", "Azar"}, {"casino", "Azar"},
	{"card", "Cartas"}, {"hanafuda", "Cartas"},
	{"board", "Mesa"}, {"mahjong", "Mesa"}, {"shogi", "Mesa"}, {"chess", "Mesa"},
	{"music", "Música"}, {"danc", "Música"},
	{"educat", "Educativo"}, {"quiz", "Preguntas"},
	{"party", "Minijuegos"}, {"mini", "Minijuegos"},
	{"compilation", "Recopilación"},
	{"action", "Acción"},
}

func generoEnEspanol(g string) string {
	g = strings.ToLower(g)
	if g == "" {
		return ""
	}
	for _, r := range generos {
		if strings.Contains(g, r.contiene) {
			return r.nombre
		}
	}
	return "Otros"
}
