package biblioteca

// Lectura de carpetas (el "escaneo").
//
// Es incremental: un archivo que ya está en la base con el mismo tamaño y la
// misma fecha de modificación no se vuelve a abrir. Por eso la primera lectura
// tarda unos segundos y las siguientes son casi instantáneas.

import (
	"database/sql"
	"io/fs"
	"path/filepath"
	"runtime"
	"strings"
	"sync"
	"time"

	"github.com/DrazerCode/Mart-n.exe/internal/metadatos"
)

// Resultado resume una lectura.
type Resultado struct {
	Nuevas        int     `json:"nuevas"`
	Actualizadas  int     `json:"actualizadas"`
	Borradas      int     `json:"borradas"`
	SinCambios    int     `json:"sinCambios"`
	Desconectadas int     `json:"desconectadas"` // carpetas cuya unidad no está
	Segundos      float64 `json:"segundos"`
}

// Progreso se informa mientras se leen archivos.
type Progreso struct {
	Leidos int `json:"leidos"`
	Total  int `json:"total"`
}

// Leer lee todas las carpetas conectadas.
func (b *Biblioteca) Leer(avisar func(Progreso)) (Resultado, error) {
	if err := b.nombrarGeneros(); err != nil {
		return Resultado{}, err
	}
	carpetas, err := b.Carpetas()
	if err != nil {
		return Resultado{}, err
	}
	return b.leerCarpetas(carpetas, avisar)
}

// nombrarGeneros pone nombre a los géneros que quedaron guardados como número («17» es «Rock»).
// Hasta la 0.11.5 se guardaban tal cual venían en el archivo.
func (b *Biblioteca) nombrarGeneros() error {
	filas, err := b.bd.Query(`SELECT DISTINCT genero FROM discos WHERE genero GLOB '[0-9(]*'`)
	if err != nil {
		return err
	}
	var generos []string
	for filas.Next() {
		var g string
		if err := filas.Scan(&g); err != nil {
			filas.Close()
			return err
		}
		generos = append(generos, g)
	}
	filas.Close()
	if err := filas.Err(); err != nil {
		return err
	}
	for _, g := range generos {
		if nombre := metadatos.LimpiarGenero(g); nombre != g {
			if _, err := b.bd.Exec(`UPDATE discos SET genero = ? WHERE genero = ?`, nombre, g); err != nil {
				return err
			}
		}
	}
	return nil
}

// LeerCarpeta lee una sola carpeta.
func (b *Biblioteca) LeerCarpeta(id int64, avisar func(Progreso)) (Resultado, error) {
	carpetas, err := b.Carpetas()
	if err != nil {
		return Resultado{}, err
	}
	for _, c := range carpetas {
		if c.ID == id {
			return b.leerCarpetas([]Carpeta{c}, avisar)
		}
	}
	return Resultado{}, nil
}

// pendiente es un archivo que hay que abrir (nuevo o modificado).
type pendiente struct {
	carpeta    int64
	rel, abs   string
	tamano     int64
	modificada int64
	existente  int64 // id si ya estaba en la base (modificado), 0 si es nuevo
	ficha      ficha
}

