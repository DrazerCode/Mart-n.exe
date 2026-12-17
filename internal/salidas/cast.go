package salidas

// Google Cast (Chromecast, parlantes Google Nest, TV con Google TV, grupos de parlantes).
//
// El protocolo (CASTV2): una conexión TLS al puerto 8009 por la que van mensajes
// cortos, cada uno con un largo de 4 bytes y un «CastMessage» de protobuf (se arma a
// mano: son 7 campos). Casi todo el contenido es JSON. Pasos:
//
//  1. CONNECT al receptor («receiver-0») y PING/PONG cada 5 s para seguir vivos.
//  2. LAUNCH de la app de medios por defecto de Google (CC1AD845).
//  3. CONNECT a esa app y LOAD con la dirección del flujo en vivo (flujo.go).
//  4. Volumen con SET_VOLUME; al terminar, STOP de la app.
//
// El aparato pide el audio a la app por HTTP y junta su propio colchón (unos
// segundos): pausar o cambiar de canción se nota con ese retraso.

import (
	"bufio"
	"context"
	"crypto/tls"
	"encoding/binary"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net"
	"strconv"
	"strings"
	"sync"
	"time"

	"github.com/grandcat/zeroconf"
)

const (
	nsConexion   = "urn:x-cast:com.google.cast.tp.connection"
	nsLatido     = "urn:x-cast:com.google.cast.tp.heartbeat"
	nsReceptor   = "urn:x-cast:com.google.cast.receiver"
	nsMedios     = "urn:x-cast:com.google.cast.media"
	appMedios    = "CC1AD845" // «Default Media Receiver» de Google
	origenCast   = "sender-martin"
	receptorCast = "receiver-0"
)

// parlanteCast: un anuncio «_googlecast._tcp» → aparato Cast.
func parlanteCast(e *zeroconf.ServiceEntry) (Parlante, bool) {
	ip, ok := ipDe(e)
	if !ok {
		return Parlante{}, false
	}
	datos := txt(e)
	nombre := datos["fn"]
	if nombre == "" {
		nombre = strings.ReplaceAll(e.Instance, `\ `, " ")
	}
	p := Parlante{Protocolo: ProtocoloCast, Nombre: nombre, Modelo: datos["md"], IP: ip, Puerto: e.Port, Datos: datos}
	p.Tipo = p.Modelo
	if p.Tipo == "" {
		p.Tipo = "Google Cast"
	}
	return p, true
}

type destinoCast struct {
	t          *Transmision
	conn       net.Conn
	escribir   sync.Mutex
	pedido     int
	esperas    map[int]chan map[string]any
	mu         sync.Mutex
	sesion     string  // sessionId de la app lanzada
	transporte string  // transportId de la app (a quién se le mandan las órdenes de medios)
	medio      float64 // mediaSessionId de lo que suena
	clave      string  // del flujo HTTP
	url        string
	ctx        context.Context
}

func conectarCast(ctx context.Context, t *Transmision, volumen float64) (destino, error) {
	p := t.Parlante
	d := net.Dialer{Timeout: 5 * time.Second}
	conn, err := tls.DialWithDialer(&d, "tcp", net.JoinHostPort(p.IP, strconv.Itoa(p.Puerto)),
		&tls.Config{InsecureSkipVerify: true}) // los Cast usan certificados propios, no de una autoridad
	if err != nil {
		return nil, err
	}
	c := &destinoCast{t: t, conn: conn, esperas: map[int]chan map[string]any{}, ctx: ctx}
	go c.escuchar(ctx)
	if err := c.preparar(ctx, volumen); err != nil {
		c.conn.Close()
		if c.clave != "" {
			retirar(c.clave)
		}
		return nil, err
	}
	go c.latir(ctx)
	return c, nil
}

func (c *destinoCast) preparar(ctx context.Context, volumen float64) error {
	if err := c.mandar(receptorCast, nsConexion, map[string]any{"type": "CONNECT"}); err != nil {
		return err
	}
	// Lanzar la app de medios y esperar a que aparezca en el estado del receptor.
	r, err := c.pedir(ctx, receptorCast, nsReceptor, map[string]any{"type": "LAUNCH", "appId": appMedios})
	if err != nil {
		return err
	}
	transporte, sesion := appEnEstado(r)
	for intento := 0; transporte == "" && intento < 10; intento++ {
		time.Sleep(500 * time.Millisecond)
		if r, err = c.pedir(ctx, receptorCast, nsReceptor, map[string]any{"type": "GET_STATUS"}); err != nil {
			return err
		}
		transporte, sesion = appEnEstado(r)
	}
	if transporte == "" {
		return errors.New("el aparato no abrió el reproductor")
	}
	c.sesion, c.transporte = sesion, transporte
	if err := c.mandar(transporte, nsConexion, map[string]any{"type": "CONNECT"}); err != nil {
		return err
	}
	if err := c.Volumen(volumen); err != nil {
		return err
	}
	url, clave, err := publicar(c.t, c.t.Parlante.IP, "wav")
	if err != nil {
		return err
	}
	c.clave, c.url = clave, url
	return c.cargar(ctx)
}

