package juegos

import (
	"bytes"
	"context"
	"crypto/md5"
	"database/sql"
	"encoding/binary"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"os"
	"path/filepath"
	"regexp"
	"slices"
	"strconv"
	"strings"
	"time"
)

// Los logros de RetroAchievements. Los da RetroArch mientras se juega, con la cuenta puesta ahí;
// aquí solo se leen, con el usuario y la clave web que Martin escribe en Ajustes. La clave se
// guarda en juegos.db y viaja únicamente a RetroAchievements: ningún error ni método la devuelve.

// Direcciones (variables para las pruebas).
var (
	servidorLogros    = "https://retroachievements.org/API/"
	servidorInsignias = "https://media.retroachievements.org/Badge/"
)

var (
	ErrCuenta    = errors.New("RetroAchievements no aceptó el usuario o la clave")
	ErrSinCuenta = errors.New("falta la cuenta de RetroAchievements")
)

// Cuenta es lo que se puede mostrar de ella: la clave no.
type Cuenta struct {
	Usuario   string `json:"usuario"`
	Puesta    bool   `json:"puesta"`
	RetroArch string `json:"retroarch"` // "listo", "sin entrar" o "" si no se encontró RetroArch
	Sugerido  string `json:"sugerido"`  // el usuario con que se entró en RetroArch
}

func (c *Catalogo) Cuenta() Cuenta {
	x := Cuenta{Usuario: c.ajuste("ra.usuario"), Puesta: c.ajuste("ra.clave") != ""}
	if r := c.retroArch(); r != "" {
		cfg := configDe(r)
		x.Sugerido, x.RetroArch = valorDeConfig(cfg, "cheevos_username"), "sin entrar"
		if x.Sugerido != "" && valorDeConfig(cfg, "cheevos_enable") == "true" {
			x.RetroArch = "listo"
		}
	}
	return x
}

// PonerCuenta la prueba antes de guardarla. Con otro usuario, lo leído del anterior se olvida;
// lo que ya quedó como terminado, no.
func (c *Catalogo) PonerCuenta(ctx context.Context, usuario, clave string) error {
	usuario, clave = strings.TrimSpace(usuario), strings.TrimSpace(clave)
	if usuario == "" || clave == "" {
		return ErrCuenta
	}
	var perfil struct{ User string }
	err := pedirLogros(ctx, "API_GetUserProfile.php", usuario, clave, nil, &perfil)
	if errors.Is(err, errNoExiste) || err == nil && perfil.User == "" {
		return ErrCuenta
	} else if err != nil {
		return err
	}
	if !strings.EqualFold(perfil.User, c.ajuste("ra.usuario")) {
		if err := c.olvidarProgreso(); err != nil {
			return err
		}
	}
	if err := c.ponerAjuste("ra.usuario", perfil.User); err != nil {
		return err
	}
	return c.ponerAjuste("ra.clave", clave)
}

func (c *Catalogo) QuitarCuenta() error {
	if _, err := c.bd.Exec(`DELETE FROM ajustes WHERE clave IN ('ra.usuario', 'ra.clave')`); err != nil {
		return err
	}
	return c.olvidarProgreso()
}

func (c *Catalogo) olvidarProgreso() error {
	_, err := c.bd.Exec(`UPDATE ra_juegos SET ganados = 0, premio = '', fecha = '', aplicado = 0, detalle = ''`)
	return err
}

// pedirLogros hace una consulta y la deja en «donde».
func pedirLogros(ctx context.Context, metodo, usuario, clave string, mas url.Values, donde any) error {
	v := url.Values{"u": {usuario}, "y": {clave}}
	for k, x := range mas {
		v[k] = x
	}
	p, err := http.NewRequestWithContext(ctx, http.MethodGet, servidorLogros+metodo+"?"+v.Encode(), nil)
	if err != nil {
		return errors.New("dirección de RetroAchievements inválida") // el error trae la dirección, y ella la clave
	}
	p.Header.Set("User-Agent", "catalogo-de-juegos/1.0")
	r, err := cliente.Do(p)
	if err != nil {
		var e *url.Error
		if errors.As(err, &e) { // lo mismo: fuera la dirección
			err = e.Err
		}
		return err
	}
	defer r.Body.Close()
	switch r.StatusCode {
	case http.StatusOK:
	case http.StatusUnauthorized, http.StatusForbidden:
		return ErrCuenta
	case http.StatusNotFound:
		return errNoExiste
	default:
		return fmt.Errorf("RetroAchievements respondió %d", r.StatusCode)
	}
	return json.NewDecoder(io.LimitReader(r.Body, 64<<20)).Decode(donde)
}