// repasarMalLeidas marca, una sola vez, las canciones que hay que volver a leer porque cambió
// la forma de leerlas (0.10.13): las que entraron sin sus etiquetas (ver leerDeRespaldo; se
// reconocen porque quedaron sin artista) y las que llevan de disco el nombre de su carpeta.
// Las de una unidad desconectada se leen cuando vuelva.
//
// Una carpeta que hacía de disco para varios artistas y cuyo nombre dice algo («Anime», no
// «#-G») pasa a ser una lista, para no perder ese grupo (Martin, 28-12-2026).
func (b *Biblioteca) repasarMalLeidas() error {
	const clave, hecho = "lectura.repaso", "2"
	if b.ajuste(clave) == hecho {
		return nil
	}
	filas, err := b.bd.Query(`SELECT c.id, c.ruta, c.artista, c.oculta, d.titulo, d.artista_id, k.ultima_ruta FROM canciones c
		JOIN discos d ON d.id = c.disco_id JOIN carpetas k ON k.id = c.carpeta_id ORDER BY c.ruta`)
	if err != nil {
		return err
	}
	type grupo struct {
		canciones []int64
		artistas  map[int64]bool
		eraDisco  bool
	}
	grupos := map[string]*grupo{}
	var ids []int64
	for filas.Next() {
		var id, idArtista int64
		var oculta bool
		var ruta, artista, disco, raiz string
		if err := filas.Scan(&id, &ruta, &artista, &oculta, &disco, &idArtista, &raiz); err != nil {
			filas.Close()
			return err
		}
		carpeta := nombreCarpeta(filepath.Join(raiz, filepath.FromSlash(ruta)))
		comoDisco := strings.EqualFold(disco, carpeta)
		if artista == "" || comoDisco {
			ids = append(ids, id)
		}
		g := grupos[carpeta]
		if g == nil {
			g = &grupo{artistas: map[int64]bool{}}
			grupos[carpeta] = g
		}
		if !oculta {
			g.canciones = append(g.canciones, id)
		}
		g.artistas[idArtista] = true
		g.eraDisco = g.eraDisco || comoDisco
	}
	filas.Close()
	if err := filas.Err(); err != nil {
		return err
	}
	tx, err := b.bd.Begin()
	if err != nil {
		return err
	}
	defer tx.Rollback()
	for _, id := range ids {
		if _, err := tx.Exec(`UPDATE canciones SET modificada = 0 WHERE id = ?`, id); err != nil {
			return err
		}
	}
	ahora := time.Now().Unix()
	for nombre, g := range grupos {
		if !g.eraDisco || len(g.artistas) < 2 || len([]rune(nombre)) <= 3 {
			continue
		}
		r, err := tx.Exec(`INSERT INTO listas (nombre, tipo, creada, modificada)
			SELECT ?1, ?2, ?3, ?3 WHERE NOT EXISTS (SELECT 1 FROM listas WHERE nombre = ?1 COLLATE NOCASE)`, nombre, TipoManual, ahora)
		if err != nil {
			return err
		}
		if n, _ := r.RowsAffected(); n == 0 {
			continue // ya hay una lista con ese nombre: no se toca
		}
		lista, _ := r.LastInsertId()
		for i, id := range g.canciones {
			if _, err := tx.Exec(`INSERT INTO lista_canciones (lista_id, cancion_id, posicion, agregada) VALUES (?, ?, ?, ?)`, lista, id, i+1, ahora); err != nil {
				return err
			}
		}
	}
	if _, err := tx.Exec(`INSERT INTO ajustes (clave, valor) VALUES (?, ?)
		ON CONFLICT (clave) DO UPDATE SET valor = excluded.valor`, clave, hecho); err != nil {
		return err
	}
	return tx.Commit()
}

func nombreCarpeta(ruta string) string { return filepath.Base(filepath.Dir(ruta)) }