// cargar pide al aparato que toque el flujo en vivo (y espera a que lo venga a buscar).
// Volver a cargar es la forma de que bote lo que tenía guardado.
func (c *destinoCast) cargar(ctx context.Context) error {
	desde := time.Now()
	r, err := c.pedir(ctx, c.transporte, nsMedios, map[string]any{
		"type":     "LOAD",
		"autoplay": true,
		"media": map[string]any{
			"contentId":   c.url,
			"contentType": "audio/wav",
			"streamType":  "LIVE",
			"metadata":    map[string]any{"metadataType": 3, "title": "Martín.exe"},
		},
	})
	if err != nil {
		return err
	}
	if tipo, _ := r["type"].(string); tipo == "LOAD_FAILED" || tipo == "LOAD_CANCELLED" || tipo == "INVALID_REQUEST" {
		return fmt.Errorf("el aparato no aceptó el audio (%s)", tipo)
	}
	if estados, _ := r["status"].([]any); len(estados) > 0 {
		if e, ok := estados[0].(map[string]any); ok {
			c.medio, _ = e["mediaSessionId"].(float64)
		}
	}
	if !esperarLector(ctx, c.clave, desde, 10*time.Second) {
		return errors.New("el aparato no vino a buscar el audio (¿Windows bloqueó la conexión? Hay que permitir Martín.exe en redes privadas)")
	}
	return nil
}

// appEnEstado: transportId y sessionId de la app de medios en un RECEIVER_STATUS.
func appEnEstado(r map[string]any) (transporte, sesion string) {
	estado, _ := r["status"].(map[string]any)
	apps, _ := estado["applications"].([]any)
	for _, a := range apps {
		app, _ := a.(map[string]any)
		if app["appId"] == appMedios {
			transporte, _ = app["transportId"].(string)
			sesion, _ = app["sessionId"].(string)
		}
	}
	return
}

func (c *destinoCast) Volumen(pct float64) error {
	return c.mandar(receptorCast, nsReceptor, map[string]any{
		"type": "SET_VOLUME", "requestId": c.nuevoPedido(),
		"volume": map[string]any{"level": max(0, min(pct, 100)) / 100},
	})
}

// Vaciar: Cast no tiene «botar lo guardado»; se vuelve a cargar el flujo, así lo
// nuevo (otra canción, otro punto) se oye apenas el aparato junta su colchón.
func (c *destinoCast) Vaciar() error { return c.cargar(c.ctx) }

// Pausar y Reanudar: el aparato se detiene al tiro y luego sigue desde ahí.
func (c *destinoCast) Pausar() error   { return c.ordenMedio("PAUSE") }
func (c *destinoCast) Reanudar() error { return c.ordenMedio("PLAY") }

func (c *destinoCast) ordenMedio(tipo string) error {
	if c.medio == 0 {
		return nil
	}
	return c.mandar(c.transporte, nsMedios, map[string]any{"type": tipo, "mediaSessionId": c.medio, "requestId": c.nuevoPedido()})
}
func (c *destinoCast) Retraso() float64 { return 0 }

func (c *destinoCast) Cerrar() error {
	if c.sesion != "" {
		c.mandar(receptorCast, nsReceptor, map[string]any{"type": "STOP", "sessionId": c.sesion, "requestId": c.nuevoPedido()})
	}
	retirar(c.clave)
	return c.conn.Close()
}

// latir: PING cada 5 s; si la conexión muere, la transmisión queda en error.
func (c *destinoCast) latir(ctx context.Context) {
	for {
		select {
		case <-ctx.Done():
			return
		case <-time.After(5 * time.Second):
		}
		if err := c.mandar(receptorCast, nsLatido, map[string]any{"type": "PING"}); err != nil {
			if ctx.Err() == nil {
				c.t.terminar(errCorte)
			}
			return
		}
	}
}

func (c *destinoCast) nuevoPedido() int {
	c.mu.Lock()
	defer c.mu.Unlock()
	c.pedido++
	return c.pedido
}

