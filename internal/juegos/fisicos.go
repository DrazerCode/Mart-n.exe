package juegos

import (
	"context"
	"crypto/sha1"
	"encoding/hex"
	"errors"
	"image"
	"os"
	"regexp"
	"slices"
	"strings"
	"time"

	_ "golang.org/x/image/webp" // las imágenes bajadas de internet suelen venir así
)

// Los juegos físicos: cartuchos y discos que Martin tiene, con su avance y una bitácora.
// No dependen de ningún archivo. La portada sale del mismo servidor que las del Catálogo o de
// una imagen suya.

// Fisico es un juego de la repisa.
type Fisico struct {
	ID        int64  `json:"id"`
	Consola   string `json:"consola"`
	Titulo    string `json:"titulo"`
	Caja      string `json:"caja"` // el nombre de su portada en el servidor ("" = no hay o es propia)
	Portada   string `json:"portada"`
	Lomo      string `json:"lomo"`   // huella del lomo real ("" = se dibuja)
	Estado    string `json:"estado"` // sin | jugando | pausa | terminado
	Avance    int    `json:"avance"` // 0 a 100
	Edicion   string `json:"edicion"`
	Desde     string `json:"desde"` // las fechas van como «2026», «2026-12» o «2026-12-31»
	Horas     int    `json:"horas"`
	Terminado string `json:"terminado"`
	Agregado  int64  `json:"agregado"`
	Notas     []Nota `json:"notas"` // la bitácora, de la más nueva a la más antigua
}

// Nota de la bitácora.
type Nota struct {
	ID    int64  `json:"id"`
	Fecha int64  `json:"fecha"` // fecha Unix
	Texto string `json:"texto"`
}

var estados = []string{"sin", "jugando", "pausa", "terminado"}

var (
	ErrFaltaTitulo = errors.New("falta el título")
	ErrFecha       = errors.New("esa fecha no se entiende")
	ErrImagen      = errors.New("esa imagen no se puede leer")
)

var reFecha = regexp.MustCompile(`^\d{4}(-\d{2}(-\d{2})?)?$`)

// fechaValida acepta un año, un mes o un día completo: de un juego antiguo a veces solo se recuerda el año.
func fechaValida(f string) bool {
	if f == "" {
		return true
	}
	if !reFecha.MatchString(f) {
		return false
	}
	_, err := time.Parse("2006-01-02"[:len(f)], f)
	return err == nil
}

func hoy() string { return time.Now().Format("2006-01-02") }

// Fisicos devuelve los de la repisa, con su bitácora.
func (c *Catalogo) Fisicos() ([]Fisico, error) {
	filas, err := c.bd.Query(`SELECT id, consola, titulo, caja, portada, lomo, estado, avance, edicion, desde, horas, terminado, agregado
		FROM fisicos ORDER BY id`)
	if err != nil {
		return nil, err
	}
	defer filas.Close()
	lista, donde := []Fisico{}, map[int64]int{}
	for filas.Next() {
		f := Fisico{Notas: []Nota{}}
		if err := filas.Scan(&f.ID, &f.Consola, &f.Titulo, &f.Caja, &f.Portada, &f.Lomo, &f.Estado, &f.Avance, &f.Edicion, &f.Desde, &f.Horas, &f.Terminado, &f.Agregado); err != nil {
			return nil, err
		}
		donde[f.ID] = len(lista)
		lista = append(lista, f)
	}
	if err := filas.Err(); err != nil {
		return nil, err
	}
	notas, err := c.bd.Query(`SELECT id, fisico_id, fecha, texto FROM notas ORDER BY fecha DESC, id DESC`)
	if err != nil {
		return nil, err
	}
	defer notas.Close()
	for notas.Next() {
		var n Nota
		var de int64
		if err := notas.Scan(&n.ID, &de, &n.Fecha, &n.Texto); err != nil {
			return nil, err
		}
		if i, ok := donde[de]; ok {
			lista[i].Notas = append(lista[i].Notas, n)
		}
	}
	return lista, notas.Err()
}

// GuardarFisico agrega el juego (con ID 0) o guarda sus cambios, y devuelve su ID. La portada
// no se baja aquí sino en PortadasFisicas: agregar un juego no espera a internet.
func (c *Catalogo) GuardarFisico(f Fisico) (int64, error) {
	f.Titulo, f.Edicion = strings.TrimSpace(f.Titulo), strings.TrimSpace(f.Edicion)
	if f.Titulo == "" {
		return 0, ErrFaltaTitulo
	}
	if _, ok := cualquierConsola(f.Consola); !ok {
		return 0, errors.New("consola desconocida: " + f.Consola)
	}
	if !slices.Contains(estados, f.Estado) {
		f.Estado = "sin"
	}
	if !fechaValida(f.Desde) || !fechaValida(f.Terminado) {
		return 0, ErrFecha
	}
	// La fecha va con el estado: terminarlo la pone, y volver atrás la quita.
	if f.Estado != "terminado" {
		f.Terminado = ""
	} else if f.Terminado == "" {
		f.Terminado = hoy()
	}
	f.Avance, f.Horas = min(max(f.Avance, 0), 100), max(f.Horas, 0)
	if f.ID == 0 {
		r, err := c.bd.Exec(`INSERT INTO fisicos (consola, titulo, caja, estado, avance, edicion, desde, horas, terminado, agregado)
			VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`, f.Consola, f.Titulo, f.Caja, f.Estado, f.Avance, f.Edicion, f.Desde, f.Horas, f.Terminado, time.Now().Unix())
		if err != nil {
			return 0, err
		}
		return r.LastInsertId()
	}
	// Si ahora es otra caja (u otra consola), la portada de antes ya no sirve.
	_, err := c.bd.Exec(`UPDATE fisicos SET portada = CASE WHEN caja = ?2 AND consola = ?1 THEN portada ELSE '' END,
		lomo = CASE WHEN consola = ?1 THEN lomo ELSE '' END,
		consola = ?1, caja = ?2, titulo = ?3, estado = ?4, avance = ?5, edicion = ?6, desde = ?7, horas = ?8, terminado = ?9 WHERE id = ?10`,
		f.Consola, f.Caja, f.Titulo, f.Estado, f.Avance, f.Edicion, f.Desde, f.Horas, f.Terminado, f.ID)
	return f.ID, err
}