func (b *Biblioteca) leerCarpetas(carpetas []Carpeta, avisar func(Progreso)) (Resultado, error) {
	b.escritor.Lock()
	defer b.escritor.Unlock()
	inicio := time.Now()
	var res Resultado
	if avisar == nil {
		avisar = func(Progreso) {}
	}

	if err := b.repasarMalLeidas(); err != nil {
		return res, err
	}

	var pendientes []*pendiente
	vistas := map[int64]map[string]bool{} // carpeta → rutas encontradas
	conocidas := map[int64]map[string][3]int64{}

	// 1. Recorrer cada carpeta y decidir qué archivos hay que abrir.
	for _, c := range carpetas {
		if !c.Conectada {
			res.Desconectadas++
			continue // sus canciones se conservan: solo no se pueden reproducir
		}
		previas, err := b.cancionesDeCarpeta(c.ID)
		if err != nil {
			return res, err
		}
		conocidas[c.ID] = previas
		vistas[c.ID] = map[string]bool{}
		filepath.WalkDir(c.Ruta, func(ruta string, d fs.DirEntry, err error) error {
			if err != nil || d.IsDir() || !esAudio(ruta) {
				return nil // una carpeta sin permiso no detiene la lectura
			}
			info, err := d.Info()
			if err != nil {
				return nil
			}
			rel, _ := filepath.Rel(c.Ruta, ruta)
			rel = filepath.ToSlash(rel)
			vistas[c.ID][rel] = true
			antes, ok := previas[rel]
			if ok && antes[1] == info.Size() && antes[2] == info.ModTime().Unix() {
				res.SinCambios++
				return nil
			}
			p := &pendiente{carpeta: c.ID, rel: rel, abs: ruta, tamano: info.Size(), modificada: info.ModTime().Unix()}
			if ok {
				p.existente = antes[0]
			}
			pendientes = append(pendientes, p)
			return nil
		})
	}

	// 2. Abrir los archivos pendientes en paralelo (un trabajador por núcleo).
	total := len(pendientes)
	avisar(Progreso{0, total})
	var hechos int
	var mu sync.Mutex
	trabajos := make(chan *pendiente)
	var wg sync.WaitGroup
	for w := 0; w < runtime.NumCPU(); w++ {
		wg.Add(1)
		go func() {
			defer wg.Done()
			for p := range trabajos {
				p.ficha = leerFicha(p.abs)
				if p.ficha.imagen != nil {
					p.ficha.portada = b.procesarPortada(p.ficha.imagen)
					p.ficha.imagen = nil // no guardar 1.500 imágenes en memoria
				}
				mu.Lock()
				hechos++
				if hechos%25 == 0 || hechos == total {
					avisar(Progreso{hechos, total})
				}
				mu.Unlock()
			}
		}()
	}
	for _, p := range pendientes {
		trabajos <- p
	}
	close(trabajos)
	wg.Wait()

	// 3. Guardar todo en una sola transacción (rápido y sin estados a medias).
	tx, err := b.bd.Begin()
	if err != nil {
		return res, err
	}
	defer tx.Rollback()
	g := guardador{b: b, tx: tx, artistas: map[string]int64{}, discos: map[string]int64{}}
	ahora := time.Now().Unix()
	for _, p := range pendientes {
		if err := g.guardar(p, ahora); err != nil {
			return res, err
		}
		if p.existente != 0 {
			res.Actualizadas++
		} else {
			res.Nuevas++
		}
	}
	// Un disco recién armado con canciones que ya estaban no es nuevo: toma la fecha de ellas.
	if _, err := tx.Exec(`UPDATE discos SET agregado = coalesce((SELECT min(agregada) FROM canciones WHERE disco_id = discos.id), agregado)
		WHERE agregado = ?`, ahora); err != nil {
		return res, err
	}
	// 4. Borrar de la base lo que ya no está en la carpeta.
	for carpeta, previas := range conocidas {
		for rel, datos := range previas {
			if !vistas[carpeta][rel] {
				if err := rescatar(tx, datos[0], ahora); err != nil {
					return res, err
				}
				if _, err := tx.Exec(`DELETE FROM canciones WHERE id = ?`, datos[0]); err != nil {
					return res, err
				}
				res.Borradas++
			}
		}
		if _, err := tx.Exec(`UPDATE carpetas SET ultima_lectura = ? WHERE id = ?`, ahora, carpeta); err != nil {
			return res, err
		}
	}
	for _, c := range carpetas {
		if c.Conectada {
			tx.Exec(`UPDATE carpetas SET ultima_ruta = ? WHERE id = ?`, c.Ruta, c.ID)
		}
	}
	if err := emparejarFLAC(tx); err != nil {
		return res, err
	}
	if err := limpiarHuerfanos(tx); err != nil {
		return res, err
	}
	if err := tx.Commit(); err != nil {
		return res, err
	}
	res.Segundos = time.Since(inicio).Seconds()
	return res, nil
}

