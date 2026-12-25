package acordes

// sumar4: y += a·p + b·q + c·r + d·s (en Go está en sumar4.go, para entenderlo). Es donde el
// modelo gasta casi todo su tiempo. Usa solo SSE, que tienen todos los procesadores de 64 bits.
func sumar4(y []float32, a, b, c, d float32, p, q, r, s []float32) {
	n := len(y)
	if n == 0 {
		return
	}
	_, _, _, _ = p[n-1], q[n-1], r[n-1], s[n-1] // que nunca lea fuera de lugar
	sumar4SSE(&y[0], &p[0], &q[0], &r[0], &s[0], n, a, b, c, d)
}

//go:noescape
func sumar4SSE(y, p, q, r, s *float32, n int, a, b, c, d float32)
