package salidas

// DLNA / UPnP (radios WiFi, equipos de música, TV, receptores de audio).
//
//  1. Buscar: se pregunta por la red (SSDP, multicast 239.255.255.250:1900) quién
//     sabe reproducir («MediaRenderer»). Cada uno responde con la dirección de su
//     descripción (XML): nombre, modelo y dónde recibe órdenes.
//  2. Qué formatos acepta: ConnectionManager › GetProtocolInfo (lista «Sink»).
//  3. Tocar: AVTransport › SetAVTransportURI (la dirección del flujo en vivo,
//     flujo.go) y luego Play. Volumen: RenderingControl › SetVolume (0 a 100).
//
// Las órdenes son SOAP (XML por HTTP POST).

import (
	"bytes"
	"context"
	"encoding/xml"
	"errors"
	"fmt"
	"html"
	"io"
	"net"
	"net/http"
	"net/url"
	"strings"
	"sync"
	"time"
)

const (
	servAVTransport = "urn:schemas-upnp-org:service:AVTransport:1"
	servRendering   = "urn:schemas-upnp-org:service:RenderingControl:1"
	servConexiones  = "urn:schemas-upnp-org:service:ConnectionManager:1"
)

var clienteDLNA = &http.Client{Timeout: 4 * time.Second}

// buscarDLNA manda la pregunta SSDP y lee las respuestas hasta que se acabe el contexto.
func buscarDLNA(ctx context.Context, agregar func(Parlante)) error {
	c, err := net.ListenUDP("udp4", &net.UDPAddr{})
	if err != nil {
		return err
	}
	defer c.Close()
	grupo := &net.UDPAddr{IP: net.IPv4(239, 255, 255, 250), Port: 1900}
	for _, st := range []string{"urn:schemas-upnp-org:device:MediaRenderer:1", servAVTransport} {
		msj := "M-SEARCH * HTTP/1.1\r\nHOST: 239.255.255.250:1900\r\nMAN: \"ssdp:discover\"\r\nMX: 2\r\nST: " + st + "\r\n\r\n"
		c.WriteToUDP([]byte(msj), grupo)
	}
	if dl, ok := ctx.Deadline(); ok {
		c.SetReadDeadline(dl)
	}
	vistos := map[string]bool{}
	var espera sync.WaitGroup
	buf := make([]byte, 2048)
	for {
		n, _, err := c.ReadFromUDP(buf)
		if err != nil {
			break // se acabó el tiempo
		}
		ubicacion := cabeceraSSDP(string(buf[:n]), "location")
		if ubicacion == "" || vistos[ubicacion] {
			continue
		}
		vistos[ubicacion] = true
		espera.Add(1)
		go func() {
			defer espera.Done()
			if p, err := describirDLNA(ctx, ubicacion); err == nil {
				agregar(p)
			}
		}()
	}
	espera.Wait()
	return nil
}

func cabeceraSSDP(respuesta, nombre string) string {
	for _, linea := range strings.Split(respuesta, "\r\n") {
		if k, v, ok := strings.Cut(linea, ":"); ok && strings.EqualFold(strings.TrimSpace(k), nombre) {
			return strings.TrimSpace(v)
		}
	}
	return ""
}

// Descripción de un aparato UPnP (solo lo que se usa).
type descripcionUPnP struct {
	URLBase string      `xml:"URLBase"`
	Aparato aparatoUPnP `xml:"device"`
}

type aparatoUPnP struct {
	Tipo       string         `xml:"deviceType"`
	Nombre     string         `xml:"friendlyName"`
	Fabricante string         `xml:"manufacturer"`
	Modelo     string         `xml:"modelName"`
	Servicios  []servicioUPnP `xml:"serviceList>service"`
	Hijos      []aparatoUPnP  `xml:"deviceList>device"`
}

type servicioUPnP struct {
	Tipo    string `xml:"serviceType"`
	Control string `xml:"controlURL"`
}

