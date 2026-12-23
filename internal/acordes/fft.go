package acordes

import (
	"math"
	"math/cmplx"
)

// fft: transformada rápida de Fourier (radix 2) para un largo fijo, potencia de 2.
type fft struct {
	orden []int
	giros []complex128
}

func nuevaFFT(n int) *fft {
	f := &fft{orden: make([]int, n), giros: make([]complex128, n/2)}
	for i, j := 0, 0; i < n; i++ {
		f.orden[i] = j
		bit := n >> 1
		for ; bit > 0 && j&bit != 0; bit >>= 1 {
			j ^= bit
		}
		j |= bit
	}
	for i := range f.giros {
		f.giros[i] = cmplx.Exp(complex(0, -2*math.Pi*float64(i)/float64(n)))
	}
	return f
}

// calcular reemplaza x por su transformada.
func (f *fft) calcular(x []complex128) {
	n := len(x)
	for i, j := range f.orden {
		if i < j {
			x[i], x[j] = x[j], x[i]
		}
	}
	for m := 2; m <= n; m <<= 1 {
		mitad, paso := m/2, n/m
		for i := 0; i < n; i += m {
			for k := 0; k < mitad; k++ {
				a, b := x[i+k], x[i+k+mitad]*f.giros[k*paso]
				x[i+k], x[i+k+mitad] = a+b, a-b
			}
		}
	}
}