func (c *Catalogo) pedir(ctx context.Context, metodo string, mas url.Values, donde any) error {
	usuario, clave := c.ajuste("ra.usuario"), c.ajuste("ra.clave")
	if clave == "" {
		return ErrSinCuenta
	}
	return pedirLogros(ctx, metodo, usuario, clave, mas, donde)
}

// ---------- Qué juego es allá ----------

// conLogros es un juego de la lista de una consola en RetroAchievements.
type conLogros struct {
	ID              int64
	Title           string
	NumAchievements int
	Hashes          []string
}

// listaDeLogros pide los juegos de una consola que tienen logros. Pesa, así que se guarda un mes.
// Devuelve también de cuándo es.
func (c *Catalogo) listaDeLogros(ctx context.Context, consola Consola) (lista []conLogros, de time.Time, err error) {
	ruta := filepath.Join(c.carpeta, "bases", consola.ID+".logros.json")
	leer := func() bool {
		datos, err := os.ReadFile(ruta)
		return err == nil && json.Unmarshal(datos, &lista) == nil
	}
	info, errInfo := os.Stat(ruta)
	if errInfo == nil && time.Since(info.ModTime()) < guardarDias && leer() {
		return lista, info.ModTime(), nil
	}
	lista = nil
	err = c.pedir(ctx, "API_GetGameList.php", url.Values{"i": {strconv.Itoa(consola.Logros)}, "h": {"1"}, "f": {"1"}}, &lista)
	if err != nil {
		if errInfo == nil && !errors.Is(err, ErrCuenta) && leer() { // sin conexión sirve la vieja
			return lista, info.ModTime(), nil
		}
		return nil, de, err
	}
	datos, err := json.Marshal(lista) // solo lo que se usa
	if err == nil {
		err = guardarArchivo(ruta, datos)
	}
	return lista, time.Now(), err
}

// clavesDeLogros: el mismo título puede traer dos nombres, «Pokémon Red Version | Pokémon Blue Version».
// Los marcados (~Hack~, [Subset - …]) no son el juego original: se reconocen solo por su huella.
func clavesDeLogros(titulo string) (l []string) {
	if strings.ContainsAny(titulo, "~[") {
		return nil
	}
	for _, t := range strings.Split(titulo, " | ") {
		if k := claveTitulo(leerOficial(strings.Replace(t, ": ", " - ", 1))); k != "" {
			l = append(l, k)
		}
	}
	return l
}

// Si el archivo es de una versión con logros.
const (
	versionNoSeSabe = iota // un disco: se reconoce por el título
	versionSirve
	versionOtra // ese juego tiene logros, pero no con este archivo
)