// pedir manda un mensaje con requestId y espera la respuesta que lo nombra.
func (c *destinoCast) pedir(ctx context.Context, destino, ns string, datos map[string]any) (map[string]any, error) {
	id := c.nuevoPedido()
	datos["requestId"] = id
	ch := make(chan map[string]any, 1)
	c.mu.Lock()
	c.esperas[id] = ch
	c.mu.Unlock()
	defer func() {
		c.mu.Lock()
		delete(c.esperas, id)
		c.mu.Unlock()
	}()
	if err := c.mandar(destino, ns, datos); err != nil {
		return nil, err
	}
	select {
	case r := <-ch:
		return r, nil
	case <-ctx.Done():
		return nil, ctx.Err()
	case <-time.After(8 * time.Second):
		return nil, fmt.Errorf("%s: el aparato no respondió", datos["type"])
	}
}

func (c *destinoCast) mandar(destino, ns string, datos map[string]any) error {
	carga, err := json.Marshal(datos)
	if err != nil {
		return err
	}
	msj := mensajeCast(origenCast, destino, ns, string(carga))
	c.escribir.Lock()
	defer c.escribir.Unlock()
	c.conn.SetWriteDeadline(time.Now().Add(5 * time.Second))
	_, err = c.conn.Write(msj)
	return err
}

// escuchar lee todo lo que manda el aparato: responde PING y entrega respuestas.
func (c *destinoCast) escuchar(ctx context.Context) {
	l := bufio.NewReader(c.conn)
	for {
		ns, carga, err := leerMensajeCast(l)
		if err != nil {
			if ctx.Err() == nil {
				c.t.terminar(errCorte)
			}
			return
		}
		var datos map[string]any
		if json.Unmarshal([]byte(carga), &datos) != nil {
			continue
		}
		tipo, _ := datos["type"].(string)
		switch {
		case ns == nsLatido && tipo == "PING":
			c.mandar(receptorCast, nsLatido, map[string]any{"type": "PONG"})
		case ns == nsConexion && tipo == "CLOSE":
			// La app se cerró desde otro lado (alguien eligió otra cosa en el aparato).
			if ctx.Err() == nil {
				c.t.terminar(errors.New("el aparato cerró la conexión"))
			}
		}
		if id, ok := datos["requestId"].(float64); ok && id > 0 {
			c.mu.Lock()
			ch := c.esperas[int(id)]
			c.mu.Unlock()
			if ch != nil {
				select {
				case ch <- datos:
				default:
				}
			}
		}
	}
}

// ---------- CastMessage (protobuf a mano) ----------
//
//	1 protocol_version (varint, 0) · 2 source_id · 3 destination_id · 4 namespace
//	5 payload_type (varint, 0 = texto) · 6 payload_utf8

func mensajeCast(origen, destino, ns, carga string) []byte {
	var b []byte
	b = append(b, 0x08, 0x00)
	b = campoTexto(b, 2, origen)
	b = campoTexto(b, 3, destino)
	b = campoTexto(b, 4, ns)
	b = append(b, 0x28, 0x00)
	b = campoTexto(b, 6, carga)
	largo := make([]byte, 4)
	binary.BigEndian.PutUint32(largo, uint32(len(b)))
	return append(largo, b...)
}

func campoTexto(b []byte, campo int, s string) []byte {
	b = binary.AppendUvarint(b, uint64(campo<<3|2))
	b = binary.AppendUvarint(b, uint64(len(s)))
	return append(b, s...)
}

// leerMensajeCast devuelve el namespace y el texto (payload_utf8) de un mensaje.
func leerMensajeCast(l *bufio.Reader) (ns, carga string, err error) {
	var largo [4]byte
	if _, err = io.ReadFull(l, largo[:]); err != nil {
		return
	}
	n := binary.BigEndian.Uint32(largo[:])
	if n > 1<<20 {
		return "", "", errors.New("mensaje Cast demasiado grande")
	}
	b := make([]byte, n)
	if _, err = io.ReadFull(l, b); err != nil {
		return
	}
	for len(b) > 0 {
		clave, k := binary.Uvarint(b)
		if k <= 0 {
			return "", "", errors.New("mensaje Cast mal formado")
		}
		b = b[k:]
		switch clave & 7 {
		case 0:
			_, k = binary.Uvarint(b)
			if k <= 0 {
				return "", "", errors.New("mensaje Cast mal formado")
			}
			b = b[k:]
		case 2:
			m, k := binary.Uvarint(b)
			if k <= 0 || uint64(len(b)-k) < m {
				return "", "", errors.New("mensaje Cast mal formado")
			}
			v := string(b[k : k+int(m)])
			b = b[k+int(m):]
			switch clave >> 3 {
			case 4:
				ns = v
			case 6:
				carga = v
			}
		default:
			return "", "", errors.New("mensaje Cast con campo desconocido")
		}
	}
	return ns, carga, nil
}