// describirDLNA lee la descripción del aparato y arma el Parlante.
func describirDLNA(ctx context.Context, ubicacion string) (Parlante, error) {
	r, err := pedirHTTP(ctx, http.MethodGet, ubicacion, nil, nil)
	if err != nil {
		return Parlante{}, err
	}
	var d descripcionUPnP
	if err := xml.Unmarshal(r, &d); err != nil {
		return Parlante{}, err
	}
	base, err := url.Parse(ubicacion)
	if err != nil {
		return Parlante{}, err
	}
	if d.URLBase != "" {
		if b, err := url.Parse(d.URLBase); err == nil {
			base = b
		}
	}
	var transporte, control, conexiones string
	var cual *aparatoUPnP
	var recorrer func(a *aparatoUPnP)
	recorrer = func(a *aparatoUPnP) {
		for _, s := range a.Servicios {
			u := resolver(base, s.Control)
			switch {
			case strings.HasPrefix(s.Tipo, "urn:schemas-upnp-org:service:AVTransport:"):
				transporte, cual = u, a
			case strings.HasPrefix(s.Tipo, "urn:schemas-upnp-org:service:RenderingControl:"):
				control = u
			case strings.HasPrefix(s.Tipo, "urn:schemas-upnp-org:service:ConnectionManager:"):
				conexiones = u
			}
		}
		for i := range a.Hijos {
			recorrer(&a.Hijos[i])
		}
	}
	recorrer(&d.Aparato)
	if transporte == "" {
		return Parlante{}, errors.New("no reproduce (sin AVTransport)")
	}
	host, puerto, _ := net.SplitHostPort(base.Host)
	p := Parlante{
		Protocolo:  ProtocoloDLNA,
		Nombre:     cual.Nombre,
		Modelo:     strings.TrimSpace(cual.Fabricante + " " + cual.Modelo),
		Tipo:       strings.TrimSpace(cual.Modelo),
		IP:         host,
		Transporte: transporte,
		Control:    control,
	}
	fmt.Sscan(puerto, &p.Puerto)
	if p.Nombre == "" {
		p.Nombre = d.Aparato.Nombre
	}
	if p.Tipo == "" {
		p.Tipo = "DLNA"
	}
	if conexiones != "" {
		if r, err := soap(ctx, conexiones, servConexiones, "GetProtocolInfo", nil); err == nil {
			p.Formatos = formatosDe(etiqueta(r, "Sink"))
		}
	}
	return p, nil
}

func resolver(base *url.URL, ruta string) string {
	u, err := base.Parse(ruta)
	if err != nil {
		return ""
	}
	return u.String()
}

// formatosDe: de «http-get:*:audio/mpeg:*,http-get:*:audio/L16;rate=44100;channels=2:*,…»
// saca los tipos de audio («audio/mpeg», «audio/l16»…), sin repetir.
func formatosDe(sink string) []string {
	var lista []string
	visto := map[string]bool{}
	for _, item := range strings.Split(sink, ",") {
		partes := strings.SplitN(strings.TrimSpace(item), ":", 4)
		if len(partes) < 3 {
			continue
		}
		tipo, _, _ := strings.Cut(strings.ToLower(partes[2]), ";")
		if strings.HasPrefix(tipo, "audio/") && !visto[tipo] {
			visto[tipo] = true
			lista = append(lista, tipo)
		}
	}
	return lista
}

// formatoDLNA elige el formato del flujo según lo que el aparato dice aceptar.
func formatoDLNA(formatos []string) (string, error) {
	if len(formatos) == 0 {
		return "wav", nil // no lo dijo: se prueba con WAV
	}
	for _, f := range formatos {
		if f == "audio/wav" || f == "audio/x-wav" || f == "audio/wave" || f == "audio/*" {
			return "wav", nil
		}
	}
	for _, f := range formatos {
		if f == "audio/l16" {
			return "l16", nil
		}
	}
	return "", fmt.Errorf("solo acepta %s; por ahora la app manda WAV o L16", strings.Join(formatos, ", "))
}

type destinoDLNA struct {
	t         *Transmision
	clave     string
	direccion string
	meta      string
	ctx       context.Context
}

func conectarDLNA(ctx context.Context, t *Transmision, volumen float64) (destino, error) {
	p := t.Parlante
	formato, err := formatoDLNA(p.Formatos)
	if err != nil {
		return nil, err
	}
	direccion, clave, err := publicar(t, p.IP, formato)
	if err != nil {
		return nil, err
	}
	d := &destinoDLNA{t: t, clave: clave, direccion: direccion, ctx: ctx}
	soap(ctx, p.Transporte, servAVTransport, "Stop", [][2]string{{"InstanceID", "0"}})
	tipo := tipoDe(formato)
	d.meta = `<DIDL-Lite xmlns="urn:schemas-upnp-org:metadata-1-0/DIDL-Lite/" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:upnp="urn:schemas-upnp-org:metadata-1-0/upnp/">` +
		`<item id="1" parentID="0" restricted="1"><dc:title>Martín.exe</dc:title><upnp:class>object.item.audioItem.musicTrack</upnp:class>` +
		`<res protocolInfo="http-get:*:` + tipo + `:DLNA.ORG_OP=00;DLNA.ORG_CI=0;DLNA.ORG_FLAGS=01700000000000000000000000000000">` + html.EscapeString(direccion) + `</res></item></DIDL-Lite>`
	d.Volumen(volumen)
	if err := d.cargar(); err != nil {
		retirar(clave)
		return nil, err
	}
	go d.vigilar(ctx)
	return d, nil
}

