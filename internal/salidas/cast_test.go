package salidas

import (
	"bufio"
	"context"
	"crypto/ecdsa"
	"crypto/elliptic"
	"crypto/rand"
	"crypto/tls"
	"crypto/x509"
	"encoding/json"
	"io"
	"math/big"
	"net"
	"net/http"
	"sync"
	"testing"
	"time"
)

// Un Chromecast de mentira: responde LAUNCH y LOAD, y viene a buscar el audio por HTTP.
func TestCastContraReceptorFalso(t *testing.T) {
	clave, _ := ecdsa.GenerateKey(elliptic.P256(), rand.Reader)
	plantilla := &x509.Certificate{SerialNumber: big.NewInt(1), NotAfter: time.Now().Add(time.Hour)}
	der, _ := x509.CreateCertificate(rand.Reader, plantilla, plantilla, &clave.PublicKey, clave)
	l, err := tls.Listen("tcp4", "127.0.0.1:0", &tls.Config{Certificates: []tls.Certificate{{Certificate: [][]byte{der}, PrivateKey: clave}}})
	if err != nil {
		t.Fatal(err)
	}
	defer l.Close()
	var mu sync.Mutex
	var vistos []string
	cabecera := make(chan string, 1)
	go func() {
		c, err := l.Accept()
		if err != nil {
			return
		}
		defer c.Close()
		lector := bufio.NewReader(c)
		responder := func(destino, ns string, datos map[string]any) {
			b, _ := json.Marshal(datos)
			c.Write(mensajeCast(destino, origenCast, ns, string(b)))
		}
		for {
			ns, carga, err := leerMensajeCast(lector)
			if err != nil {
				return
			}
			var d map[string]any
			json.Unmarshal([]byte(carga), &d)
			tipo, _ := d["type"].(string)
			mu.Lock()
			vistos = append(vistos, tipo)
			mu.Unlock()
			switch tipo {
			case "LAUNCH":
				responder(receptorCast, ns, map[string]any{"type": "RECEIVER_STATUS", "requestId": d["requestId"],
					"status": map[string]any{"applications": []any{map[string]any{"appId": appMedios, "transportId": "t1", "sessionId": "s1"}}}})
			case "LOAD":
				media := d["media"].(map[string]any)
				go func() {
					r, err := http.Get(media["contentId"].(string))
					if err != nil {
						cabecera <- err.Error()
						return
					}
					b := make([]byte, 4)
					io.ReadFull(r.Body, b)
					cabecera <- string(b)
					io.Copy(io.Discard, r.Body)
				}()
				responder("t1", ns, map[string]any{"type": "MEDIA_STATUS", "requestId": d["requestId"],
					"status": []any{map[string]any{"mediaSessionId": 7}}})
			}
		}
	}()
	puerto := l.Addr().(*net.TCPAddr).Port
	tr, err := Transmitir(context.Background(), Parlante{Protocolo: ProtocoloCast, Nombre: "Falso", IP: "127.0.0.1", Puerto: puerto}, 40, 0)
	if err != nil {
		t.Fatal(err)
	}
	if c := <-cabecera; c != "RIFF" {
		t.Fatalf("el flujo debía empezar con RIFF: %q", c)
	}
	tr.Escribir(make([]int16, 4410))
	tr.Pausar()
	tr.Reanudar()
	tr.Volumen(70)
	tr.Cerrar()
	time.Sleep(200 * time.Millisecond)
	mu.Lock()
	defer mu.Unlock()
	quiero := map[string]bool{"CONNECT": false, "LAUNCH": false, "SET_VOLUME": false, "LOAD": false, "PAUSE": false, "PLAY": false, "STOP": false}
	for _, v := range vistos {
		if _, ok := quiero[v]; ok {
			quiero[v] = true
		}
	}
	for k, ok := range quiero {
		if !ok {
			t.Errorf("faltó %s (llegaron %v)", k, vistos)
		}
	}
}

func TestFormatosDLNA(t *testing.T) {
	f := formatosDe("http-get:*:audio/mpeg:*,http-get:*:audio/L16;rate=44100;channels=2:DLNA.ORG_PN=LPCM,http-get:*:video/mp4:*")
	if len(f) != 2 || f[0] != "audio/mpeg" || f[1] != "audio/l16" {
		t.Fatalf("formatos: %v", f)
	}
	if v, err := formatoDLNA(f); v != "l16" || err != nil {
		t.Fatalf("debía elegir L16: %q %v", v, err)
	}
	if _, err := formatoDLNA([]string{"audio/mpeg"}); err == nil {
		t.Fatal("solo MP3 debía dar error")
	}
	if v, _ := formatoDLNA(nil); v != "wav" {
		t.Fatal("sin datos debía probar WAV")
	}
}
