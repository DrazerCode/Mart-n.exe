package metadatos

import "testing"

func TestArtistaYTitulo(t *testing.T) {
	conocido := func(s string) bool { return s == "Los Inventados" }
	for nombre, q := range map[string][2]string{
		"Los Inventados - Una canción":                   {"Los Inventados", "Una canción"},
		"Otra Banda - Una canción (Official Video)":      {"Otra Banda", "Una canción"},
		"Otra Banda - Una canción - En vivo ft. Alguien": {"Otra Banda", "Una canción - En vivo ft. Alguien"},
		"Otra Banda- Una canción":                        {"Otra Banda", "Una canción"},
		"Jay-Zeta - Una-Dos":                             {"Jay-Zeta", "Una-Dos"},
		"2 Minutos - Uno":                                {"2 Minutos", "Uno"},
		"03 - Otra Banda - Una canción":                  {"Otra Banda", "Una canción"},
		"03. Otra Banda - Una canción":                   {"Otra Banda", "Una canción"},
		"03 - Una canción":                               {},
		"424 - Una canción":                              {},
		"Una canción":                                    {},
		"Jay-Zeta":                                       {},
		"Una canción - Los Inventados":                   {},
		" - Una canción":                                 {},
	} {
		a, ti, ok := ArtistaYTitulo(nombre, conocido)
		if !ok {
			a, ti = "", ""
		}
		if a != q[0] || ti != q[1] || ok != (q[0] != "") {
			t.Errorf("%q → %q, %q, %v", nombre, a, ti, ok)
		}
	}
}