// enlazar dice qué juego de RetroAchievements es cada uno del Catálogo.
func (c *Catalogo) enlazar(ctx context.Context) error {
	type juego struct {
		id                            int64
		ruta, consola, titulo, huella string
		revisado                      int64
	}
	filas, err := c.bd.Query(`SELECT j.id, c.ruta, j.archivo, j.consola, j.oficial, j.ra_huella, j.ra_revisado
		FROM juegos j JOIN carpetas c ON c.id = j.carpeta_id WHERE j.ausente = 0 AND c.quitada = 0 ORDER BY j.id`)
	if err != nil {
		return err
	}
	porConsola := map[string][]juego{}
	for filas.Next() {
		var j juego
		var archivo, oficial string
		if err := filas.Scan(&j.id, &j.ruta, &archivo, &j.consola, &oficial, &j.huella, &j.revisado); err != nil {
			filas.Close()
			return err
		}
		n, _ := nombreDe(filepath.Base(filepath.FromSlash(archivo)), oficial)
		j.titulo, j.ruta = claveTitulo(n), filepath.Join(j.ruta, filepath.FromSlash(archivo))
		porConsola[j.consola] = append(porConsola[j.consola], j)
	}
	filas.Close()
	if err := filas.Err(); err != nil {
		return err
	}
	for _, consola := range Consolas {
		if consola.Logros == 0 || len(porConsola[consola.ID]) == 0 {
			continue
		}
		lista, de, err := c.listaDeLogros(ctx, consola)
		if err != nil {
			return err
		}
		porHuella, porTitulo := map[string]*conLogros{}, map[string]*conLogros{}
		for i := range lista {
			x := &lista[i]
			for _, h := range x.Hashes {
				porHuella[strings.ToLower(h)] = x
			}
			for _, k := range clavesDeLogros(x.Title) {
				if ya := porTitulo[k]; ya == nil || x.NumAchievements > ya.NumAchievements {
					porTitulo[k] = x
				}
			}
		}
		for _, j := range porConsola[consola.ID] {
			if j.revisado >= de.Unix() {
				continue
			}
			if ctx.Err() != nil {
				return ctx.Err()
			}
			if j.huella == "" && !consola.Disco {
				if j.huella, err = huellaDeLogros(j.ruta, consola); err != nil {
					continue // carpeta sin conexión: otro día
				}
			}
			x, version := porHuella[j.huella], versionSirve
			if x == nil {
				x, version = porTitulo[j.titulo], versionOtra
				if consola.Disco {
					version = versionNoSeSabe
				}
			}
			var id int64
			if x != nil {
				id = x.ID
				if _, err := c.bd.Exec(`INSERT INTO ra_juegos (id, titulo, total) VALUES (?, ?, ?)
					ON CONFLICT (id) DO UPDATE SET titulo = excluded.titulo, total = excluded.total`, x.ID, x.Title, x.NumAchievements); err != nil {
					return err
				}
			}
			if _, err := c.bd.Exec(`UPDATE juegos SET ra_juego = ?, ra_version = ?, ra_huella = ?, ra_revisado = ? WHERE id = ?`,
				id, version, j.huella, time.Now().Unix(), j.id); err != nil {
				return err
			}
		}
	}
	return nil
}

// huellaDeLogros es el MD5 con que RetroAchievements reconoce un cartucho: sin la cabecera que le
// agregan algunos archivos, con los bytes de Nintendo 64 siempre en el mismo orden y, de los de
// DS, solo sus partes principales.
func huellaDeLogros(ruta string, consola Consola) (string, error) {
	f, err := os.Open(ruta)
	if err != nil {
		return "", err
	}
	defer f.Close()
	info, err := f.Stat()
	if err != nil {
		return "", err
	}
	h := md5.New()
	desde := int64(0)
	switch {
	case consola.ID == "nds":
		b := trozo(f, 0, 0x160)
		if len(b) < 0x160 {
			return "", nil
		}
		h.Write(b)
		dato := func(i int) int64 { return int64(binary.LittleEndian.Uint32(b[i:])) }
		for _, parte := range [][2]int64{{dato(0x20), dato(0x2c)}, {dato(0x30), dato(0x3c)}, {dato(0x68), 0xa00}} {
			if parte[0]+parte[1] > info.Size() {
				return "", nil // dañado o recortado
			}
			if _, err := io.Copy(h, io.NewSectionReader(f, parte[0], parte[1])); err != nil {
				return "", err
			}
		}
		return hex.EncodeToString(h.Sum(nil)), nil
	case consola.ID == "nes" && string(trozo(f, 0, 4)) == "NES\x1a":
		desde = 16
	case consola.ID == "snes" && info.Size()%8192 == 512:
		desde = 512
	}
	girar := func([]byte) {}
	if consola.ID == "n64" {
		girar = giroN64(trozo(f, 0, 2))
	}
	r, b := io.NewSectionReader(f, desde, info.Size()-desde), make([]byte, 1<<20)
	for {
		n, err := io.ReadFull(r, b)
		girar(b[:n])
		h.Write(b[:n])
		if err == io.EOF || err == io.ErrUnexpectedEOF {
			return hex.EncodeToString(h.Sum(nil)), nil
		} else if err != nil {
			return "", err
		}
	}
}

// ---------- Lo ganado ----------

