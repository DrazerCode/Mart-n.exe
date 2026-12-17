package salidas

// Conexión AirPlay 1 (RAOP) con un parlante, paso a paso:
//
//	1. RTSP por TCP: OPTIONS → ANNOUNCE (SDP: ALAC 44,1 kHz estéreo) → SETUP → RECORD.
//	2. Tres puertos UDP:
//	   - audio: paquetes RTP con 352 cuadros ALAC sin comprimir;
//	   - control: cada segundo un paquete «sync» que dice qué instante del audio suena
//	     ahora; el parlante pide por aquí los paquetes perdidos y se reenvían;
//	   - tiempo: el parlante pregunta la hora (tipo NTP) y se le responde. Los HomePod
//	     preguntan DURANTE el SETUP: si nadie contesta, responden «520 Origin Error».
//	3. TEARDOWN al terminar.
//
// La línea de tiempo (como pyatv): el reloj RTP parte de la hora actual y avanza con
// cada paquete enviado; el audio se manda al ritmo real y el parlante lo reproduce con
// una latencia fija para tener colchón ante pérdidas de la red WiFi: 1,5 s como
// pyatv, o menos si se elige (Sonido › Retraso). Si el parlante pide un mínimo
// (cabecera Audio-Latency), se respeta.

import (
	"bufio"
	"context"
	"crypto/rand"
	"encoding/binary"
	"errors"
	"fmt"
	"io"
	"math"
	"net"
	"strconv"
	"strings"
	"sync"
	"time"
)

const (
	frecuencia     = 44100
	LatenciaNormal = 22050 + frecuencia     // en cuadros: 1,5 s (como pyatv)
	adelanto       = 100 * time.Millisecond // cuánto se adelanta el envío a lo que va sonando
	agenteRTSP     = "AirPlay/550.10"
)

// Sesion es una conexión abierta con un parlante.
type Sesion struct {
	rtsp   net.Conn
	lector *bufio.Reader
	cseq   int
	uri    string
	sesion string // «Session» que entrega el SETUP
	dacp   string
	remoto string
	local  string

	audio, control, tiempo *net.UDPConn
	puertoControl          int // puerto de control del parlante
	ssrc                   uint32
	latencia               uint64 // cuadros entre que se manda un paquete y que suena

	mu          sync.Mutex
	seq         uint16
	inicio      uint64            // cuadro (en el reloj de la hora actual) en que partió la sesión
	cabeza      uint64            // cuadro del próximo paquete
	enviados    map[uint16][]byte // últimos paquetes, para reenviar los perdidos
	primeroSync bool
	cerrada     bool
}

// Conectar abre la sesión y deja el parlante listo para recibir audio.
// «latencia» en cuadros (0 = LatenciaNormal).
func Conectar(ctx context.Context, p Parlante, latencia uint64) (*Sesion, error) {
	if p.PideClave() {
		return nil, errors.New("el parlante pide contraseña")
	}
	d := net.Dialer{Timeout: 5 * time.Second}
	c, err := d.DialContext(ctx, "tcp", net.JoinHostPort(p.IP, strconv.Itoa(p.Puerto)))
	if err != nil {
		return nil, err
	}
	if latencia == 0 {
		latencia = LatenciaNormal
	}
	s := &Sesion{rtsp: c, lector: bufio.NewReader(c), enviados: map[uint16][]byte{}, primeroSync: true, latencia: latencia}
	s.local = c.LocalAddr().(*net.TCPAddr).IP.String()
	s.remoto = c.RemoteAddr().(*net.TCPAddr).IP.String()
	s.dacp = fmt.Sprintf("%016X", aleatorio64())
	s.uri = fmt.Sprintf("rtsp://%s/%d", s.local, uint32(aleatorio64()))
	s.ssrc = uint32(aleatorio64())
	s.seq = uint16(aleatorio64())
	if err := s.preparar(ctx); err != nil {
		s.cerrarTodo()
		return nil, err
	}
	return s, nil
}

