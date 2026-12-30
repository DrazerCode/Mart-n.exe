package biblioteca

// Mascota (0.11.4): lo que la interfaz necesita de la base para Maqui, Mamerta y Bodoca.
//
// Las reglas (huevo, vidas, cuidados) están en frontend/js/mascota/reglas.js. Aquí solo
// se guarda su estado, un texto JSON en `ajustes`.
// Va en `ajustes` y no en una tabla propia porque es un solo dato que se lee y se escribe entero.

import (
	"encoding/json"
	"errors"
)

const claveMascota = "mascota"

var ErrMascotaInvalida = errors.New("el estado de la mascota no es JSON")

// LeerMascota devuelve el estado guardado ("" = todavía no hay). Un error no es lo mismo que "":
// si se confundieran, la interfaz partiría de cero y borraría sus vidas.
func (b *Biblioteca) LeerMascota() (string, error) {
	var v string
	err := b.bd.QueryRow(`SELECT coalesce(max(valor), '') FROM ajustes WHERE clave = ?`, claveMascota).Scan(&v)
	return v, err
}

func (b *Biblioteca) GuardarMascota(estado string) error {
	var o map[string]any
	if json.Unmarshal([]byte(estado), &o) != nil || o == nil {
		return ErrMascotaInvalida
	}
	return b.ponerAjuste(claveMascota, estado)
}

// GenerosOidos: los géneros que se han escuchado alguna vez. Cada uno descubre su baile.
func (b *Biblioteca) GenerosOidos() ([]string, error) {
	filas, err := b.bd.Query(`SELECT DISTINCT d.genero FROM escuchas e JOIN canciones c ON c.id = e.cancion_id
		JOIN discos d ON d.id = c.disco_id ORDER BY d.genero`)
	if err != nil {
		return nil, err
	}
	defer filas.Close()
	lista := []string{}
	for filas.Next() {
		var g string
		if err := filas.Scan(&g); err != nil {
			return nil, err
		}
		lista = append(lista, g)
	}
	return lista, filas.Err()
}
