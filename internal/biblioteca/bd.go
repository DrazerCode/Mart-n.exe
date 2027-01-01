// Paquete biblioteca: la colección de música guardada en una base de datos SQLite.
//
// No sabe nada de ventanas ni de Wails: solo lee carpetas y guarda datos.
// Así puede convertirse más adelante en la herramienta independiente
// "biblioteca-musical" con su propio repo.
package biblioteca

import (
	"database/sql"
	"fmt"
	"os"
	"path/filepath"
	"sync"

	_ "modernc.org/sqlite" // SQLite escrito en Go puro: compila igual en Windows y Linux
)

// Biblioteca es la colección: la base de datos más la carpeta donde se guardan las portadas.
type Biblioteca struct {
	bd              *sql.DB
	portadas        string     // carpeta de miniaturas de portadas
	escritor        sync.Mutex // una sola lectura de carpetas a la vez
	escritorEntrada sync.Mutex // una sola importación de la carpeta de entrada a la vez
	analizador      sync.Mutex // un solo análisis de volumen a la vez
	colores         sync.Map   // portadas procesadas en esta sesión: huella → *tareaPortada
}

// Abrir abre (o crea) la base de datos dentro de la carpeta de datos indicada.
// Estructura de esa carpeta:
//
//	martin.db    la base de datos
//	portadas/    miniaturas de 300 y 600 px
func Abrir(carpetaDatos string) (*Biblioteca, error) {
	portadas := filepath.Join(carpetaDatos, "portadas")
	if err := os.MkdirAll(portadas, 0o755); err != nil {
		return nil, err
	}
	// _pragma: claves foráneas activas, modo WAL (lecturas mientras se escribe), espera si está ocupada.
	dsn := "file:" + filepath.ToSlash(filepath.Join(carpetaDatos, "martin.db")) +
		"?_pragma=foreign_keys(1)&_pragma=journal_mode(WAL)&_pragma=busy_timeout(5000)"
	bd, err := sql.Open("sqlite", dsn)
	if err != nil {
		return nil, err
	}
	b := &Biblioteca{bd: bd, portadas: portadas}
	if err := b.migrar(); err != nil {
		bd.Close()
		return nil, fmt.Errorf("preparando la base de datos: %w", err)
	}
	return b, nil
}

func (b *Biblioteca) Cerrar() error { return b.bd.Close() }

