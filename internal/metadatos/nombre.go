package metadatos

import (
	"regexp"
	"strings"
)

var (
	reSeparador = regexp.MustCompile(`\s+[-–—]\s*|\s*[-–—]\s+`) // con un espacio al menos: «Jay-Z» no se parte
	reNumero    = regexp.MustCompile(`^\d{1,3}(\s*[-.)]\s*|\s+)`)
	reSoloNum   = regexp.MustCompile(`^\d{1,3}$`)
)

// ArtistaYTitulo separa «Artista - Título», el nombre de un archivo sin su extensión. Es más
// exigente que AdivinarDeNombre, porque lo que devuelve se escribe solo en el archivo: si no
// está claro, ok es false. conocido dice si ese artista ya está en la Colección (puede ser nil).
func ArtistaYTitulo(nombre string, conocido func(string) bool) (artista, titulo string, ok bool) {
	n := reAdornos.ReplaceAllString(strings.ReplaceAll(nombre, "_", " "), "")
	n = strings.TrimSpace(reEspacios.ReplaceAllString(n, " "))
	partir := func(s string) (string, string, bool) {
		i := reSeparador.FindStringIndex(s)
		if i == nil {
			return "", "", false
		}
		a, t := strings.TrimSpace(s[:i[0]]), strings.TrimSpace(s[i[1]:])
		return a, t, a != "" && t != ""
	}
	a, t, ok := partir(n)
	if !ok {
		return "", "", false
	}
	if reSoloNum.MatchString(a) {
		// «03 - Artista - Título» sí; «03 - Título» no dice el artista (y «424 - Título» es dudoso).
		if a, t, ok = partir(t); !ok {
			return "", "", false
		}
	} else if sin := reNumero.ReplaceAllString(a, ""); sin != a && reNumero.FindString(a) != "" && strings.ContainsAny(reNumero.FindString(a), "-.)") {
		a = sin // «03. Artista - Título». «2 Minutos» se queda como está.
	}
	if conocido != nil && !conocido(a) && conocido(t) {
		return "", "", false // parece «Título - Artista»
	}
	return a, t, a != ""
}
