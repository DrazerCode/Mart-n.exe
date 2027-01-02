// Paquete juegos: el catálogo de videojuegos, guardado en su propia base de datos SQLite.
//
// No sabe nada de ventanas ni de Wails: lee carpetas, guarda lo jugado y abre el emulador.
// Su base (juegos.db) es aparte de la de Música: así puede salir como herramienta propia.
package juegos

import (
	"database/sql"
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"sync"
	"time"

	_ "modernc.org/sqlite" // SQLite escrito en Go puro: compila igual en Windows y Linux
)

// Catalogo son los juegos de todas las carpetas elegidas.
type Catalogo struct {
	bd      *sql.DB
	lector  sync.Mutex // una sola lectura de carpetas a la vez
	carpeta string     // portadas y bases descargadas

	muUltima sync.Mutex // la base de la consola en que se está buscando a mano (completar.go)
	ultima   *conocidos
	ultimaDe string
	cajas    []Opcion // lo mismo, para un juego físico (fisicos.go)
	cajasDe  string
}

// Juego tal como lo recibe la interfaz. Titulo, Region y Version salen del nombre del archivo
// (o del oficial, si se reconoció) cada vez (nombres.go): si se mejora esa lectura, no hay que
// volver a leer las carpetas.
type Juego struct {
	ID          int64  `json:"id"`
	Consola     string `json:"consola"`
	Titulo      string `json:"titulo"`
	Orden       string `json:"orden"` // para ordenar: sin «The» al comienzo
	Region      string `json:"region"`
	Version     string `json:"version"`
	Espanol     bool   `json:"espanol"` // el archivo dice que está traducido
	Archivo     string `json:"archivo"` // solo el nombre
	Tamano      int64  `json:"tamano"`
	Agregado    int64  `json:"agregado"` // fecha Unix
	Favorito    bool   `json:"favorito"`
	Veces       int    `json:"veces"`
	Segundos    int64  `json:"segundos"`
	UltimaVez   int64  `json:"ultimaVez"`  // fecha Unix; 0 = nunca
	Reconocido  bool   `json:"reconocido"` // se sabe cuál es
	Anio        int    `json:"anio"`       // 0 = no se sabe
	Genero      string `json:"genero"`
	Estudio     string `json:"estudio"`
	Jugadores   int    `json:"jugadores"`
	Portada     string `json:"portada"`     // huella: /juegos/portada/<huella>
	Terminado   string `json:"terminado"`   // cuándo: «2026», «2026-12» o «2026-12-31»; "" = no
	Logros      int    `json:"logros"`      // cuántos tiene en RetroAchievements; 0 = ninguno o sin cuenta
	Ganados     int    `json:"ganados"`     // cuántos lleva
	Traducido   bool   `json:"traducido"`   // sus logros ya están en español
	OtraVersion bool   `json:"otraVersion"` // el juego tiene logros, pero no con este archivo
	Disponible  bool   `json:"disponible"`  // false si su carpeta no está conectada
}

// Carpeta de juegos elegida por el usuario.
type Carpeta struct {
	ID        int64  `json:"id"`
	Ruta      string `json:"ruta"`
	Conectada bool   `json:"conectada"`
	Juegos    int    `json:"juegos"`
}

var (
	ErrCarpetaRepetida = errors.New("esa carpeta ya está en el catálogo")
	ErrNoEsta          = errors.New("el archivo del juego no está donde estaba")
)

// Abrir abre (o crea) juegos.db dentro de la carpeta de datos.
func Abrir(carpetaDatos string) (*Catalogo, error) {
	if err := os.MkdirAll(carpetaDatos, 0o755); err != nil {
		return nil, err
	}
	dsn := "file:" + filepath.ToSlash(filepath.Join(carpetaDatos, "juegos.db")) +
		"?_pragma=foreign_keys(1)&_pragma=journal_mode(WAL)&_pragma=busy_timeout(5000)"
	bd, err := sql.Open("sqlite", dsn)
	if err != nil {
		return nil, err
	}
	c := &Catalogo{bd: bd, carpeta: filepath.Join(carpetaDatos, "juegos")}
	if err := c.migrar(); err != nil {
		bd.Close()
		return nil, fmt.Errorf("preparando la base de juegos: %w", err)
	}
	return c, nil
}

