package salidas

// flujo.go: la música en vivo por HTTP, para los aparatos que la vienen a buscar
// (Google Cast y DLNA). La app abre un pequeño servidor en la red local y le da al
// aparato una dirección como http://192.168.1.20:41234/vivo/<clave>.wav
//
// La primera vez, Windows pregunta si se permite que Martín.exe use la red: hay
// que aceptar (red privada); si no, el aparato no puede entrar.
//
// Formatos:
//   - .wav: PCM de 16 bits dentro de un RIFF «infinito» (Chromecast, la mayoría de DLNA).
//   - .l16: PCM crudo big endian (audio/L16), el formato «oficial» de DLNA.
//
// Se manda al ritmo real (con 0,2 s de adelanto): el aparato junta su propio colchón.
// Se declara un largo enorme en vez de usar «chunked», que muchas radios no entienden.

import (
	"context"
	"crypto/rand"
	"encoding/binary"
	"encoding/hex"
	"fmt"
	"net"
	"net/http"
	"strings"
	"sync"
	"time"
)

const (
	largoFalso   = 0x7FFF0000 // bytes que se dicen tener (≈ 3 h 20 min de audio)
	trozoFlujo   = 2205       // cuadros por escritura (0,05 s)
	adelantoHTTP = 200 * time.Millisecond
)

var servidorFlujos struct {
	sync.Mutex
	escucha net.Listener
	flujos  map[string]*flujo
}

type flujo struct {
	t       *Transmision
	formato string // "wav" o "l16"
	mu      sync.Mutex
	turno   int       // cada pedido nuevo deja fuera al anterior
	ultimo  time.Time // última vez que el aparato estuvo leyendo
}

// publicar deja la transmisión disponible por HTTP y devuelve la dirección que hay
// que darle al aparato (con la IP de este PC que ese aparato puede alcanzar).
func publicar(t *Transmision, ipAparato, formato string) (url string, clave string, err error) {
	s := &servidorFlujos
	s.Lock()
	defer s.Unlock()
	if s.escucha == nil {
		l, err := net.Listen("tcp4", ":0")
		if err != nil {
			return "", "", err
		}
		s.escucha = l
		s.flujos = map[string]*flujo{}
		go http.Serve(l, http.HandlerFunc(servirFlujo))
	}
	local, err := ipHacia(ipAparato)
	if err != nil {
		return "", "", err
	}
	b := make([]byte, 8)
	rand.Read(b)
	clave = hex.EncodeToString(b)
	s.flujos[clave] = &flujo{t: t, formato: formato, ultimo: time.Now()}
	puerto := s.escucha.Addr().(*net.TCPAddr).Port
	return fmt.Sprintf("http://%s:%d/vivo/%s.%s", local, puerto, clave, formato), clave, nil
}

func retirar(clave string) {
	s := &servidorFlujos
	s.Lock()
	delete(s.flujos, clave)
	s.Unlock()
}

// leyendo: ¿el aparato pidió el flujo hace poco? (para notar si se desconectó)
func leyendo(clave string, hace time.Duration) bool {
	s := &servidorFlujos
	s.Lock()
	f := s.flujos[clave]
	s.Unlock()
	if f == nil {
		return false
	}
	f.mu.Lock()
	defer f.mu.Unlock()
	return time.Since(f.ultimo) < hace
}

// ipHacia: la IP de este PC por la que se llega al aparato (el PC puede tener varias).
func ipHacia(ip string) (string, error) {
	c, err := net.Dial("udp4", net.JoinHostPort(ip, "9"))
	if err != nil {
		return "", err
	}
	defer c.Close()
	return c.LocalAddr().(*net.UDPAddr).IP.String(), nil
}

func tipoDe(formato string) string {
	if formato == "l16" {
		return "audio/L16;rate=44100;channels=2"
	}
	return "audio/wav"
}