// cargar: SetAVTransportURI + Play, y esperar a que el aparato venga por el audio.
// Volver a cargar es la forma de que bote lo que tenía guardado.
func (d *destinoDLNA) cargar() error {
	p := d.t.Parlante
	if _, err := soap(d.ctx, p.Transporte, servAVTransport, "SetAVTransportURI", [][2]string{
		{"InstanceID", "0"}, {"CurrentURI", d.direccion}, {"CurrentURIMetaData", d.meta},
	}); err != nil {
		return err
	}
	desde := time.Now()
	if _, err := soap(d.ctx, p.Transporte, servAVTransport, "Play", [][2]string{{"InstanceID", "0"}, {"Speed", "1"}}); err != nil {
		return err
	}
	if !esperarLector(d.ctx, d.clave, desde, 10*time.Second) {
		return errors.New("el aparato no vino a buscar el audio (¿Windows bloqueó la conexión? Hay que permitir Martín.exe en redes privadas)")
	}
	return nil
}

// vigilar: si el aparato deja de leer el flujo por más de 15 s, se dio por perdido.
func (d *destinoDLNA) vigilar(ctx context.Context) {
	for {
		select {
		case <-ctx.Done():
			return
		case <-time.After(5 * time.Second):
		}
		if !d.t.pausada.Load() && !leyendo(d.clave, 15*time.Second) {
			d.t.terminar(errCorte)
			return
		}
	}
}

func (d *destinoDLNA) Volumen(pct float64) error {
	if d.t.Parlante.Control == "" {
		return nil
	}
	_, err := soap(context.Background(), d.t.Parlante.Control, servRendering, "SetVolume", [][2]string{
		{"InstanceID", "0"}, {"Channel", "Master"}, {"DesiredVolume", fmt.Sprint(int(max(0, min(pct, 100))))},
	})
	return err
}

func (d *destinoDLNA) Vaciar() error { return d.cargar() }

func (d *destinoDLNA) Pausar() error {
	_, err := soap(d.ctx, d.t.Parlante.Transporte, servAVTransport, "Pause", [][2]string{{"InstanceID", "0"}})
	return err
}

func (d *destinoDLNA) Reanudar() error {
	_, err := soap(d.ctx, d.t.Parlante.Transporte, servAVTransport, "Play", [][2]string{{"InstanceID", "0"}, {"Speed", "1"}})
	return err
}
func (d *destinoDLNA) Retraso() float64 { return 0 }

func (d *destinoDLNA) Cerrar() error {
	_, err := soap(context.Background(), d.t.Parlante.Transporte, servAVTransport, "Stop", [][2]string{{"InstanceID", "0"}})
	retirar(d.clave)
	return err
}

// soap manda una orden UPnP y devuelve la respuesta (XML).
func soap(ctx context.Context, control, servicio, accion string, args [][2]string) ([]byte, error) {
	var b strings.Builder
	b.WriteString(`<?xml version="1.0" encoding="utf-8"?><s:Envelope xmlns:s="http://schemas.xmlsoap.org/soap/envelope/" s:encodingStyle="http://schemas.xmlsoap.org/soap/encoding/"><s:Body>`)
	fmt.Fprintf(&b, `<u:%s xmlns:u="%s">`, accion, servicio)
	for _, a := range args {
		fmt.Fprintf(&b, "<%s>%s</%s>", a[0], html.EscapeString(a[1]), a[0])
	}
	fmt.Fprintf(&b, `</u:%s></s:Body></s:Envelope>`, accion)
	r, err := pedirHTTP(ctx, http.MethodPost, control, []byte(b.String()), map[string]string{
		"Content-Type": `text/xml; charset="utf-8"`,
		"SOAPAction":   fmt.Sprintf(`"%s#%s"`, servicio, accion),
	})
	if err != nil {
		return nil, fmt.Errorf("%s: %w", accion, err)
	}
	return r, nil
}

func pedirHTTP(ctx context.Context, metodo, direccion string, cuerpo []byte, cabeceras map[string]string) ([]byte, error) {
	req, err := http.NewRequestWithContext(ctx, metodo, direccion, bytes.NewReader(cuerpo))
	if err != nil {
		return nil, err
	}
	for k, v := range cabeceras {
		req.Header.Set(k, v)
	}
	r, err := clienteDLNA.Do(req)
	if err != nil {
		var ne net.Error
		if errors.As(err, &ne) && ne.Timeout() {
			return nil, errCorte
		}
		return nil, err
	}
	defer r.Body.Close()
	datos, err := io.ReadAll(io.LimitReader(r.Body, 1<<20))
	if err != nil {
		return nil, err
	}
	if r.StatusCode != http.StatusOK {
		return datos, fmt.Errorf("el aparato respondió %d", r.StatusCode)
	}
	return datos, nil
}

// etiqueta: el texto de la primera <nombre>…</nombre> (sin importar el prefijo).
func etiqueta(x []byte, nombre string) string {
	d := xml.NewDecoder(bytes.NewReader(x))
	dentro := false
	var texto strings.Builder
	for {
		tok, err := d.Token()
		if err != nil {
			return texto.String()
		}
		switch t := tok.(type) {
		case xml.StartElement:
			dentro = t.Name.Local == nombre
		case xml.CharData:
			if dentro {
				texto.Write(t)
			}
		case xml.EndElement:
			if dentro {
				return texto.String()
			}
		}
	}
}
