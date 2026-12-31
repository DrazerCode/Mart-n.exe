package juegos

import (
	"path/filepath"
	"regexp"
	"strings"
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
// GoodTools, «Doom (U) (V1.1) [!]», y No-Intro, «Doom (USA) (Rev 1)».
var regiones = map[string]string{
	"U": "Estados Unidos", "USA": "Estados Unidos",
	"J": "Japón", "JAPAN": "Japón",
	"E": "Europa", "EUROPE": "Europa",
	"S": "España", "SPAIN": "España",
	"JU": "Japón y Estados Unidos", "JAPAN, USA": "Japón y Estados Unidos",
	"UE": "Estados Unidos y Europa", "USA, EUROPE": "Estados Unidos y Europa",
	"W": "Mundial", "WORLD": "Mundial", "JUE": "Mundial",
	"G": "Alemania", "GERMANY": "Alemania",
	"F": "Francia", "FRANCE": "Francia",
	"I": "Italia", "ITALY": "Italia",
	"B": "Brasil", "BRAZIL": "Brasil",
	"A": "Australia", "AUSTRALIA": "Australia",
	"K": "Corea", "KOREA": "Corea",
}

var (
	reEtiqueta  = regexp.MustCompile(`\s*[(\[]([^)\]]*)[)\]]`)
	reVersion   = regexp.MustCompile(`(?i)^(?:v|rev ?)([0-9A-Z][0-9A-Z.]*)$`)
	reNumero    = regexp.MustCompile(` - v?(\d+\.\d+)$`)
	reTraducido = regexp.MustCompile(`(?i)^t[+-]?(?:spa|esp)`)
	reCola      = regexp.MustCompile(` (?:NTSC|PAL)$`)
	reEsp       = regexp.MustCompile(` (?:Esp|ESP|Español)$`)
	reArticulo  = regexp.MustCompile(`^(.+?), (The|An?|El|La|Los|Las)( - |$)`)
	reAlInicio  = regexp.MustCompile(`^(?:The|An?|El|La|Los|Las) `)
)

// LeerNombre separa el título de las etiquetas del archivo.
func LeerNombre(archivo string) Nombre {
	base := strings.TrimSuffix(archivo, filepath.Ext(archivo))
	var n Nombre
	for _, m := range reEtiqueta.FindAllStringSubmatch(base, -1) {
		e := strings.TrimSpace(m[1])
		if r := regiones[strings.ToUpper(e)]; r != "" && n.Region == "" {
			n.Region = r
		} else if v := reVersion.FindStringSubmatch(e); v != nil {
			n.Version = v[1]
		} else if reTraducido.MatchString(e) {
			n.Espanol = true
		}
	}
	t := strings.TrimSpace(reEtiqueta.ReplaceAllString(base, ""))
	if v := reNumero.FindStringSubmatch(t); v != nil {
		n.Version, t = v[1], strings.TrimSuffix(t, v[0])
	}
	t = reCola.ReplaceAllString(t, "")
	if reEsp.MatchString(t) {
		n.Espanol, t = true, reEsp.ReplaceAllString(t, "")
	}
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
