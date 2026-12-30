package musica

import "testing"

func TestUrlGoogle(t *testing.T) {
	if u := urlGoogle("Los Ángeles & Yo", false); u != "https://www.google.com/search?q=Los+%C3%81ngeles+%26+Yo" {
		t.Error(u)
	}
	if u := urlGoogle("disco", true); u != "https://www.google.com/search?q=disco&udm=2" {
		t.Error(u)
	}
}