// migraciones: cada elemento lleva la base de una versión a la siguiente.
// NUNCA se cambia una que ya existe: para modificar la estructura se agrega una nueva al final.
var migraciones = []string{
	// 1: estructura inicial (v0.1)
	`
	CREATE TABLE carpetas (
		id             INTEGER PRIMARY KEY,
		volumen        TEXT NOT NULL,          -- número de serie de la unidad ("" si no aplica)
		ruta           TEXT NOT NULL,          -- ruta dentro de la unidad, sin la letra (E:)
		ultima_ruta    TEXT NOT NULL,          -- ruta completa donde se vio por última vez
		agregada       INTEGER NOT NULL,       -- fecha (Unix)
		ultima_lectura INTEGER NOT NULL DEFAULT 0,
		UNIQUE (volumen, ruta)
	);
	CREATE TABLE artistas (
		id           INTEGER PRIMARY KEY,
		nombre       TEXT NOT NULL UNIQUE COLLATE NOCASE,
		nombre_orden TEXT NOT NULL             -- "Beatles, The" para ordenar
	);
	CREATE TABLE discos (
		id         INTEGER PRIMARY KEY,
		artista_id INTEGER NOT NULL REFERENCES artistas(id),
		titulo     TEXT NOT NULL COLLATE NOCASE,
		anio       INTEGER NOT NULL DEFAULT 0,
		genero     TEXT NOT NULL DEFAULT '',
		portada    TEXT NOT NULL DEFAULT '',   -- huella de la imagen; archivos en portadas/
		color      TEXT NOT NULL DEFAULT '',   -- color promedio de la portada (#RRGGBB)
		agregado   INTEGER NOT NULL,
		UNIQUE (artista_id, titulo)
	);
	CREATE TABLE canciones (
		id            INTEGER PRIMARY KEY,
		carpeta_id    INTEGER NOT NULL REFERENCES carpetas(id) ON DELETE CASCADE,
		ruta          TEXT NOT NULL,           -- relativa a la carpeta
		disco_id      INTEGER NOT NULL REFERENCES discos(id),
		titulo        TEXT NOT NULL,
		artista       TEXT NOT NULL DEFAULT '',-- artista de la canción (puede ser un invitado)
		pista         INTEGER NOT NULL DEFAULT 0,
		num_disco     INTEGER NOT NULL DEFAULT 0,
		duracion_ms   INTEGER NOT NULL DEFAULT 0,
		tamano        INTEGER NOT NULL,
		modificada    INTEGER NOT NULL,        -- fecha del archivo: si cambia, se vuelve a leer
		agregada      INTEGER NOT NULL,
		escuchas      INTEGER NOT NULL DEFAULT 0,
		calificacion  INTEGER NOT NULL DEFAULT 0,
		tiene_letra   INTEGER NOT NULL DEFAULT 0,
		tiene_acordes INTEGER NOT NULL DEFAULT 0,
		UNIQUE (carpeta_id, ruta)
	);
	CREATE INDEX canciones_disco ON canciones(disco_id);
	CREATE TABLE escuchas (
		id         INTEGER PRIMARY KEY,
		cancion_id INTEGER NOT NULL REFERENCES canciones(id) ON DELETE CASCADE,
		fecha      INTEGER NOT NULL
	);
	CREATE INDEX escuchas_cancion ON escuchas(cancion_id);
	`,
	// 2: listas de reproducción (v0.2)
	`
	CREATE TABLE listas (
		id         INTEGER PRIMARY KEY,
		nombre     TEXT NOT NULL,
		tipo       TEXT NOT NULL DEFAULT 'manual', -- manual | pendientes | inteligente
		reglas     TEXT NOT NULL DEFAULT '',       -- solo inteligentes (JSON)
		creada     INTEGER NOT NULL,
		modificada INTEGER NOT NULL
	);
	CREATE TABLE lista_canciones (
		id         INTEGER PRIMARY KEY,
		lista_id   INTEGER NOT NULL REFERENCES listas(id) ON DELETE CASCADE,
		cancion_id INTEGER NOT NULL REFERENCES canciones(id) ON DELETE CASCADE,
		posicion   INTEGER NOT NULL,
		agregada   INTEGER NOT NULL,
		UNIQUE (lista_id, cancion_id)
	);
	CREATE INDEX lista_canciones_cancion ON lista_canciones(cancion_id);
	INSERT INTO listas (nombre, tipo, creada, modificada)
		VALUES ('Pendientes por escuchar', 'pendientes', unixepoch(), unixepoch());
	`,
	// 3: ajustes guardados en la base (carpeta de entrada, v0.2)
	`
	CREATE TABLE ajustes (
		clave TEXT PRIMARY KEY,
		valor TEXT NOT NULL
	);
	`,
	// 4: nivelación de volumen (ReplayGain). analisis: 0 = pendiente, 1 = listo, -1 = no se pudo.
	`ALTER TABLE canciones ADD COLUMN ganancia_pista REAL;
	ALTER TABLE canciones ADD COLUMN ganancia_disco REAL;
	ALTER TABLE canciones ADD COLUMN pico REAL;
	ALTER TABLE canciones ADD COLUMN sonoridad REAL;      -- LUFS medidos (para calcular la del disco)
	ALTER TABLE canciones ADD COLUMN disco_de_etiqueta INTEGER NOT NULL DEFAULT 0; -- ganancia_disco vino del archivo
	ALTER TABLE canciones ADD COLUMN analisis INTEGER NOT NULL DEFAULT 0;`,
	// 5: modo FLAC (v0.3). En el MP3 que tiene gemelo en FLAC: flac_id; el FLAC queda oculto.
	`ALTER TABLE canciones ADD COLUMN flac_id INTEGER;
	ALTER TABLE canciones ADD COLUMN oculta INTEGER NOT NULL DEFAULT 0;`,
	// 6: arreglo automático de metadatos (v0.6, 0.5.5). Un registro por disco revisado y,
	// si se cambió, las etiquetas de antes de cada canción para poder deshacerlo.
	`CREATE TABLE arreglos (
		id               INTEGER PRIMARY KEY,
		disco_id         INTEGER NOT NULL,
		estado           TEXT NOT NULL,         -- arreglado | dudoso | sin_resultado | al_dia | deshecho | revisado | ignorado
		titulo           TEXT NOT NULL DEFAULT '',
		artista          TEXT NOT NULL DEFAULT '',
		antes_titulo     TEXT NOT NULL DEFAULT '',
		antes_artista    TEXT NOT NULL DEFAULT '',
		coincidencia     INTEGER NOT NULL DEFAULT 0,
		cambios          INTEGER NOT NULL DEFAULT 0,
		portada_cambiada INTEGER NOT NULL DEFAULT 0,
		portada_vieja    TEXT NOT NULL DEFAULT '', -- archivo en respaldos/ ('' = no tenía)
		nota             TEXT NOT NULL DEFAULT '',
		fecha            INTEGER NOT NULL
	);
	CREATE INDEX arreglos_disco ON arreglos(disco_id);
	CREATE TABLE respaldo_etiquetas (
		arreglo_id INTEGER NOT NULL REFERENCES arreglos(id) ON DELETE CASCADE,
		cancion_id INTEGER NOT NULL,
		etiquetas  TEXT NOT NULL                -- JSON de metadatos.Etiquetas antes del cambio
	);
	CREATE INDEX respaldo_arreglo ON respaldo_etiquetas(arreglo_id);`,
	// 7: letras (v0.7). letra_buscada: 0 = falta buscar, 1 = listo (tiene o es instrumental), -1 = LRCLIB no la tiene.
	`ALTER TABLE canciones ADD COLUMN letra_buscada INTEGER NOT NULL DEFAULT 0;`,
	// 8: portadas mejoradas (v0.7, 0.6.2): original más grande o agrandada con IA, con respaldo.
	`CREATE TABLE portadas_mejoradas (
		id            INTEGER PRIMARY KEY,
		disco_id      INTEGER NOT NULL,
		estado        TEXT NOT NULL,            -- mejorada | sin_mejora | al_dia | deshecha
		fuente        TEXT NOT NULL DEFAULT '', -- MusicBrainz | Apple Music | IA
		antes_lado    INTEGER NOT NULL DEFAULT 0,
		despues_lado  INTEGER NOT NULL DEFAULT 0,
		portada_vieja TEXT NOT NULL DEFAULT '', -- archivo en respaldos/ ('' = no tenía)
		nota          TEXT NOT NULL DEFAULT '',
		fecha         INTEGER NOT NULL
	);
	CREATE INDEX portadas_mejoradas_disco ON portadas_mejoradas(disco_id);`,
	// 9: Descubridor, música nueva (v0.8): identificadores de MusicBrainz de tus artistas
	// y las recomendaciones de cada día/semana (guardadas para no repetir ni buscar de nuevo).
	`CREATE TABLE artistas_mb (
		clave    TEXT PRIMARY KEY,           -- nombre en minúsculas
		mbid     TEXT NOT NULL DEFAULT '',   -- '' = MusicBrainz no lo conoce
		revisado INTEGER NOT NULL
	);
	CREATE TABLE descubrimientos (
		id          INTEGER PRIMARY KEY,
		periodo     TEXT NOT NULL,              -- 2026-12-20 (canciones del día) | 2026-W51 (discos de la semana)
		tipo        TEXT NOT NULL,              -- cancion | disco
		artista     TEXT NOT NULL,
		artista_mbid TEXT NOT NULL DEFAULT '',
		titulo      TEXT NOT NULL,
		disco       TEXT NOT NULL DEFAULT '',
		anio        INTEGER NOT NULL DEFAULT 0,
		portada     TEXT NOT NULL DEFAULT '',   -- URL de la imagen
		muestra     TEXT NOT NULL DEFAULT '',   -- URL de la muestra de 30 s
		enlaces     TEXT NOT NULL DEFAULT '{}', -- JSON {apple, youtube, bandcamp, gratis}
		afinidad    INTEGER NOT NULL DEFAULT 0,
		segura      INTEGER NOT NULL DEFAULT 1,
		motivo      TEXT NOT NULL DEFAULT '',
		puente      TEXT NOT NULL DEFAULT '',   -- tu artista que lo conecta
		estado      TEXT NOT NULL DEFAULT '',   -- '' | guardado | descartado
		creado      INTEGER NOT NULL
	);
	CREATE INDEX descubrimientos_periodo ON descubrimientos(periodo);`,
	// 10: Mezclas (v0.8): artistas parecidos según ListenBrainz (claves en minúsculas),
	// guardados al buscar música nueva. Sirven para juntar en una mezcla a tus artistas
	// que se parecen aunque tengan otro género escrito.
	`CREATE TABLE parecidos (
		origen   TEXT NOT NULL,
		parecido TEXT NOT NULL,
		puntaje  REAL NOT NULL,             -- 0–1 (1 = el más parecido)
		fecha    INTEGER NOT NULL,
		PRIMARY KEY (origen, parecido)
	);`,
	// 11: lista fija «Favoritas» (0.8.7). Ser favorita es estar en esta lista.
	`INSERT INTO listas (nombre, tipo, creada, modificada)
		VALUES ('Favoritas', 'favoritas', unixepoch(), unixepoch());`,
	// 12: Cancionero (v0.10): hojas (letra con acordes, en ChordPro) y cancioneros propios.
	// Si se borra la canción de la Colección, la hoja se queda.
	`CREATE TABLE hojas (
		id           INTEGER PRIMARY KEY,
		cancion_id   INTEGER REFERENCES canciones(id) ON DELETE SET NULL, -- NULL = propia o sin archivo
		de_coleccion INTEGER NOT NULL DEFAULT 0,  -- nació de una canción de la Colección
		titulo       TEXT NOT NULL,
		artista      TEXT NOT NULL DEFAULT '',
		genero       TEXT NOT NULL DEFAULT '',    -- '' = el de su disco
		tono         TEXT NOT NULL DEFAULT '',
		transporte   INTEGER NOT NULL DEFAULT 0,  -- semitonos
		cejilla      INTEGER NOT NULL DEFAULT 0,  -- traste
		velocidad    INTEGER NOT NULL DEFAULT 0,  -- del deslizador (0 = automática)
		texto        TEXT NOT NULL DEFAULT '',    -- ChordPro
		acordes      TEXT NOT NULL DEFAULT '[]',  -- JSON: los distintos que usa (para filtrar)
		creada       INTEGER NOT NULL,
		modificada   INTEGER NOT NULL
	);
	CREATE UNIQUE INDEX hojas_cancion ON hojas(cancion_id);
	CREATE TABLE cancioneros (
		id     INTEGER PRIMARY KEY,
		nombre TEXT NOT NULL,
		creado INTEGER NOT NULL
	);
	CREATE TABLE cancionero_hojas (
		cancionero_id INTEGER NOT NULL REFERENCES cancioneros(id) ON DELETE CASCADE,
		hoja_id       INTEGER NOT NULL REFERENCES hojas(id) ON DELETE CASCADE,
		PRIMARY KEY (cancionero_id, hoja_id)
	);
	CREATE INDEX cancionero_hojas_hoja ON cancionero_hojas(hoja_id);`,
	// 13: acordes detectados desde el audio (v0.10). Son un borrador: los de una hoja nunca se tocan.
	`CREATE TABLE acordes_detectados (
		cancion_id INTEGER PRIMARY KEY REFERENCES canciones(id) ON DELETE CASCADE,
		version    INTEGER NOT NULL,            -- del detector: si mejora, se vuelve a escuchar
		estado     INTEGER NOT NULL,            -- 1 listo, -1 no se pudo
		tono       TEXT NOT NULL DEFAULT '',
		tramos     TEXT NOT NULL DEFAULT '[]'   -- JSON: [{t: segundo, a: acorde}]
	);`,
	// 14: tiempo de ensayo (0.10.1) y portada propia de una hoja (huella, como en discos).
	// Si se borra la hoja, su tiempo queda: sigue contando en la semana y en la racha.
	`CREATE TABLE ensayo (
		dia         TEXT NOT NULL,     -- «2026-12-22», hora local
		herramienta TEXT NOT NULL,     -- metronomo, acordes, cancionero
		hoja_id     INTEGER REFERENCES hojas(id) ON DELETE SET NULL,
		segundos    INTEGER NOT NULL
	);
	CREATE INDEX ensayo_dia ON ensayo(dia, herramienta, hoja_id, segundos);
	CREATE INDEX ensayo_hoja ON ensayo(hoja_id);
	ALTER TABLE hojas ADD COLUMN portada TEXT NOT NULL DEFAULT '';`,
	// 15: en qué segundo suena cada acorde de una hoja (0.10.4). Es JSON de la interfaz
	// (ensayo/guion.js): se vuelve a calcular si cambian los acordes.
	`ALTER TABLE hojas ADD COLUMN ubicacion TEXT NOT NULL DEFAULT '';`,
	// 16: letras traducidas (0.10.5).
	`CREATE TABLE traducciones (
		cancion_id INTEGER PRIMARY KEY REFERENCES canciones(id) ON DELETE CASCADE,
		huella     TEXT NOT NULL,   -- de la letra que se tradujo
		lineas     TEXT NOT NULL    -- JSON: una por línea ("" = no hace falta)
	);`,
	// 17: cola e historial de «Agregar» (0.10.7).
	`CREATE TABLE audios (
		id          INTEGER PRIMARY KEY,
		video       TEXT NOT NULL DEFAULT '',  -- de YouTube
		ruta        TEXT NOT NULL DEFAULT '',  -- o un archivo del PC
		titulo      TEXT NOT NULL DEFAULT '',
		artista     TEXT NOT NULL DEFAULT '',
		disco       TEXT NOT NULL DEFAULT '',
		anio        INTEGER NOT NULL DEFAULT 0,
		duracion_ms INTEGER NOT NULL DEFAULT 0,
		portada     TEXT NOT NULL DEFAULT '',  -- huella
		estado      TEXT NOT NULL,             -- nuevo | revisar | espera | listo | error
		problema    TEXT NOT NULL DEFAULT '',
		cancion_id  INTEGER REFERENCES canciones(id) ON DELETE SET NULL,
		fecha       INTEGER NOT NULL
	);
	CREATE INDEX audios_cancion ON audios(cancion_id);`,
	// 18: el disco de la Colección elegido para un audio de «Agregar» (0.10.8): toma sus datos.
	`ALTER TABLE audios ADD COLUMN disco_id INTEGER REFERENCES discos(id) ON DELETE SET NULL;`,
	// 19: tablaturas (v0.11). El contenido es JSON de la interfaz (ensayo/tablatura.js).
	`CREATE TABLE tablaturas (
		id          INTEGER PRIMARY KEY,
		titulo      TEXT NOT NULL,
		instrumento TEXT NOT NULL,             -- guitarra | ukelele | bajo
		afinacion   TEXT NOT NULL DEFAULT '',  -- el nombre que se muestra
		cuerdas     TEXT NOT NULL,             -- JSON: notas MIDI, de grave a aguda
		compas      TEXT NOT NULL,             -- «4/4»
		bpm         INTEGER NOT NULL,
		contenido   TEXT NOT NULL,             -- JSON: compases, pulsos y notas
		creada      INTEGER NOT NULL,
		modificada  INTEGER NOT NULL
	);`,
	// 20: la canción del Cancionero de una tablatura (0.10.14). Si se borra la canción, la tablatura queda.
	`ALTER TABLE tablaturas ADD COLUMN hoja_id INTEGER REFERENCES hojas(id) ON DELETE SET NULL;
	CREATE INDEX tablaturas_hoja ON tablaturas(hoja_id);`,
	// 21: listas de YouTube en «Agregar» (0.11.1). La marca que se le pondrá a la canción, y si el
	// título y el artista vienen de la lista (al mirar el video se cambian por los suyos).
	`ALTER TABLE audios ADD COLUMN marca_id INTEGER REFERENCES listas(id) ON DELETE SET NULL;
	ALTER TABLE audios ADD COLUMN provisorio INTEGER NOT NULL DEFAULT 0;`,
	// 22: la libreta de la mascota (0.11.22): notas libres. Ver libreta.go.
	`CREATE TABLE libreta (
		id     INTEGER PRIMARY KEY,
		texto  TEXT NOT NULL,
		creada INTEGER NOT NULL,
		lista  INTEGER NOT NULL DEFAULT 0       -- cuándo se dio por resuelta; 0 = pendiente
	);`,
}

// migrar aplica las migraciones que falten. SQLite guarda el número en "user_version".
func (b *Biblioteca) migrar() error {
	var version int
	if err := b.bd.QueryRow("PRAGMA user_version").Scan(&version); err != nil {
		return err
	}
	for i := version; i < len(migraciones); i++ {
		tx, err := b.bd.Begin()
		if err != nil {
			return err
		}
		if _, err := tx.Exec(migraciones[i]); err != nil {
			tx.Rollback()
			return fmt.Errorf("migración %d: %w", i+1, err)
		}
		if _, err := tx.Exec(fmt.Sprintf("PRAGMA user_version = %d", i+1)); err != nil {
			tx.Rollback()
			return err
		}
		if err := tx.Commit(); err != nil {
			return err
		}
	}
	return nil
}