// RecienTerminado es un juego que quedó como terminado porque lo dice RetroAchievements.
type RecienTerminado struct {
	ID      int64  `json:"id"`
	Titulo  string `json:"titulo"`
	Consola string `json:"consola"`
}

// Novedades de ActualizarLogros. Antes es la vitrina sin esos juegos, para saber qué se ganó.
type Novedades struct {
	Terminados []RecienTerminado `json:"terminados"`
	Antes      []Repisa          `json:"antes"`
}

// ActualizarLogros lee cuánto lleva la cuenta en cada juego y marca los terminados. Sin cuenta no hace nada.
func (c *Catalogo) ActualizarLogros(ctx context.Context) (Novedades, error) {
	n := Novedades{Terminados: []RecienTerminado{}, Antes: []Repisa{}}
	if c.ajuste("ra.clave") == "" {
		return n, nil
	}
	if err := c.enlazar(ctx); err != nil {
		return n, err
	}
	const porVez = 500
	for desde := 0; ; desde += porVez {
		var r struct {
			Total   int
			Results []struct {
				GameID           int64
				Title            string
				MaxPossible      int
				NumAwarded       int
				HighestAwardKind string
				HighestAwardDate string
			}
		}
		if err := c.pedir(ctx, "API_GetUserCompletionProgress.php", url.Values{"c": {strconv.Itoa(porVez)}, "o": {strconv.Itoa(desde)}}, &r); err != nil {
			return n, err
		}
		for _, x := range r.Results {
			if _, err := c.bd.Exec(`INSERT INTO ra_juegos (id, titulo, total, ganados, premio, fecha) VALUES (?, ?, ?, ?, ?, ?)
				ON CONFLICT (id) DO UPDATE SET total = excluded.total, ganados = excluded.ganados, premio = excluded.premio, fecha = excluded.fecha`,
				x.GameID, x.Title, x.MaxPossible, x.NumAwarded, x.HighestAwardKind, diaDe(x.HighestAwardDate)); err != nil {
				return n, err
			}
		}
		if len(r.Results) == 0 || desde+porVez >= r.Total {
			break
		}
	}
	return n, c.aplicarTerminados(&n)
}

// diaDe pasa «2024-04-23T21:28:49+00:00» al día de aquí.
func diaDe(fecha string) string {
	t, err := time.Parse(time.RFC3339, fecha)
	if err != nil {
		return ""
	}
	return t.Local().Format(time.DateOnly)
}

// aplicarTerminados marca cada juego una sola vez: si Martin después dice que no lo terminó, se
// le hace caso. Una fecha que ya puso él no se cambia.
func (c *Catalogo) aplicarTerminados(n *Novedades) error {
	filas, err := c.bd.Query(`SELECT j.id, j.consola, j.archivo, j.oficial, j.terminado, r.id, r.fecha
		FROM juegos j JOIN ra_juegos r ON r.id = j.ra_juego WHERE r.aplicado = 0 AND r.premio <> '' ORDER BY j.id`)
	if err != nil {
		return err
	}
	type cambio struct {
		ra        int64
		marcar    bool
		fecha     string
		terminado RecienTerminado
	}
	var cambios []cambio
	for filas.Next() {
		var x cambio
		var archivo, oficial, ya string
		if err := filas.Scan(&x.terminado.ID, &x.terminado.Consola, &archivo, &oficial, &ya, &x.ra, &x.fecha); err != nil {
			filas.Close()
			return err
		}
		if x.fecha == "" {
			x.fecha = time.Now().Format(time.DateOnly)
		}
		nombre, _ := nombreDe(filepath.Base(filepath.FromSlash(archivo)), oficial)
		x.terminado.Titulo, x.marcar = nombre.Titulo, ya == ""
		cambios = append(cambios, x)
	}
	filas.Close()
	if err := filas.Err(); err != nil || len(cambios) == 0 {
		return err
	}
	antes, err := c.Vitrina()
	if err != nil {
		return err
	}
	tx, err := c.bd.Begin()
	if err != nil {
		return err
	}
	defer tx.Rollback()
	var nuevos []RecienTerminado
	for _, x := range cambios {
		if x.marcar {
			if _, err := tx.Exec(`UPDATE juegos SET terminado = ? WHERE id = ?`, x.fecha, x.terminado.ID); err != nil {
				return err
			}
			// Dos archivos del mismo juego se marcan los dos, pero se cuenta uno.
			if !slices.ContainsFunc(nuevos, func(y RecienTerminado) bool {
				return y.Titulo == x.terminado.Titulo && y.Consola == x.terminado.Consola
			}) {
				nuevos = append(nuevos, x.terminado)
			}
		}
		if _, err := tx.Exec(`UPDATE ra_juegos SET aplicado = 1 WHERE id = ?`, x.ra); err != nil {
			return err
		}
	}
	if err := tx.Commit(); err != nil {
		return err
	}
	if len(nuevos) > 0 {
		n.Terminados, n.Antes = nuevos, antes
	}
	return nil
}