func servirFlujo(w http.ResponseWriter, r *http.Request) {
	nombre := strings.TrimPrefix(r.URL.Path, "/vivo/")
	clave, _, _ := strings.Cut(nombre, ".")
	s := &servidorFlujos
	s.Lock()
	f := s.flujos[clave]
	s.Unlock()
	if f == nil {
		http.NotFound(w, r)
		return
	}
	cab := w.Header()
	cab.Set("Content-Type", tipoDe(f.formato))
	cab.Set("Content-Length", fmt.Sprint(largoFalso))
	cab.Set("Accept-Ranges", "none")
	cab.Set("Cache-Control", "no-cache")
	cab.Set("transferMode.dlna.org", "Streaming")
	cab.Set("contentFeatures.dlna.org", "DLNA.ORG_OP=00;DLNA.ORG_CI=0;DLNA.ORG_FLAGS=01700000000000000000000000000000")
	if r.Method == http.MethodHead {
		return
	}
	f.mu.Lock()
	f.turno++
	turno := f.turno
	f.ultimo = time.Now()
	f.mu.Unlock()

	if f.formato == "wav" {
		if _, err := w.Write(cabeceraWAV(largoFalso - 44)); err != nil {
			return
		}
	}
	muestras := make([]int16, trozoFlujo*2)
	bytes := make([]byte, len(muestras)*2)
	partida := time.Now()
	var mandados int64
	ctx := r.Context()
	for {
		// En pausa no se manda nada: el aparato se queda con lo que tenía y, al
		// reanudar, sigue sin saltos. El ritmo se vuelve a medir desde ahí.
		if f.t.pausada.Load() {
			select {
			case <-ctx.Done():
				return
			case <-f.t.fin:
				return
			case <-time.After(50 * time.Millisecond):
			}
			f.mu.Lock()
			vigente := f.turno == turno
			f.ultimo = time.Now()
			f.mu.Unlock()
			if !vigente {
				return
			}
			partida, mandados = time.Now(), 0
			continue
		}
		f.mu.Lock()
		vigente := f.turno == turno
		f.ultimo = time.Now()
		f.mu.Unlock()
		if !vigente || ctx.Err() != nil {
			return
		}
		select {
		case <-f.t.fin:
			return
		default:
		}
		n := f.t.leer(muestras)
		for i, m := range muestras[:n] {
			if f.formato == "l16" {
				binary.BigEndian.PutUint16(bytes[i*2:], uint16(m))
			} else {
				binary.LittleEndian.PutUint16(bytes[i*2:], uint16(m))
			}
		}
		if _, err := w.Write(bytes[:n*2]); err != nil {
			return
		}
		if fl, ok := w.(http.Flusher); ok {
			fl.Flush()
		}
		mandados += int64(n / 2)
		debe := time.Duration(float64(mandados) / frecuencia * float64(time.Second))
		if espera := debe - time.Since(partida) - adelantoHTTP; espera > 0 {
			select {
			case <-ctx.Done():
				return
			case <-time.After(espera):
			}
		}
	}
}

// cabeceraWAV: RIFF/WAVE, PCM 16 bits estéreo 44,1 kHz, con «datos» bytes de audio.
func cabeceraWAV(datos uint32) []byte {
	b := make([]byte, 44)
	copy(b[0:], "RIFF")
	binary.LittleEndian.PutUint32(b[4:], 36+datos)
	copy(b[8:], "WAVEfmt ")
	binary.LittleEndian.PutUint32(b[16:], 16)
	binary.LittleEndian.PutUint16(b[20:], 1) // PCM
	binary.LittleEndian.PutUint16(b[22:], 2) // estéreo
	binary.LittleEndian.PutUint32(b[24:], frecuencia)
	binary.LittleEndian.PutUint32(b[28:], frecuencia*4)
	binary.LittleEndian.PutUint16(b[32:], 4)
	binary.LittleEndian.PutUint16(b[34:], 16)
	copy(b[36:], "data")
	binary.LittleEndian.PutUint32(b[40:], datos)
	return b
}

// esperarLector: espera (hasta «plazo») a que el aparato empiece a leer el flujo.
func esperarLector(ctx context.Context, clave string, desde time.Time, plazo time.Duration) bool {
	limite := time.Now().Add(plazo)
	for time.Now().Before(limite) {
		s := &servidorFlujos
		s.Lock()
		f := s.flujos[clave]
		s.Unlock()
		if f != nil {
			f.mu.Lock()
			ok := f.turno > 0 && f.ultimo.After(desde)
			f.mu.Unlock()
			if ok {
				return true
			}
		}
		select {
		case <-ctx.Done():
			return false
		case <-time.After(200 * time.Millisecond):
		}
	}
	return false
}
