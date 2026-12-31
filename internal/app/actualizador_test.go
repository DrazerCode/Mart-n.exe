package app

import (
	"testing"
	"time"
)

func TestEspera(t *testing.T) {
	quiero := []time.Duration{30, 1, 2, 4, 8, 16, 30, 30}
	for fallas, min := range quiero {
		if e := espera(fallas); e != min*time.Minute {
			t.Errorf("con %d fallas: %v", fallas, e)
		}
	}
	if espera(1000) != cadaCuanto {
		t.Error("tras muchas fallas debe quedar en lo normal")
	}
}
