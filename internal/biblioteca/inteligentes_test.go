package biblioteca

import "testing"

func TestListasInteligentes(t *testing.T) {
	b := abrir(t)
	b.AgregarCarpeta(copiarMusica(t))
	b.Leer(nil)
	todas, _ := b.TodasLasCanciones()
	porTitulo := map[string]Cancion{}
	for _, c := range todas {
		porTitulo[c.Titulo] = c
	}
	c1, c2 := porTitulo["Canción 1"], porTitulo["Canción 2"] // Los Prisioneros, 1984, Rock

	if err := b.Calificar(c1.ID, 6); err == nil {
		t.Error("6 estrellas no debería aceptarse")
	}
	b.Calificar(c1.ID, 5)
	b.Calificar(c2.ID, 3)
	b.RegistrarEscucha(c2.ID)

	contar := func(r Reglas) []int64 {
		t.Helper()
		l, err := b.ProbarReglas(r)
		if err != nil {
			t.Fatalf("%+v: %v", r, err)
		}
		return idsDe(l)
	}
	una := func(campo, op, valor string) Reglas {
		return Reglas{Reglas: []Regla{{Campo: campo, Op: op, Valor: valor}}, Orden: "titulo"}
	}

	if got := contar(una("calificacion", "es al menos", "4")); !iguales(got, []int64{c1.ID}) {
		t.Errorf("≥ 4 estrellas: %v", got)
	}
	if got := contar(una("calificacion", "sin calificar", "")); len(got) != 3 {
		t.Errorf("sin calificar: %v", got)
	}
	if got := contar(una("genero", "es", "rock")); len(got) != 2 {
		t.Errorf("género rock (sin importar mayúsculas): %v", got)
	}
	if got := contar(una("artista", "contiene", "prision")); len(got) != 2 {
		t.Errorf("artista contiene: %v", got)
	}
	if got := contar(Reglas{Reglas: []Regla{{Campo: "anio", Op: "está entre", Valor: "1990", Hasta: "1980"}}}); len(got) != 2 {
		t.Errorf("año entre (al revés): %v", got)
	}
	if got := contar(una("escuchada", "nunca", "")); len(got) != 4 {
		t.Errorf("nunca escuchadas: %v", got)
	}
	if got := contar(una("escuchada", "en los últimos", "7")); !iguales(got, []int64{c2.ID}) {
		t.Errorf("escuchadas esta semana: %v", got)
	}
	if got := contar(una("agregada", "en los últimos", "1")); len(got) != 5 {
		t.Errorf("agregadas hoy: %v", got)
	}

	// «todas» y «cualquiera», límite y orden.
	dos := []Regla{{Campo: "calificacion", Op: "es al menos", Valor: "3"}, {Campo: "escuchas", Op: "al menos", Valor: "1"}}
	if got := contar(Reglas{Modo: "todas", Reglas: dos}); !iguales(got, []int64{c2.ID}) {
		t.Errorf("todas: %v", got)
	}
	if got := contar(Reglas{Modo: "cualquiera", Reglas: dos, Orden: "estrellas"}); !iguales(got, []int64{c1.ID, c2.ID}) {
		t.Errorf("cualquiera, por estrellas: %v", got)
	}
	if got := contar(Reglas{Modo: "cualquiera", Reglas: dos, Orden: "estrellas", Limite: 1}); !iguales(got, []int64{c1.ID}) {
		t.Errorf("límite 1: %v", got)
	}

	// Reglas mal hechas.
	for _, r := range []Reglas{{}, una("anio", "es", "mil"), una("color", "es", "rojo"), una("genero", "mayor que", "x")} {
		if _, err := b.ProbarReglas(r); err == nil {
			t.Errorf("debería fallar: %+v", r)
		}
	}

	// Guardar, ver en Listas() y cambiar reglas.
	id, err := b.CrearListaInteligente("Rock con estrellas", Reglas{Reglas: []Regla{{Campo: "genero", Op: "es", Valor: "Rock"}}})
	if err != nil {
		t.Fatal(err)
	}
	listas, _ := b.Listas()
	l := listas[len(listas)-1]
	if l.Tipo != TipoInteligente || l.Canciones != 2 || l.DuracionMs == 0 || len(l.Portadas) != 1 {
		t.Errorf("lista inteligente en Listas(): %+v", l)
	}
	b.CambiarReglas(id, una("calificacion", "es", "5"))
	if canciones, _ := b.CancionesDeLista(id); !iguales(idsDe(canciones), []int64{c1.ID}) {
		t.Errorf("tras cambiar reglas: %v", idsDe(canciones))
	}
	if _, err := b.AgregarALista(id, []int64{c2.ID}); err == nil {
		t.Error("a una inteligente no se agregan canciones a mano")
	}
	if err := b.CambiarReglas(listas[0].ID, una("calificacion", "es", "5")); err == nil {
		t.Error("Pendientes no tiene reglas")
	}
}