// Logro de un juego.
type Logro struct {
	Titulo      string `json:"titulo"`
	Descripcion string `json:"descripcion"`
	EnEspanol   string `json:"enEspanol,omitempty"` // la descripción traducida, si la hay
	Puntos      int    `json:"puntos"`
	Insignia    string `json:"insignia"` // /juegos/insignia/<insignia>
	Ganado      int64  `json:"ganado"`   // fecha Unix; 0 = todavía no
	Orden       int    `json:"orden"`
}

// Logros de un juego: lo de la ventanita.
type Logros struct {
	Juego   int64   `json:"juego"`   // su número en RetroAchievements
	Lista   []Logro `json:"lista"`   // los ganados primero, del más reciente al más antiguo
	DeAntes bool    `json:"deAntes"` // no hubo conexión: es lo último que se leyó
	Faltan  bool    `json:"faltan"`  // hay descripciones sin traducir
}

// LogrosDe pide los logros de un juego del Catálogo. Sin conexión devuelve los de la última vez.
func (c *Catalogo) LogrosDe(ctx context.Context, id int64) (Logros, error) {
	var l Logros
	var guardado string
	err := c.bd.QueryRow(`SELECT r.id, r.detalle FROM juegos j JOIN ra_juegos r ON r.id = j.ra_juego WHERE j.id = ?`, id).Scan(&l.Juego, &guardado)
	if errors.Is(err, sql.ErrNoRows) {
		return l, errNoExiste
	} else if err != nil {
		return l, err
	}
	var r struct {
		NumAwardedToUser int
		Achievements     json.RawMessage
	}
	if err := c.pedir(ctx, "API_GetGameInfoAndUserProgress.php", url.Values{"g": {strconv.FormatInt(l.Juego, 10)}}, &r); err != nil {
		if guardado != "" && !errors.Is(err, ErrCuenta) && json.Unmarshal([]byte(guardado), &l.Lista) == nil {
			l.DeAntes = true
			return l, c.ponerTraducciones(&l)
		}
		return l, err
	}
	l.Lista = []Logro{}
	if b := bytes.TrimSpace(r.Achievements); len(b) > 0 && b[0] == '{' { // sin logros llega [] y no {}
		var m map[string]struct {
			Title, Description, BadgeName  string
			DateEarned, DateEarnedHardcore string
			Points, DisplayOrder           int
		}
		if err := json.Unmarshal(b, &m); err != nil {
			return l, err
		}
		for _, x := range m {
			g := Logro{Titulo: x.Title, Descripcion: x.Description, Puntos: x.Points, Insignia: x.BadgeName, Orden: x.DisplayOrder}
			for _, f := range []string{x.DateEarned, x.DateEarnedHardcore} {
				if t, err := time.Parse(time.DateTime, f); err == nil && g.Ganado == 0 { // vienen en hora de Londres
					g.Ganado = t.Unix()
				}
			}
			l.Lista = append(l.Lista, g)
		}
	}
	slices.SortFunc(l.Lista, func(a, b Logro) int {
		if a.Ganado != b.Ganado {
			if a.Ganado > b.Ganado {
				return -1
			}
			return 1
		}
		if a.Orden != b.Orden {
			return a.Orden - b.Orden
		}
		return strings.Compare(a.Titulo, b.Titulo)
	})
	datos, err := json.Marshal(l.Lista)
	if err == nil {
		_, err = c.bd.Exec(`UPDATE ra_juegos SET ganados = ?, total = ?, detalle = ? WHERE id = ?`, r.NumAwardedToUser, len(l.Lista), string(datos), l.Juego)
	}
	if err != nil {
		return l, err
	}
	return l, c.ponerTraducciones(&l)
}