// rescatar: si la canción que desaparece en realidad se movió o se renombró (hay una
// canción recién agregada en esta misma lectura con el mismo título y tamaño), le pasa
// sus escuchas, calificación, fecha de agregada y su lugar en las listas, para que
// mover archivos no haga perder nada.
func rescatar(tx *sql.Tx, vieja int64, ahora int64) error {
	var nueva int64
	err := tx.QueryRow(`SELECT n.id FROM canciones n JOIN canciones v ON v.id = ?
		WHERE n.id <> v.id AND n.agregada = ? AND n.escuchas = 0
		  AND n.tamano = v.tamano AND n.titulo = v.titulo
		ORDER BY n.id LIMIT 1`, vieja, ahora).Scan(&nueva)
	if err == sql.ErrNoRows {
		return nil // se borró de verdad
	} else if err != nil {
		return err
	}
	pasos := []string{
		`UPDATE canciones SET (escuchas, calificacion, agregada) =
			(SELECT escuchas, calificacion, agregada FROM canciones WHERE id = ?2) WHERE id = ?1`,
		// La medición de volumen es del mismo archivo: no hace falta repetirla.
		`UPDATE canciones SET (ganancia_pista, pico, sonoridad, analisis) =
			(SELECT ganancia_pista, pico, sonoridad, analisis FROM canciones WHERE id = ?2) WHERE id = ?1 AND analisis = 0`,
		`UPDATE escuchas SET cancion_id = ?1 WHERE cancion_id = ?2`,
		`UPDATE OR IGNORE lista_canciones SET cancion_id = ?1 WHERE cancion_id = ?2`,
		`UPDATE OR IGNORE hojas SET cancion_id = ?1 WHERE cancion_id = ?2`, // sus acordes (cancionero.go)
		`UPDATE OR IGNORE acordes_detectados SET cancion_id = ?1 WHERE cancion_id = ?2`,
		`UPDATE audios SET cancion_id = ?1 WHERE cancion_id = ?2`,
		`UPDATE OR IGNORE traducciones SET cancion_id = ?1 WHERE cancion_id = ?2`,
		`UPDATE canciones SET tiene_acordes = (SELECT tiene_acordes FROM canciones WHERE id = ?2) WHERE id = ?1`,
	}
	for _, p := range pasos {
		if _, err := tx.Exec(p, nueva, vieja); err != nil {
			return err
		}
	}
	return nil
}

// cancionesDeCarpeta: ruta relativa → [id, tamaño, fecha].
func (b *Biblioteca) cancionesDeCarpeta(carpeta int64) (map[string][3]int64, error) {
	filas, err := b.bd.Query(`SELECT id, ruta, tamano, modificada FROM canciones WHERE carpeta_id = ?`, carpeta)
	if err != nil {
		return nil, err
	}
	defer filas.Close()
	m := map[string][3]int64{}
	for filas.Next() {
		var id, tam, mod int64
		var ruta string
		if err := filas.Scan(&id, &ruta, &tam, &mod); err != nil {
			return nil, err
		}
		m[ruta] = [3]int64{id, tam, mod}
	}
	return m, filas.Err()
}

// guardador escribe canciones, creando artistas y discos cuando hace falta.
type guardador struct {
	b        *Biblioteca
	tx       *sql.Tx
	artistas map[string]int64 // nombre en minúsculas → id
	discos   map[string]int64 // "artista|disco" → id
}

func (g *guardador) artista(nombre string) (int64, error) {
	clave := strings.ToLower(nombre)
	if id, ok := g.artistas[clave]; ok {
		return id, nil
	}
	var id int64
	err := g.tx.QueryRow(`INSERT INTO artistas (nombre, nombre_orden) VALUES (?, ?)
		ON CONFLICT (nombre) DO UPDATE SET nombre = nombre RETURNING id`, nombre, nombreOrden(nombre)).Scan(&id)
	g.artistas[clave] = id
	return id, err
}