func (s *Sesion) preparar(ctx context.Context) error {
	// Puertos locales de control y tiempo (los elige el sistema).
	var err error
	if s.control, err = net.ListenUDP("udp", &net.UDPAddr{IP: net.ParseIP(s.local)}); err != nil {
		return err
	}
	if s.tiempo, err = net.ListenUDP("udp", &net.UDPAddr{IP: net.ParseIP(s.local)}); err != nil {
		return err
	}
	go s.responderHora()

	if _, err := s.pedir("OPTIONS", "*", nil, "", nil); err != nil {
		return err
	}
	sdp := fmt.Sprintf("v=0\r\no=iTunes %s 0 IN IP4 %s\r\ns=iTunes\r\nc=IN IP4 %s\r\nt=0 0\r\n"+
		"m=audio 0 RTP/AVP 96\r\na=rtpmap:96 AppleLossless\r\n"+
		"a=fmtp:96 %d 0 16 40 10 14 2 255 0 0 %d\r\n",
		s.uri[strings.LastIndex(s.uri, "/")+1:], s.local, s.remoto, CuadrosPorPaquete, frecuencia)
	if _, err := s.pedir("ANNOUNCE", s.uri, nil, "application/sdp", []byte(sdp)); err != nil {
		return err
	}
	r, err := s.pedir("SETUP", s.uri, map[string]string{
		"Transport": fmt.Sprintf("RTP/AVP/UDP;unicast;interleaved=0-1;mode=record;control_port=%d;timing_port=%d",
			puerto(s.control), puerto(s.tiempo)),
	}, "", nil)
	if err != nil {
		return err
	}
	s.sesion = r.cabeceras["session"]
	s.respetarMinimo(r)
	opciones := map[string]string{}
	for _, o := range strings.Split(r.cabeceras["transport"], ";") {
		if k, v, ok := strings.Cut(o, "="); ok {
			opciones[k] = v
		}
	}
	servidor, _ := strconv.Atoi(opciones["server_port"])
	s.puertoControl, _ = strconv.Atoi(opciones["control_port"])
	if servidor == 0 {
		return fmt.Errorf("el parlante no dio puerto de audio (%q)", r.cabeceras["transport"])
	}
	if s.audio, err = net.DialUDP("udp", nil, &net.UDPAddr{IP: net.ParseIP(s.remoto), Port: servidor}); err != nil {
		return err
	}
	go s.atenderControl()

	s.inicio = ntpACuadro(ntpAhora())
	s.cabeza = s.inicio
	r, err = s.pedir("RECORD", s.uri, map[string]string{
		"Range":    "npt=0-",
		"Session":  s.sesion,
		"RTP-Info": fmt.Sprintf("seq=%d;rtptime=%d", s.seq, s.rtpTime()),
	}, "", nil)
	if err != nil {
		return err
	}
	s.respetarMinimo(r)
	return nil
}

// respetarMinimo: si el parlante dice cuánta latencia necesita (Audio-Latency, en
// cuadros) y es más de la elegida, se usa la suya.
func (s *Sesion) respetarMinimo(r respuesta) {
	if n, err := strconv.ParseUint(strings.TrimSpace(r.cabeceras["audio-latency"]), 10, 64); err == nil && n > s.latencia {
		s.latencia = n
	}
}

// Latencia en segundos (la que quedó tras hablar con el parlante).
func (s *Sesion) Latencia() float64 { return float64(s.latencia) / frecuencia }

// Volumen en porcentaje (0 = silencio, 100 = máximo). AirPlay usa dB de −30 a 0 (−144 = mudo).
func (s *Sesion) Volumen(pct float64) error {
	db := -144.0
	if pct > 0 {
		db = -30 + 30*math.Min(pct, 100)/100
	}
	_, err := s.pedir("SET_PARAMETER", s.uri, map[string]string{"Session": s.sesion}, "text/parameters",
		[]byte(fmt.Sprintf("volume: %.6f\r\n", db)))
	return err
}

var errCerrada = errors.New("la conexión con el parlante se cerró")

// Vaciar (FLUSH) le pide al parlante que bote lo que tiene guardado y aún no suena.
func (s *Sesion) Vaciar() error {
	s.mu.Lock()
	info := fmt.Sprintf("seq=%d;rtptime=%d", s.seq, s.rtpTime())
	s.mu.Unlock()
	_, err := s.pedir("FLUSH", s.uri, map[string]string{"Session": s.sesion, "RTP-Info": info}, "", nil)
	return err
}

// Mantener avisa al parlante que la sesión sigue viva (POST /feedback, como pyatv
// cada 25 s). Sin esto algunos parlantes cortan la sesión al rato.
// noSabe = el parlante no conoce /feedback (no hace falta repetirlo).
func (s *Sesion) Mantener() (noSabe bool, err error) {
	r, err := s.pedir("POST", "/feedback", nil, "", nil)
	if err != nil && r.codigo != 0 {
		return true, nil
	}
	return false, err
}