func (c *Catalogo) Cerrar() error { return c.bd.Close() }

// migraciones: cada elemento lleva la base de una versión a la siguiente.
// Nunca se edita una existente: se agrega otra al final.
var migraciones = []string{
	// 1: la base inicial (0.11.10).
	`CREATE TABLE carpetas (
		id      INTEGER PRIMARY KEY,
		ruta    TEXT NOT NULL UNIQUE,
		quitada INTEGER NOT NULL DEFAULT 0      -- no se borra: al volver a agregarla, sigue lo jugado
	);
	CREATE TABLE juegos (
		id         INTEGER PRIMARY KEY,
		carpeta_id INTEGER NOT NULL REFERENCES carpetas(id),
		consola    TEXT NOT NULL,               -- ver consolas.go
		archivo    TEXT NOT NULL,               -- ruta dentro de la carpeta, con /
		tamano     INTEGER NOT NULL,
		agregado   INTEGER NOT NULL,
		favorito   INTEGER NOT NULL DEFAULT 0,
		ausente    INTEGER NOT NULL DEFAULT 0,  -- el archivo ya no está
		UNIQUE (carpeta_id, archivo)
	);
	CREATE TABLE sesiones (                         -- cada vez que se jugó
		id       INTEGER PRIMARY KEY,
		juego_id INTEGER NOT NULL REFERENCES juegos(id),
		inicio   INTEGER NOT NULL,
		segundos INTEGER NOT NULL DEFAULT 0
	);
	CREATE INDEX sesiones_juego ON sesiones(juego_id);
	CREATE TABLE ajustes (clave TEXT PRIMARY KEY, valor TEXT NOT NULL);`,
	// 2: qué juego es, sus datos y su portada (0.11.13). Ver completar.go.
	`ALTER TABLE juegos ADD COLUMN oficial   TEXT NOT NULL DEFAULT '';     -- su nombre en la base de RetroArch
	ALTER TABLE juegos ADD COLUMN anio      INTEGER NOT NULL DEFAULT 0;
	ALTER TABLE juegos ADD COLUMN genero    TEXT NOT NULL DEFAULT '';
	ALTER TABLE juegos ADD COLUMN estudio   TEXT NOT NULL DEFAULT '';
	ALTER TABLE juegos ADD COLUMN jugadores INTEGER NOT NULL DEFAULT 0;
	ALTER TABLE juegos ADD COLUMN portada   TEXT NOT NULL DEFAULT '';     -- huella
	ALTER TABLE juegos ADD COLUMN revisado  INTEGER NOT NULL DEFAULT 0;   -- ya se buscó
	ALTER TABLE juegos ADD COLUMN a_mano    INTEGER NOT NULL DEFAULT 0;   -- lo eligió Martin`,
	// 3: lo terminado y los juegos físicos (0.11.19). Ver fisicos.go y vitrina.go.
	`ALTER TABLE juegos ADD COLUMN terminado TEXT NOT NULL DEFAULT '';     -- cuándo: 2026, 2026-12 o 2026-12-31
	CREATE TABLE fisicos (
		id        INTEGER PRIMARY KEY,
		consola   TEXT NOT NULL,                -- ver consolas.go, también las que no se emulan
		titulo    TEXT NOT NULL,
		caja      TEXT NOT NULL DEFAULT '',     -- el nombre de su portada en el servidor
		portada   TEXT NOT NULL DEFAULT '',     -- huella
		estado    TEXT NOT NULL DEFAULT 'sin',  -- sin | jugando | pausa | terminado
		avance    INTEGER NOT NULL DEFAULT 0,   -- 0 a 100
		edicion   TEXT NOT NULL DEFAULT '',
		desde     TEXT NOT NULL DEFAULT '',     -- desde cuándo lo tiene, como «terminado»
		horas     INTEGER NOT NULL DEFAULT 0,
		terminado TEXT NOT NULL DEFAULT '',
		agregado  INTEGER NOT NULL
	);
	CREATE TABLE notas (                            -- la bitácora de cada juego físico
		id        INTEGER PRIMARY KEY,
		fisico_id INTEGER NOT NULL REFERENCES fisicos(id) ON DELETE CASCADE,
		fecha     INTEGER NOT NULL,
		texto     TEXT NOT NULL
	);
	CREATE INDEX notas_fisico ON notas(fisico_id);`,
	// 4: los logros de RetroAchievements (0.11.20). Ver logros.go.
	`ALTER TABLE juegos ADD COLUMN ra_juego    INTEGER NOT NULL DEFAULT 0; -- cuál es allá (0 = no tiene logros)
	ALTER TABLE juegos ADD COLUMN ra_version  INTEGER NOT NULL DEFAULT 0; -- si este archivo sirve: ver versionSirve
	ALTER TABLE juegos ADD COLUMN ra_huella   TEXT NOT NULL DEFAULT '';
	ALTER TABLE juegos ADD COLUMN ra_revisado INTEGER NOT NULL DEFAULT 0; -- cuándo se buscó
	CREATE TABLE ra_juegos (
		id       INTEGER PRIMARY KEY,           -- su número en RetroAchievements
		titulo   TEXT NOT NULL,
		total    INTEGER NOT NULL DEFAULT 0,
		ganados  INTEGER NOT NULL DEFAULT 0,
		premio   TEXT NOT NULL DEFAULT '',      -- no vacío: terminado (beaten-…, completed, mastered)
		fecha    TEXT NOT NULL DEFAULT '',      -- la del premio
		aplicado INTEGER NOT NULL DEFAULT 0,    -- ya se marcó como terminado en el Catálogo
		detalle  TEXT NOT NULL DEFAULT ''       -- sus logros la última vez, en JSON
	);`,
	// 5: lo que dicen los logros, en español (0.11.20). Un texto corregido allá es otro, y se traduce de nuevo.
	`CREATE TABLE traducciones (original TEXT PRIMARY KEY, texto TEXT NOT NULL); -- vacío: no hacía falta
	ALTER TABLE ra_juegos ADD COLUMN traducido INTEGER NOT NULL DEFAULT 0;`,
	// 6: el lomo real de un juego físico (0.11.24). Ver lomos.go.
	`ALTER TABLE fisicos ADD COLUMN lomo TEXT NOT NULL DEFAULT '';        -- huella; vacío: se dibuja
	-- El servidor de portadas escribe «_» donde va «&».
	UPDATE fisicos SET titulo = replace(titulo, ' _ ', ' & ') WHERE caja <> '';`,
}