// ponerTraducciones agrega las que ya se pidieron antes.
func (c *Catalogo) ponerTraducciones(l *Logros) error {
	for i := range l.Lista {
		g := &l.Lista[i]
		err := c.bd.QueryRow(`SELECT texto FROM traducciones WHERE original = ?`, g.Descripcion).Scan(&g.EnEspanol)
		if errors.Is(err, sql.ErrNoRows) {
			l.Faltan = l.Faltan || g.Descripcion != ""
		} else if err != nil {
			return err
		}
	}
	return nil
}

// TraducirLogros pide en español las descripciones que falten de un juego ya leído, y las guarda. Los
// títulos quedan en su idioma: son nombres, y con ellos los muestra RetroArch. «traducir» devuelve
// una por línea.
func (c *Catalogo) TraducirLogros(id int64, traducir func([]string) ([]string, error)) (map[string]string, error) {
	var guardado string
	if err := c.bd.QueryRow(`SELECT r.detalle FROM juegos j JOIN ra_juegos r ON r.id = j.ra_juego WHERE j.id = ?`, id).Scan(&guardado); err != nil {
		return nil, err
	}
	var l Logros
	if guardado == "" || json.Unmarshal([]byte(guardado), &l.Lista) != nil {
		return nil, nil
	}
	hechas := map[string]string{}
	var faltan []string
	for _, g := range l.Lista {
		var ya string
		err := c.bd.QueryRow(`SELECT texto FROM traducciones WHERE original = ?`, g.Descripcion).Scan(&ya)
		if errors.Is(err, sql.ErrNoRows) && g.Descripcion != "" {
			faltan = append(faltan, g.Descripcion)
		} else if err == nil {
			hechas[g.Descripcion] = ya
		}
	}
	var nuevas []string
	if len(faltan) > 0 {
		var err error
		if nuevas, err = traducir(faltan); err != nil {
			return nil, err
		} else if len(nuevas) != len(faltan) {
			return nil, errors.New("la traducción llegó incompleta")
		}
	}
	for i, t := range nuevas {
		if _, err := c.bd.Exec(`INSERT OR REPLACE INTO traducciones (original, texto) VALUES (?, ?)`, faltan[i], t); err != nil {
			return hechas, err
		}
		hechas[faltan[i]] = t
	}
	_, err := c.bd.Exec(`UPDATE ra_juegos SET traducido = 1 WHERE id = (SELECT ra_juego FROM juegos WHERE id = ?)`, id)
	return hechas, err
}

// Traducciones: cuántos juegos tienen sus logros en español, y cuántos de los que ya jugó todavía no.
type Traducciones struct {
	Hechas int `json:"hechas"`
	Faltan int `json:"faltan"`
}

func (c *Catalogo) Traducciones() (t Traducciones, err error) {
	err = c.bd.QueryRow(`SELECT (SELECT count(*) FROM ra_juegos WHERE traducido = 1),
		(SELECT count(DISTINCT r.id) FROM ra_juegos r JOIN juegos j ON j.ra_juego = r.id JOIN carpetas c ON c.id = j.carpeta_id
			WHERE r.traducido = 0 AND r.total > 0 AND j.ausente = 0 AND c.quitada = 0 AND EXISTS (SELECT 1 FROM ajustes WHERE clave = 'ra.clave')
			AND (r.ganados > 0 OR EXISTS (SELECT 1 FROM sesiones s WHERE s.juego_id = j.id)))`).Scan(&t.Hechas, &t.Faltan)
	return t, err
}

var reInsignia = regexp.MustCompile(`^[0-9]{1,12}$`)

// Insignia devuelve el archivo con el dibujo de un logro. Se baja la primera vez que se ve.
func (c *Catalogo) Insignia(ctx context.Context, nombre string) (string, error) {
	if !reInsignia.MatchString(nombre) {
		return "", errNoExiste
	}
	ruta := filepath.Join(c.carpeta, "insignias", nombre+".png")
	_, err := conDescarga(ctx, ruta, servidorInsignias+nombre+".png", 0)
	return ruta, err
}