// BorrarFisico lo saca de la repisa, con su bitácora.
func (c *Catalogo) BorrarFisico(id int64) error {
	_, err := c.bd.Exec(`DELETE FROM fisicos WHERE id = ?`, id)
	return err
}

// Anotar agrega algo a la bitácora de un juego, con la fecha de ahora.
func (c *Catalogo) Anotar(fisico int64, texto string) error {
	if texto = strings.TrimSpace(texto); texto == "" {
		return nil
	}
	_, err := c.bd.Exec(`INSERT INTO notas (fisico_id, fecha, texto) VALUES (?, ?, ?)`, fisico, time.Now().Unix(), texto)
	return err
}

// CambiarNota la corrige sin mover su fecha. Sin texto, la borra.
func (c *Catalogo) CambiarNota(id int64, texto string) (err error) {
	if texto = strings.TrimSpace(texto); texto == "" {
		_, err = c.bd.Exec(`DELETE FROM notas WHERE id = ?`, id)
	} else {
		_, err = c.bd.Exec(`UPDATE notas SET texto = ? WHERE id = ?`, texto, id)
	}
	return err
}

// BuscarCaja busca un juego por su título entre las portadas de esa consola. Sin resultados si
// el servidor no tiene las suyas (Switch y PlayStation 5): ahí el título se escribe a mano.
func (c *Catalogo) BuscarCaja(ctx context.Context, idConsola, que string) ([]Opcion, error) {
	consola, ok := cualquierConsola(idConsola)
	palabras, lista := clavesDe(que), []Opcion{}
	if !ok || consola.Base == "" || len(palabras) == 0 {
		return lista, nil
	}
	c.muUltima.Lock()
	defer c.muUltima.Unlock()
	if c.cajasDe != consola.ID {
		nombres, err := c.listaDeCajas(ctx, consola)
		if err != nil {
			return nil, err
		}
		c.cajas, c.cajasDe = nil, consola.ID
		for _, n := range nombres {
			o := leerOficial(n)
			c.cajas = append(c.cajas, Opcion{n, o.Titulo, o.Region, true})
		}
	}
	donde := map[string]int{}
	for _, o := range c.cajas {
		t := clave(o.Titulo)
		if !tieneTodas(t, palabras) {
			continue
		}
		if i, ya := donde[t+o.Region]; ya {
			if mejor([]string{lista[i].Nombre, o.Nombre}, o.Region) == o.Nombre {
				lista[i] = o
			}
			continue
		}
		donde[t+o.Region] = len(lista)
		lista = append(lista, o)
	}
	return primeras(lista), nil
}

// PortadasFisicas baja las que faltan y dice cuántas llegaron. Lo que no se pudo queda para la próxima.
func (c *Catalogo) PortadasFisicas(ctx context.Context) (int, error) {
	lista, err := c.Fisicos()
	if err != nil {
		return 0, err
	}
	llegaron := 0
	for _, f := range lista {
		if f.Caja == "" {
			continue
		}
		if f.Portada != "" {
			if _, err := os.Stat(c.RutaPortada(f.Portada)); err == nil {
				continue
			}
		}
		consola, ok := cualquierConsola(f.Consola)
		if !ok || consola.Base == "" {
			continue
		}
		huella, err := c.traerPortada(ctx, consola, f.Caja)
		if err != nil {
			return llegaron, err // sin internet no vale la pena insistir
		}
		// Si mientras tanto cambió de caja, no le toca.
		if _, err := c.bd.Exec(`UPDATE fisicos SET portada = ? WHERE id = ? AND caja = ?`, huella, f.ID, f.Caja); err != nil {
			return llegaron, err
		}
		if huella != "" {
			llegaron++
		}
	}
	return llegaron, nil
}

// PonerImagen usa una imagen de Martin como portada (una foto de su caja, por ejemplo). Se copia:
// el archivo original no se toca.
func (c *Catalogo) PonerImagen(id int64, ruta string) error {
	archivo, err := os.Open(ruta)
	if err != nil {
		return err
	}
	defer archivo.Close()
	img, _, err := image.Decode(archivo)
	if err != nil {
		return ErrImagen
	}
	h := sha1.New()
	h.Write([]byte(ruta + time.Now().String())) // otra foto con el mismo nombre es otra portada
	huella := hex.EncodeToString(h.Sum(nil)[:8])
	if err := c.guardarPortada(huella, img); err != nil {
		return err
	}
	_, err = c.bd.Exec(`UPDATE fisicos SET portada = ?, caja = '' WHERE id = ?`, huella, id)
	return err
}
