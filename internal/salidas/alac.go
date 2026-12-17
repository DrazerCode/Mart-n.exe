package salidas

// ALAC «sin comprimir»: el formato más simple que entienden todos los parlantes
// AirPlay 1. Cada paquete lleva 352 cuadros estéreo de 16 bits tal cual, con una
// cabecera de 23 bits delante y una marca de fin de 3 bits al final (por eso las
// muestras no quedan alineadas a bytes).

// CuadrosPorPaquete: tamaño fijo de los paquetes de audio (lo anuncia el SDP).
const CuadrosPorPaquete = 352

type escritorBits struct {
	b   []byte
	pos uint // bits escritos
}

func (e *escritorBits) escribir(valor uint32, bits uint) {
	for i := int(bits) - 1; i >= 0; i-- {
		if e.pos%8 == 0 {
			e.b = append(e.b, 0)
		}
		if valor>>uint(i)&1 == 1 {
			e.b[len(e.b)-1] |= 1 << (7 - e.pos%8)
		}
		e.pos++
	}
}

// alacSinComprimir arma un cuadro ALAC con muestras estéreo intercaladas (I, D, I, D…).
// Si trae menos de 352 cuadros se indica el tamaño en la cabecera.
func alacSinComprimir(muestras []int16) []byte {
	cuadros := len(muestras) / 2
	e := &escritorBits{b: make([]byte, 0, cuadros*4+8)}
	e.escribir(1, 3) // canales − 1 (estéreo)
	e.escribir(0, 4) // sin uso
	e.escribir(0, 12)
	conTamano := uint32(0)
	if cuadros != CuadrosPorPaquete {
		conTamano = 1
	}
	e.escribir(conTamano, 1)
	e.escribir(0, 2) // sin uso
	e.escribir(1, 1) // «no comprimido»
	if conTamano == 1 {
		e.escribir(uint32(cuadros), 32)
	}
	for _, m := range muestras {
		e.escribir(uint32(uint16(m)), 16) // big endian
	}
	e.escribir(7, 3) // fin
	return e.b
}
