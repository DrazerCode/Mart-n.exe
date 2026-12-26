package traducir

import (
	"context"
	"encoding/json"
	"fmt"
	"net/http"
	"net/http/httptest"
	"reflect"
	"testing"
)

func falso(t *testing.T) *[]int {
	t.Helper()
	tandas := &[]int{}
	s := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		switch r.Header.Get("Authorization") {
		case "DeepL-Auth-Key buena:fx":
		case "DeepL-Auth-Key gastada:fx":
			w.WriteHeader(456)
			return
		default:
			w.WriteHeader(403)
			return
		}
		if r.URL.Path == "/v2/usage" {
			fmt.Fprint(w, `{"character_count": 1200, "character_limit": 500000}`)
			return
		}
		var p struct {
			Text    []string
			Context string
			Destino string `json:"target_lang"`
		}
		json.NewDecoder(r.Body).Decode(&p)
		if p.Destino != "ES-419" || p.Context == "" {
			t.Errorf("pedido: %+v", p)
		}
		*tandas = append(*tandas, len(p.Text))
		var sale []map[string]string
		for _, x := range p.Text {
			de, texto := "EN", "es:"+x
			if x == "Hola" {
				de = "ES"
			} else if x == "La la la" {
				texto = "la la la"
			}
			sale = append(sale, map[string]string{"detected_source_language": de, "text": texto})
		}
		json.NewEncoder(w).Encode(map[string]any{"translations": sale})
	}))
	t.Cleanup(s.Close)
	antes := URLGratis
	URLGratis = s.URL
	t.Cleanup(func() { URLGratis = antes })
	return tandas
}

func TestLineas(t *testing.T) {
	tandas := falso(t)
	r, err := Lineas(context.Background(), "buena:fx", []string{"One", "", "Two ", "One", "Hola", "La la la"})
	if want := []string{"es:One", "", "es:Two", "es:One", "", ""}; err != nil || !reflect.DeepEqual(r, want) {
		t.Errorf("%q %v", r, err)
	}
	muchas := make([]string, 120)
	for i := range muchas {
		muchas[i] = fmt.Sprint("line ", i)
	}
	if r, err := Lineas(context.Background(), "buena:fx", muchas); err != nil || r[119] != "es:line 119" {
		t.Error(r, err)
	}
	if want := []int{4, 50, 50, 20}; !reflect.DeepEqual(*tandas, want) {
		t.Errorf("tandas: %v", *tandas)
	}
	if _, err := Lineas(context.Background(), "mala:fx", muchas); err != ErrClave {
		t.Error(err)
	}
	if _, err := Lineas(context.Background(), "gastada:fx", muchas); err != ErrCuota {
		t.Error(err)
	}
	if u, err := VerUso(context.Background(), "buena:fx"); err != nil || u.Usados != 1200 || u.Limite != 500000 {
		t.Error(u, err)
	}
}

func TestYaEnEspanol(t *testing.T) {
	for texto, espera := range map[string]bool{
		"Cae la lluvia en el patio y nadie barre las hojas, yo me quedo en la casa sin ti": true,
		"The rain is falling on my window and nobody sweeps the leaves away from me":       false,
		"A chuva cai no meu quintal e eu não sei mais quando você vai voltar pra mim":      false,
		"La pioggia cade sul mio giardino e non so quando tornerai da me":                  false,
		"La la la":      false,
		"雨が降る 夜の街 君を待つ": false,
	} {
		if r := YaEnEspanol([]string{texto}); r != espera {
			t.Errorf("%q: %v", texto, r)
		}
	}
}