func (c *Catalogo) migrar() error {
	var version int
	if err := c.bd.QueryRow("PRAGMA user_version").Scan(&version); err != nil {
		return err
	}
	for i := version; i < len(migraciones); i++ {
		tx, err := c.bd.Begin()
		if err != nil {
			return err
		}
		if _, err = tx.Exec(migraciones[i]); err == nil {
			_, err = tx.Exec(fmt.Sprintf("PRAGMA user_version = %d", i+1))
		}
		if err != nil {
			tx.Rollback()
			return fmt.Errorf("migración %d: %w", i+1, err)
		}
		if err := tx.Commit(); err != nil {
			return err
		}
	}
	return nil
}

// Juegos devuelve los de las carpetas elegidas, con lo jugado de cada uno.
func (c *Catalogo) Juegos() ([]Juego, error) {
	carpetas, err := c.Carpetas()
	if err != nil {
		return nil, err
	}
	conectada := map[int64]bool{}
	for _, x := range carpetas {
		conectada[x.ID] = x.Conectada
	}
	filas, err := c.bd.Query(`SELECT j.id, j.carpeta_id, j.consola, j.archivo, j.tamano, j.agregado, j.favorito,
		j.oficial, j.anio, j.genero, j.estudio, j.jugadores, j.portada, j.terminado,
		coalesce(r.total, 0), coalesce(r.ganados, 0), coalesce(r.traducido, 0), j.ra_version,
		count(s.id), coalesce(sum(s.segundos), 0), coalesce(max(s.inicio), 0)
		FROM juegos j JOIN carpetas c ON c.id = j.carpeta_id AND c.quitada = 0
		LEFT JOIN sesiones s ON s.juego_id = j.id
		LEFT JOIN ra_juegos r ON r.id = j.ra_juego AND EXISTS (SELECT 1 FROM ajustes WHERE clave = 'ra.clave')
		WHERE j.ausente = 0 GROUP BY j.id ORDER BY j.archivo`)
	if err != nil {
		return nil, err
	}
	defer filas.Close()
	lista := []Juego{} // vacía, no nil: a la interfaz le llegaría null
	for filas.Next() {
		var j Juego
		var carpeta int64
		var archivo, oficial string
		var version int
		if err := filas.Scan(&j.ID, &carpeta, &j.Consola, &archivo, &j.Tamano, &j.Agregado, &j.Favorito,
			&oficial, &j.Anio, &j.Genero, &j.Estudio, &j.Jugadores, &j.Portada, &j.Terminado,
			&j.Logros, &j.Ganados, &j.Traducido, &version, &j.Veces, &j.Segundos, &j.UltimaVez); err != nil {
			return nil, err
		}
		j.Archivo = filepath.Base(filepath.FromSlash(archivo))
		var n Nombre
		n, j.Reconocido = nombreDe(j.Archivo, oficial)
		j.Titulo, j.Orden, j.Region, j.Version, j.Espanol = n.Titulo, n.Orden, n.Region, n.Version, n.Espanol
		j.Disponible = conectada[carpeta]
		j.OtraVersion = j.Logros > 0 && version == versionOtra
		lista = append(lista, j)
	}
	return lista, filas.Err()
}

