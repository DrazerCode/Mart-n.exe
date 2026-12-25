//go:build !amd64

package acordes

// sumar4: y += a·p + b·q + c·r + d·s. En los procesadores Intel y AMD se usa sumar4_amd64.s,
// que hace exactamente lo mismo de a cuatro números por vez.
func sumar4(y []float32, a, b, c, d float32, p, q, r, s []float32) {
	n := len(y)
	p, q, r, s = p[:n], q[:n], r[:n], s[:n]
	for i := range y {
		y[i] += a*p[i] + b*q[i] + c*r[i] + d*s[i]
	}
}