// Enviar manda audio al ritmo real. «leer» llena el búfer con muestras estéreo
// intercaladas (44,1 kHz, 16 bits) y devuelve cuántas escribió; 0 = se acabó.
// Al terminar sigue mandando silencio durante la latencia, para que suene hasta el final.
func (s *Sesion) Enviar(ctx context.Context, leer func([]int16) int) error {
	buf := make([]int16, CuadrosPorPaquete*2)
	sync := time.NewTicker(time.Second)
	defer sync.Stop()
	s.enviarSync()
	partida := time.Now()
	var mandados uint64
	silencio := 0
	for {
		select {
		case <-ctx.Done():
			return ctx.Err()
		case <-sync.C:
			s.enviarSync()
		default:
		}
		n := 0
		if silencio == 0 {
			n = leer(buf)
		}
		if n == 0 {
			if uint64(silencio) >= s.latencia {
				return nil
			}
			clear(buf)
			n = len(buf)
			silencio += CuadrosPorPaquete
		}
		if err := s.enviarPaquete(buf[:n-n%2]); err != nil {
			return err
		}
		mandados += uint64(n / 2)
		// Ritmo real: se adelanta apenas (adelanto) a lo que va sonando. Todo lo que
		// se adelante aquí se suma al retraso con que se oye.
		debe := time.Duration(float64(mandados) / frecuencia * float64(time.Second))
		if espera := debe - time.Since(partida) - adelanto; espera > 0 {
			select {
			case <-ctx.Done():
				return ctx.Err()
			case <-time.After(espera):
			}
		}
	}
}

func (s *Sesion) enviarPaquete(muestras []int16) error {
	s.mu.Lock()
	cab := make([]byte, 12, 12+len(muestras)*2+8)
	cab[0] = 0x80
	cab[1] = 0x60
	if len(s.enviados) == 0 {
		cab[1] = 0xE0 // marca del primer paquete
	}
	binary.BigEndian.PutUint16(cab[2:], s.seq)
	binary.BigEndian.PutUint32(cab[4:], s.rtpTime())
	binary.BigEndian.PutUint32(cab[8:], s.ssrc)
	paquete := append(cab, alacSinComprimir(muestras)...)
	s.enviados[s.seq] = paquete
	delete(s.enviados, s.seq-1000) // se guardan los últimos 1.000 (≈ 8 s)
	s.seq++
	s.cabeza += uint64(len(muestras) / 2)
	s.mu.Unlock()
	_, err := s.audio.Write(paquete)
	return err
}

// rtpTime: instante RTP del próximo paquete (la cabeza, corrida por la latencia).
func (s *Sesion) rtpTime() uint32 { return uint32(s.cabeza - s.inicio + s.latencia) }

func (s *Sesion) enviarSync() {
	s.mu.Lock()
	p := make([]byte, 20)
	p[0] = 0x80
	if s.primeroSync {
		p[0] = 0x90
		s.primeroSync = false
	}
	p[1] = 0xD4
	binary.BigEndian.PutUint16(p[2:], 7)
	ahora := s.rtpTime()
	binary.BigEndian.PutUint32(p[4:], ahora-uint32(s.latencia))
	binary.BigEndian.PutUint64(p[8:], cuadroANTP(s.cabeza))
	binary.BigEndian.PutUint32(p[16:], ahora)
	s.mu.Unlock()
	if s.puertoControl > 0 {
		s.control.WriteToUDP(p, &net.UDPAddr{IP: net.ParseIP(s.remoto), Port: s.puertoControl})
	}
}

// atenderControl reenvía los paquetes que el parlante dice que perdió.
func (s *Sesion) atenderControl() {
	b := make([]byte, 1500)
	for {
		n, desde, err := s.control.ReadFromUDP(b)
		if err != nil {
			return
		}
		if n < 8 || b[1]&0x7F != 0x55 {
			continue
		}
		primero := binary.BigEndian.Uint16(b[4:])
		cuantos := binary.BigEndian.Uint16(b[6:])
		for i := uint16(0); i < cuantos && i < 100; i++ {
			s.mu.Lock()
			p := s.enviados[primero+i]
			s.mu.Unlock()
			if p != nil {
				s.control.WriteToUDP(append([]byte{0x80, 0xD6, 0, 1}, p...), desde)
			}
		}
	}
}

// responderHora contesta las preguntas de hora del parlante (tipo 0x52 → respuesta 0x53).
func (s *Sesion) responderHora() {
	b := make([]byte, 128)
	for {
		n, desde, err := s.tiempo.ReadFromUDP(b)
		if err != nil {
			return
		}
		if n < 32 || b[1]&0x7F != 0x52 {
			continue
		}
		ahora := ntpAhora()
		r := make([]byte, 32)
		r[0] = b[0]
		r[1] = 0xD3
		binary.BigEndian.PutUint16(r[2:], 7)
		copy(r[8:16], b[24:32]) // hora de envío de la pregunta
		binary.BigEndian.PutUint64(r[16:], ahora)
		binary.BigEndian.PutUint64(r[24:], ahora)
		s.tiempo.WriteToUDP(r, desde)
	}
}