func (g *guardador) disco(p *pendiente, ahora int64) (int64, error) {
	f := p.ficha
	artista, err := g.artista(f.artistaDisco)
	if err != nil {
		return 0, err
	}
	// Un disco que se llamaba como la carpeta se renombra en su lugar, para conservar su fecha y
	// lo que ya se le revisó. Si el artista ya tiene un «Sin disco», las canciones se le unen.
	if p.existente != 0 && f.album == sinDisco {
		if _, err := g.tx.Exec(`UPDATE discos SET titulo = ?1 WHERE id = (SELECT disco_id FROM canciones WHERE id = ?2)
			AND titulo = ?3 AND artista_id = ?4
			AND NOT EXISTS (SELECT 1 FROM discos WHERE titulo = ?1 AND artista_id = ?4)`,
			sinDisco, p.existente, nombreCarpeta(p.abs), artista); err != nil {
			return 0, err
		}
	}
	clave := strings.ToLower(f.artistaDisco + "|" + f.album)
	id, ok := g.discos[clave]
	if !ok {
		err = g.tx.QueryRow(`INSERT INTO discos (artista_id, titulo, anio, genero, agregado) VALUES (?, ?, ?, ?, ?)
			ON CONFLICT (artista_id, titulo) DO UPDATE SET titulo = titulo RETURNING id`,
			artista, f.album, f.anio, f.genero, ahora).Scan(&id)
		if err != nil {
			return 0, err
		}
		g.discos[clave] = id
	}
	// Completar año, género y portada si el disco aún no los tiene.
	if f.anio != 0 || f.genero != "" {
		g.tx.Exec(`UPDATE discos SET anio = CASE WHEN anio = 0 THEN ? ELSE anio END,
			genero = CASE WHEN genero = '' THEN ? ELSE genero END WHERE id = ?`, f.anio, f.genero, id)
	}
	if color, ok := g.b.colorDe(f.portada); ok {
		g.tx.Exec(`UPDATE discos SET portada = ?, color = ? WHERE id = ? AND portada = ''`, f.portada, color, id)
	}
	return id, nil
}

// medicion: al repasar un archivo que no cambió (modificada = 0, mismo tamaño) sigue valiendo
// el volumen ya medido.
func medicion(columna string) string {
	return columna + ` = CASE WHEN canciones.modificada = 0 AND canciones.tamano = excluded.tamano AND excluded.analisis = 0
		THEN canciones.` + columna + ` ELSE excluded.` + columna + ` END`
}

func (g *guardador) guardar(p *pendiente, ahora int64) error {
	disco, err := g.disco(p, ahora)
	if err != nil {
		return err
	}
	f := p.ficha
	// Nivelación: si el archivo trae ReplayGain se usa; si no, queda pendiente de análisis
	// (también cuando el archivo cambió: hay que medirlo de nuevo).
	analisis, sonoridad := 0, (*float64)(nil)
	if f.rg.pista != nil {
		analisis = 1
		l := ReferenciaLUFS - *f.rg.pista
		sonoridad = &l
	}
	_, err = g.tx.Exec(`INSERT INTO canciones
		(carpeta_id, ruta, disco_id, titulo, artista, pista, num_disco, duracion_ms, tamano, modificada, agregada, tiene_letra,
		 ganancia_pista, ganancia_disco, pico, sonoridad, disco_de_etiqueta, analisis)
		VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
		ON CONFLICT (carpeta_id, ruta) DO UPDATE SET
			disco_id = excluded.disco_id, titulo = excluded.titulo, artista = excluded.artista,
			pista = excluded.pista, num_disco = excluded.num_disco, duracion_ms = excluded.duracion_ms,
			tamano = excluded.tamano, modificada = excluded.modificada, tiene_letra = excluded.tiene_letra,
			`+medicion("ganancia_pista")+`, `+medicion("ganancia_disco")+`, `+medicion("pico")+`,
			`+medicion("sonoridad")+`, `+medicion("disco_de_etiqueta")+`, `+medicion("analisis"),
		p.carpeta, p.rel, disco, f.titulo, f.artista, f.pista, f.numDisco, f.duracionMs,
		p.tamano, p.modificada, ahora, f.tieneLetra,
		f.rg.pista, f.rg.disco, f.rg.pico, sonoridad, f.rg.disco != nil, analisis)
	return err
}
