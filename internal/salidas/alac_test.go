package salidas

import (
	"bytes"
	"testing"
)

func TestALACSinComprimir(t *testing.T) {
	m := make([]int16, CuadrosPorPaquete*2)
	m[0], m[1] = 0x1234, -2
	b := alacSinComprimir(m)
	// 23 bits de cabecera + 352·2·16 de muestras + 3 de fin = 11290 bits → 1412 bytes
	if len(b) != (23+CuadrosPorPaquete*32+3+7)/8 {
		t.Fatalf("largo %d", len(b))
	}
	// Cabecera: 001 0000 000000000000 0 00 1 → primeros 3 bytes 0x20 0x00 0x02,
	// y la primera muestra empieza en el bit 23.
	if !bytes.Equal(b[:3], []byte{0x20, 0x00, 0x02}) {
		t.Errorf("cabecera % x", b[:3])
	}
	// 0x1234 desplazado 1 bit: el último bit del byte 2 es el bit alto de la muestra.
	if b[3] != 0x24 || b[4] != 0x69 { // …y el último bit del byte 4 es el primero de la siguiente (−2 = 0xFFFE)
		t.Errorf("muestra % x", b[3:5])
	}
	// Con menos cuadros, lleva el tamaño.
	if c := alacSinComprimir(make([]int16, 20)); c[2]&0x10 == 0 {
		t.Errorf("sin marca de tamaño: % x", c[:4])
	}
}

func TestNombreRAOP(t *testing.T) {
	if n := nombreRAOP(`AABBCCDDEEFF@HomePod\ de\ la\ pieza`); n != "HomePod de la pieza" {
		t.Errorf("%q", n)
	}
	if c := (Parlante{Modelo: "AudioAccessory5,1"}).Clase(); c != "HomePod mini" {
		t.Errorf("%q", c)
	}
}