// Cerrar termina la sesión (TEARDOWN) y suelta los puertos.
func (s *Sesion) Cerrar() error {
	s.mu.Lock()
	if s.cerrada {
		s.mu.Unlock()
		return nil
	}
	s.cerrada = true
	s.mu.Unlock()
	_, err := s.pedir("TEARDOWN", s.uri, map[string]string{"Session": s.sesion}, "", nil)
	s.cerrarTodo()
	return err
}

func (s *Sesion) cerrarTodo() {
	for _, c := range []*net.UDPConn{s.audio, s.control, s.tiempo} {
		if c != nil {
			c.Close()
		}
	}
	s.rtsp.Close()
}

// ---------- RTSP ----------

type respuesta struct {
	codigo    int
	cabeceras map[string]string // en minúsculas
	cuerpo    []byte
}

func (s *Sesion) pedir(metodo, uri string, extra map[string]string, tipo string, cuerpo []byte) (respuesta, error) {
	// Ninguna pregunta espera para siempre: si el parlante no contesta en 6 s, es error.
	s.rtsp.SetDeadline(time.Now().Add(6 * time.Second))
	defer s.rtsp.SetDeadline(time.Time{})
	s.cseq++
	var b strings.Builder
	fmt.Fprintf(&b, "%s %s RTSP/1.0\r\nCSeq: %d\r\nUser-Agent: %s\r\nDACP-ID: %s\r\nActive-Remote: %d\r\nClient-Instance: %s\r\n",
		metodo, uri, s.cseq, agenteRTSP, s.dacp, uint32(aleatorioFijo(s.dacp)), s.dacp)
	for k, v := range extra {
		fmt.Fprintf(&b, "%s: %s\r\n", k, v)
	}
	if tipo != "" {
		fmt.Fprintf(&b, "Content-Type: %s\r\n", tipo)
	}
	if len(cuerpo) > 0 {
		fmt.Fprintf(&b, "Content-Length: %d\r\n", len(cuerpo))
	}
	b.WriteString("\r\n")
	if _, err := io.WriteString(s.rtsp, b.String()); err != nil {
		return respuesta{}, err
	}
	if len(cuerpo) > 0 {
		if _, err := s.rtsp.Write(cuerpo); err != nil {
			return respuesta{}, err
		}
	}
	r, err := leerRespuesta(s.lector)
	if err != nil {
		return r, fmt.Errorf("%s: %w", metodo, err)
	}
	if r.codigo != 200 {
		return r, fmt.Errorf("%s: el parlante respondió %d", metodo, r.codigo)
	}
	return r, nil
}

func leerRespuesta(l *bufio.Reader) (respuesta, error) {
	r := respuesta{cabeceras: map[string]string{}}
	linea, err := l.ReadString('\n')
	if err != nil {
		return r, err
	}
	partes := strings.Fields(linea)
	if len(partes) < 2 {
		return r, fmt.Errorf("respuesta rara: %q", linea)
	}
	r.codigo, _ = strconv.Atoi(partes[1])
	for {
		linea, err = l.ReadString('\n')
		if err != nil {
			return r, err
		}
		linea = strings.TrimRight(linea, "\r\n")
		if linea == "" {
			break
		}
		if k, v, ok := strings.Cut(linea, ":"); ok {
			r.cabeceras[strings.ToLower(strings.TrimSpace(k))] = strings.TrimSpace(v)
		}
	}
	if n, _ := strconv.Atoi(r.cabeceras["content-length"]); n > 0 {
		r.cuerpo = make([]byte, n)
		if _, err := io.ReadFull(l, r.cuerpo); err != nil {
			return r, err
		}
	}
	return r, nil
}

// ---------- Hora ----------

// ntpAhora: hora actual en formato NTP (segundos desde 1900 en los 32 bits altos).
func ntpAhora() uint64 {
	t := time.Now()
	seg := uint64(t.Unix()) + 0x83AA7E80
	frac := uint64(t.Nanosecond()) << 32 / 1e9
	return seg<<32 | frac
}

func ntpACuadro(ntp uint64) uint64 { return (ntp >> 16) * frecuencia >> 16 }
func cuadroANTP(c uint64) uint64   { return (c << 16) / frecuencia << 16 }
func puerto(c *net.UDPConn) int    { return c.LocalAddr().(*net.UDPAddr).Port }
func aleatorio64() uint64 {
	var b [8]byte
	rand.Read(b[:])
	return binary.BigEndian.Uint64(b[:])
}

// aleatorioFijo: Active-Remote debe ser el mismo en toda la sesión; se deriva del DACP-ID.
func aleatorioFijo(dacp string) uint64 {
	v, _ := strconv.ParseUint(dacp[:8], 16, 64)
	return v
}
