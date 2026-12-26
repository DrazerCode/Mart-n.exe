// Package traducir traduce textos cortos, línea por línea, con DeepL. No depende del resto de la app.
//
// La idea viene del traductor de libros de Martin (Proyecto EPUB). Aquí basta con lo mínimo: una
// letra son unas 40 líneas. Cada línea se traduce por separado, para que siga calzando con la
// música, pero DeepL recibe además la letra completa como contexto, que no se cobra.
package traducir

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"strings"
	"time"
)

// Las claves gratuitas terminan en «:fx» y usan otra dirección. Se pueden cambiar en las pruebas.
var (
	URLGratis = "https://api-free.deepl.com"
	URLPro    = "https://api.deepl.com"
)

var (
	ErrClave = errors.New("DeepL no aceptó la clave: revísala en Ajustes")
	ErrCuota = errors.New("se acabaron los caracteres de este mes en DeepL")
)

const porPedido = 50 // máximo de textos que acepta DeepL a la vez

// Uso del mes, en caracteres.
type Uso struct {
	Usados int64 `json:"usados"`
	Limite int64 `json:"limite"`
}

func pedir(ctx context.Context, clave, metodo, ruta string, cuerpo, respuesta any) error {
	base := URLPro
	if strings.HasSuffix(clave, ":fx") {
		base = URLGratis
	}
	var datos io.Reader
	if cuerpo != nil {
		b, err := json.Marshal(cuerpo)
		if err != nil {
			return err
		}
		datos = bytes.NewReader(b)
	}
	ctx, cancelar := context.WithTimeout(ctx, 30*time.Second)
	defer cancelar()
	p, err := http.NewRequestWithContext(ctx, metodo, base+ruta, datos)
	if err != nil {
		return err
	}
	p.Header.Set("Authorization", "DeepL-Auth-Key "+clave)
	p.Header.Set("Content-Type", "application/json")
	r, err := http.DefaultClient.Do(p)
	if err != nil {
		return errors.New("no se pudo llegar a DeepL: revisa tu conexión")
	}
	defer r.Body.Close()
	switch r.StatusCode {
	case http.StatusOK:
		return json.NewDecoder(io.LimitReader(r.Body, 4<<20)).Decode(respuesta)
	case http.StatusUnauthorized, http.StatusForbidden:
		return ErrClave
	case 456: // así avisa DeepL que se llegó al límite del plan
		return ErrCuota
	case http.StatusTooManyRequests, http.StatusServiceUnavailable:
		return errors.New("DeepL está ocupado: prueba en un rato")
	}
	return fmt.Errorf("DeepL respondió con el error %d", r.StatusCode)
}

// VerUso sirve también para saber si la clave es buena.
func VerUso(ctx context.Context, clave string) (Uso, error) {
	var r struct {
		Usados int64 `json:"character_count"`
		Limite int64 `json:"character_limit"`
	}
	err := pedir(ctx, clave, http.MethodGet, "/v2/usage", nil, &r)
	return Uso{r.Usados, r.Limite}, err
}

// Lineas traduce al español latinoamericano. Devuelve una traducción por línea; queda "" en las
// vacías y en las que ya estaban en español. Una línea repetida (el coro) se manda una sola vez.
func Lineas(ctx context.Context, clave string, lineas []string) ([]string, error) {
	var unicas []string
	lugar := map[string]int{}
	for _, l := range lineas {
		l = strings.TrimSpace(l)
		if _, ya := lugar[l]; l == "" || ya {
			continue
		}
		lugar[l] = len(unicas)
		unicas = append(unicas, l)
	}
	contexto := strings.Join(unicas, "\n")
	hechas := make([]string, 0, len(unicas))
	for i := 0; i < len(unicas); i += porPedido {
		tanda := unicas[i:min(i+porPedido, len(unicas))]
		var r struct {
			Translations []struct {
				De   string `json:"detected_source_language"`
				Text string `json:"text"`
			} `json:"translations"`
		}
		err := pedir(ctx, clave, http.MethodPost, "/v2/translate", map[string]any{
			"text": tanda, "target_lang": "ES-419", "context": contexto, "split_sentences": "0", "preserve_formatting": true,
		}, &r)
		if err != nil {
			return nil, err
		}
		if len(r.Translations) != len(tanda) {
			return nil, errors.New("DeepL devolvió una respuesta incompleta")
		}
		for k, t := range r.Translations {
			texto := strings.TrimSpace(t.Text)
			if t.De == "ES" || strings.EqualFold(texto, tanda[k]) {
				texto = ""
			}
			hechas = append(hechas, texto)
		}
	}
	r := make([]string, len(lineas))
	for i, l := range lineas {
		if k, ok := lugar[strings.TrimSpace(l)]; ok {
			r[i] = hechas[k]
		}
	}
	return r, nil
}

// YaEnEspanol: a ojo, por las palabras más comunes de cada idioma. Evita gastar caracteres en
// letras que no hace falta traducir; si duda, dice que no.
func YaEnEspanol(lineas []string) bool {
	es := conjunto("el la los las un una de del que y en no me te se mi tu su con por para como más pero si ya yo tú es está cuando todo sin porque quiero soy vida amor hay ni lo le al esta este ser fue sé así")
	otras := conjunto("the and you to it is that my in of for on be with this your are i'm don't what so all we me can just but not she he " + // inglés
		"não você eu uma meu minha com pra mais quando é são seu sua do da no na um ao os as " + // portugués
		"je tu les des est pas dans une pour que mon ma avec sur qui il elle " + // francés
		"di che non il per sono una mi ti ho del con " + // italiano
		"ich und nicht du die der das ist mir")
	a, b, total := 0, 0, 0
	for _, l := range lineas {
		for _, p := range strings.FieldsFunc(strings.ToLower(l), func(r rune) bool { return strings.ContainsRune(" ,.;:!?¡¿()\"“”«»…-—", r) }) {
			total++
			if es[p] {
				a++
			}
			if otras[p] {
				b++
			}
		}
	}
	return total >= 8 && a*100 >= total*22 && a*2 > b*3
}

func conjunto(s string) map[string]bool {
	m := map[string]bool{}
	for _, p := range strings.Fields(s) {
		m[p] = true
	}
	return m
}
