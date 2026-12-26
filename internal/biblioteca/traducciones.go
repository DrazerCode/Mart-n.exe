package biblioteca

// Letras traducidas (0.10.5): se guardan para no pagar dos veces la misma en DeepL. Van junto a
// una huella de la letra: si la letra cambia, la traducción vieja deja de servir.

import (
	"crypto/sha1"
	"encoding/hex"
	"encoding/json"
	"strings"
)

func huellaLetra(lineas []string) string {
	s := sha1.Sum([]byte(strings.Join(lineas, "\n")))
	return hex.EncodeToString(s[:])[:16]
}

// Traduccion guardada de esa letra, línea por línea; nil si no hay.
func (b *Biblioteca) Traduccion(cancion int64, lineas []string) []string {
	var crudo string
	if b.bd.QueryRow(`SELECT lineas FROM traducciones WHERE cancion_id = ? AND huella = ?`, cancion, huellaLetra(lineas)).Scan(&crudo) != nil {
		return nil
	}
	var r []string
	if json.Unmarshal([]byte(crudo), &r) != nil || len(r) != len(lineas) {
		return nil
	}
	return r
}

func (b *Biblioteca) GuardarTraduccion(cancion int64, lineas, traduccion []string) error {
	crudo, err := json.Marshal(traduccion)
	if err != nil {
		return err
	}
	_, err = b.bd.Exec(`INSERT INTO traducciones (cancion_id, huella, lineas) VALUES (?, ?, ?)
		ON CONFLICT (cancion_id) DO UPDATE SET huella = excluded.huella, lineas = excluded.lineas`, cancion, huellaLetra(lineas), string(crudo))
	return err
}

// ClaveDeepL: la que pegó Martin en Ajustes ("" = ninguna).
func (b *Biblioteca) ClaveDeepL() string { return b.ajuste("traducir.deepl") }

func (b *Biblioteca) PonerClaveDeepL(clave string) error {
	return b.ponerAjuste("traducir.deepl", strings.TrimSpace(clave))
}