// nombreDe junta lo que dicen el archivo y el nombre oficial, si se reconoció el juego.
func nombreDe(archivo, oficial string) (n Nombre, reconocido bool) {
	n = LeerNombre(archivo)
	if oficial == "" {
		return n, false
	}
	// Del nombre oficial, el título; de su archivo, la traducción y la versión que tiene.
	o := leerOficial(oficial)
	o.Espanol = o.Espanol || n.Espanol
	if n.Region != "" {
		o.Region = n.Region
	}
	if n.Version != "" {
		o.Version = n.Version
	}
	return o, true
}

// PonerFavorito marca o desmarca un juego.
func (c *Catalogo) PonerFavorito(id int64, si bool) error {
	_, err := c.bd.Exec(`UPDATE juegos SET favorito = ? WHERE id = ?`, si, id)
	return err
}

// Archivo devuelve la ruta completa del juego y su consola, si el archivo sigue ahí.
func (c *Catalogo) Archivo(id int64) (ruta string, consola Consola, err error) {
	var carpeta, archivo, idConsola string
	err = c.bd.QueryRow(`SELECT c.ruta, j.archivo, j.consola FROM juegos j JOIN carpetas c ON c.id = j.carpeta_id
		WHERE j.id = ?`, id).Scan(&carpeta, &archivo, &idConsola)
	if err != nil {
		return "", consola, err
	}
	consola, ok := buscarConsola(idConsola)
	if !ok {
		return "", consola, fmt.Errorf("consola desconocida: %s", idConsola)
	}
	ruta = filepath.Join(carpeta, filepath.FromSlash(archivo))
	if _, err := os.Stat(ruta); err != nil {
		return "", consola, ErrNoEsta
	}
	return ruta, consola, nil
}

// EmpezarSesion anota que se abrió un juego. Su tiempo se va sumando con SumarTiempo.
func (c *Catalogo) EmpezarSesion(juego int64) (int64, error) {
	r, err := c.bd.Exec(`INSERT INTO sesiones (juego_id, inicio) VALUES (?, ?)`, juego, time.Now().Unix())
	if err != nil {
		return 0, err
	}
	return r.LastInsertId()
}

func (c *Catalogo) SumarTiempo(sesion int64, d time.Duration) error {
	_, err := c.bd.Exec(`UPDATE sesiones SET segundos = segundos + ? WHERE id = ?`, int64(d.Round(time.Second)/time.Second), sesion)
	return err
}

// BorrarSesion: el emulador no alcanzó a abrir el juego, así que no cuenta como jugado.
func (c *Catalogo) BorrarSesion(sesion int64) error {
	_, err := c.bd.Exec(`DELETE FROM sesiones WHERE id = ?`, sesion)
	return err
}

func (c *Catalogo) ajuste(clave string) string {
	var v string
	c.bd.QueryRow(`SELECT valor FROM ajustes WHERE clave = ?`, clave).Scan(&v) // sin fila: vacío
	return v
}

func (c *Catalogo) ponerAjuste(clave, valor string) error {
	_, err := c.bd.Exec(`INSERT INTO ajustes (clave, valor) VALUES (?, ?)
		ON CONFLICT (clave) DO UPDATE SET valor = excluded.valor`, clave, valor)
	return err
}
