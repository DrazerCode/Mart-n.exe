package app

import "testing"

// El aviso con que WebView2 dice que partió bien no es un error: no se anota ni se cuenta.
func TestRegistroSoloErrores(t *testing.T) {
	IniciarRegistro(t.TempDir())
	t.Cleanup(func() {
		reg.mu.Lock()
		defer reg.mu.Unlock()
		reg.archivo.Close() // si no, Windows no deja borrar la carpeta de la prueba
		reg.archivo = nil
	})
	w := escritor{"go"}
	w.Write([]byte("[WebView2] Environment created successfully\n"))
	w.Write([]byte("[WebView2] Focus failed: The parameter is incorrect.\n"))
	if r := (&Servicio{}).Registro(); r.Cantidad != 1 {
		t.Fatalf("anotados: %d %v, se esperaba 1", r.Cantidad, r.Ultimos)
	}
}
