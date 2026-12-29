package extraer

import (
	"context"
	"errors"
	"testing"
)

func TestLista(t *testing.T) {
	const pl, v = "PLabcDEF_12-3456", "abcDEF_12-3"
	for u, debe := range map[string][2]string{
		"https://www.youtube.com/playlist?list=" + pl:             {pl, ""},
		"music.youtube.com/playlist?list=" + pl + "&si=x":         {pl, ""},
		"https://www.youtube.com/watch?v=" + v + "&list=" + pl:    {pl, v},
		"https://youtu.be/" + v + "?list=" + pl:                   {pl, v},
		"https://www.youtube.com/watch?v=" + v:                    {},
		"https://www.youtube.com/playlist?list=WL":                {},
		"https://www.youtube.com/playlist?list=--exec%20calc.exe": {},
		"https://youtube.com.malo.cl/playlist?list=" + pl:         {},
		"hola": {},
	} {
		if l, w := Lista(u); l != debe[0] || w != debe[1] {
			t.Errorf("%s: %q %q", u, l, w)
		}
	}
}

func TestLeerLista(t *testing.T) {
	l, err := leerLista([]byte(`{"_type":"playlist","id":"PL","title":"Openings","channel":"Yo","playlist_count":7,"entries":[
		{"id":"aaaaaaaaaa1","title":"Los Uno - Tema (Official Video)","duration":90,"channel":"Canal"},
		{"id":"aaaaaaaaaa1","title":"Repetido","duration":90},
		{"id":"aaaaaaaaaa2","title":"[Private video]","duration":null},
		{"id":"aaaaaaaaaa3","title":"En directo","live_status":"is_live","duration":null},
		{"id":"aaaaaaaaaa4","title":"[Demo] Otro","duration":60.5,"channel":"Banda - Topic"}]}`))
	if err != nil || l.Titulo != "Openings" || l.Canal != "Yo" || l.Total != 7 || l.Faltan != 2 || len(l.Videos) != 2 ||
		l.Videos[0] != (VideoLista{"aaaaaaaaaa1", "Tema", "Los Uno", 90000}) || l.Videos[1].Artista != "Banda" || l.Videos[1].DuracionMs != 60500 {
		t.Errorf("%+v %v", l, err)
	}
	// Un mix que YouTube no entregó: responde solo con el video.
	l, err = leerLista([]byte(`{"id":"aaaaaaaaaa1","title":"X - Y","duration":10,"channel":"C"}`))
	if err != nil || l.Total != 1 || len(l.Videos) != 1 || l.Videos[0].Titulo != "Y" {
		t.Errorf("%+v %v", l, err)
	}
	if _, err := leerLista([]byte(`{"_type":"playlist","entries":[]}`)); err == nil {
		t.Error("vacía debía fallar")
	}
}

func TestBloqueo(t *testing.T) {
	for _, d := range []string{"ERROR: [youtube] x: Sign in to confirm you're not a bot", "ERROR: HTTP Error 429: Too Many Requests"} {
		if e := explicar(context.Background(), d, nil); !errors.Is(e, ErrBloqueo) {
			t.Errorf("%s: %v", d, e)
		}
	}
	if e := explicar(context.Background(), "ERROR: x: Private video", nil); errors.Is(e, ErrBloqueo) {
		t.Error("un video privado no es un bloqueo")
	}
}
