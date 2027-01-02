package juegos

import (
	"path/filepath"
	"regexp"
	"slices"
	"strings"
	"unicode"

	"golang.org/x/text/unicode/norm"
)

// Nombre es lo que se alcanza a saber de un juego por el nombre de su archivo.
type Nombre struct {
	Titulo  string // «The Legend of Zelda: A Link to the Past»
	Orden   string // «Legend of Zelda: A Link to the Past»
	Region  string
	Version string
	Espanol bool
}

// Los archivos suelen llevar entre paréntesis la región y la versión, en dos estilos:
// GoodTools, «Doom (U) (V1.1) [!]», y No-Intro, «Doom (USA) (Rev 1)», que es el de las bases.
var regiones = map[string]string{
	"U": "Estados Unidos", "USA": "Estados Unidos",
	"J": "Japón", "JAPAN": "Japón",
	"E": "Europa", "EUROPE": "Europa",
	"S": "España", "SPAIN": "España",
	"JU": "Japón y Estados Unidos",
	"UE": "Estados Unidos y Europa",
	"W":  "Mundial", "WORLD": "Mundial", "JUE": "Mundial",
	"G": "Alemania", "GERMANY": "Alemania",
	"F": "Francia", "FRANCE": "Francia",
	"I": "Italia", "ITALY": "Italia",
	"B": "Brasil", "BRAZIL": "Brasil",
	"A": "Australia", "AUSTRALIA": "Australia",
	"K": "Corea", "KOREA": "Corea",
	"CANADA": "Canadá", "CHINA": "China", "ASIA": "Asia", "TAIWAN": "Taiwán", "RUSSIA": "Rusia",
	"NETHERLANDS": "Países Bajos", "SWEDEN": "Suecia", "PORTUGAL": "Portugal", "SCANDINAVIA": "Escandinavia",
}

// regionDe entiende también varias juntas: «Japan, USA» → «Japón y Estados Unidos».
func regionDe(etiqueta string) string {
	var l []string
	for _, p := range strings.Split(strings.ToUpper(etiqueta), ", ") {
		r := regiones[p]
		if r == "" {
			return ""
		}
		l = append(l, r)
	}
	if len(l) > 1 {
		return strings.Join(l[:len(l)-1], ", ") + " y " + l[len(l)-1]
	}
	return l[0]
}

var (
	reEtiqueta  = regexp.MustCompile(`\s*[(\[]([^)\]]*)[)\]]`)
	reVersion   = regexp.MustCompile(`(?i)^(?:v|rev ?)([0-9A-Z][0-9A-Z.]*)$`)
	reNumero    = regexp.MustCompile(` - v?(\d+\.\d+)$`)
	reTraducido = regexp.MustCompile(`(?i)^t[+-]?(?:spa|esp|es)\b`)
	reIdiomas   = regexp.MustCompile(`^[A-Z][a-z](?:[-+,][A-Z][a-z]+)*$`)
	reCola      = regexp.MustCompile(` (?:NTSC|PAL)$`)
	reEsp       = regexp.MustCompile(` (?:Esp|ESP|Español)$`)
	reArticulo  = regexp.MustCompile(`^(.+?), (The|An?|El|La|Los|Las)( - |$)`)
	reAlInicio  = regexp.MustCompile(`^(?:The|An?|El|La|Los|Las) `)
)

// LeerNombre separa el título de las etiquetas del archivo.
func LeerNombre(archivo string) Nombre {
	return leerOficial(strings.TrimSuffix(archivo, filepath.Ext(archivo)))
}

// leerOficial hace lo mismo con un nombre sin extensión, como los de las bases.
func leerOficial(base string) Nombre {
	var n Nombre
	for _, m := range reEtiqueta.FindAllStringSubmatch(base, -1) {
		e := strings.TrimSpace(m[1])
		if r := regionDe(e); r != "" {
			if n.Region == "" {
				n.Region = r
			}
		} else if v := reVersion.FindStringSubmatch(e); v != nil {
			n.Version = v[1]
		} else if reTraducido.MatchString(e) || reIdiomas.MatchString(e) && slices.Contains(strings.FieldsFunc(e, func(r rune) bool { return !unicode.IsLetter(r) }), "Es") {
			n.Espanol = true
		}
	}
	n.Espanol = n.Espanol || n.Region == "España"
	t := strings.TrimSpace(reEtiqueta.ReplaceAllString(base, ""))
	if v := reNumero.FindStringSubmatch(t); v != nil {
		n.Version, t = v[1], strings.TrimSuffix(t, v[0])
	}
	t = reCola.ReplaceAllString(t, "")
	if reEsp.MatchString(t) {
		n.Espanol, t = true, reEsp.ReplaceAllString(t, "")
	}
	// El servidor de portadas no puede usar «&» en sus archivos.
	t = strings.ReplaceAll(t, " _ ", " & ")
	if t == "" { // todo eran etiquetas: mejor el nombre tal cual
		t = base
	}
	// «Legend of Zelda, The - A Link…» → «The Legend of Zelda: A Link…»
	if m := reArticulo.FindStringSubmatch(t); m != nil {
		t = m[2] + " " + m[1] + m[3] + t[len(m[0]):]
	}
	n.Titulo = strings.Replace(t, " - ", ": ", 1)
	n.Orden = reAlInicio.ReplaceAllString(n.Titulo, "")
	return n
}

// claveTitulo deja solo letras y números, para comparar títulos escritos de distinta forma:
// «Sky Blazer» y «Skyblazer», «Magical Popn» y «Magical Pop'n», «Pocky & Rocky» y «Pocky _ Rocky».
func claveTitulo(n Nombre) string { return clave(n.Orden) }

func clave(s string) string {
	s = strings.ReplaceAll(strings.ToLower(s), " and ", " ")
	var b strings.Builder
	for _, r := range norm.NFD.String(s) {
		if unicode.IsLetter(r) || unicode.IsDigit(r) {
			b.WriteRune(r)
		}
	}
	return b.String()
}
