# Hoja de ruta

Dónde va Martín.exe y qué sigue. El detalle técnico de lo ya hecho está en [README.md](README.md).
Se actualiza al cerrar cada etapa. Última revisión: 22-12-2026, versión 0.8.10.

## Música

| Versión | Tema | Estado |
|---|---|---|
| v0.1 | Colección (Cover Flow), reproductor, Actualizador | Cerrada |
| v0.2 | Listas manuales e inteligentes, estrellas, carpeta de entrada | Cerrada |
| v0.3 | Sonido: ecualizador, salida, crossfade, nivelación, modo FLAC | Cerrada |
| v0.4 | Salidas: AirPlay (HomePod), Google Cast, DLNA | Cerrada |
| v0.5 | Remoto: página web para iPhone y iPad | Cerrada |
| v0.6 | Metadatos: editor, autocompletar, arreglo automático | Buena por ahora; Martin irá anotando mejoras |
| v0.7 | Letras, portadas mejoradas y karaoke | Cerrada |
| v0.8 | Descubridor: tus gustos, música nueva, mezclas | Cerrada |
| **v0.9** | **Ensayo: afinador, metrónomo y acordes** | **En curso** |
| v0.10 | Cancionero | Pendiente |
| v0.11 | Tablaturas | Pendiente |
| v1.0 | Música completa | Pendiente |

### v0.9, por etapas

Cada etapa toma el siguiente número 0.8.x libre al publicarse.

1. **Afinador** (0.8.1): hecho; 0.8.2 a 0.8.5 arreglan el sonido de la nota de referencia (desde la 0.8.5 suena como archivo WAV, sin Web Audio); 0.8.6 suma el modo manual para entrenar el oído.
2. **Favoritas y teclado** (0.8.7): hecho, a pedido de Martin y antes del Metrónomo. Corazón y lista fija «Favoritas», ±5 segundos, artista y disco clicables en la barra, y toda la app manejable con el teclado.
3. **Metrónomo** (0.8.8): hecho.
4. **Remoto al día** (0.8.9): hecho; falta que Martin lo pruebe en su iPhone y iPad. Listas, Favoritas, estrellas, letra, ±5 segundos, Descubridor, Metrónomo y Afinador de oído en el teléfono.
   El Afinador **con micrófono** va en una página https propia en GitHub Pages (Martin la eligió el 2026-12-22 frente a un certificado propio o Tailscale): Safari no da el micrófono por http. Falta activar Pages y probarla.
5. **Acordes** (0.8.10): hecho; falta que Martin lo pruebe. Diccionario calculado para cualquier afinación de guitarra, ukelele y bajo, con sonido, favoritos y acordes propios.
6. **0.9.0** cierra la versión.

Orden de prioridad de instrumentos: guitarra, ukelele, bajo.

### v0.10 Cancionero

- Acordes sobre la letra, buscador y filtros.
- Cancioneros propios (por ejemplo, «Música chilena»), usando el diccionario de la v0.9.
- Detección de acordes desde el MP3, mostrados al reproducir.
- Modo escenario: pantalla completa, sin barra lateral.

### v0.11 Tablaturas

Editor de tablaturas del estilo de Guitar Pro.

### Postergado

- **Whisper** (sincronizar letras con IA cuando LRCLIB no las tiene): revisar cerca de cerrar la v1.0, solo si hace falta.
- **YouTube Data API** para el Descubridor: solo si las muestras de Apple no bastan.
- **Extractor de audio** de videos locales con FFmpeg: aceptado, sin versión asignada.

## Después de Música

- **Inicio general** de todas las áreas, cuando haya al menos dos hechas: se abre al iniciar la app y con clic en el chucao de la barra lateral. Se diseña en conjunto con Martin.
- **Videojuegos**: catálogo con portadas y filtros, como la Colección, que lanza los juegos en emuladores desde la app. Propuesta para jugar en TV, celular o iPad: lo retro con un emulador web; lo pesado, emulado en el PC y transmitido (Sunshine + Moonlight).
- **Biblioteca**: libros, cómics, manga y documentos. Integrará la app de traducción de EPUB que Martin ya tiene.
- **Cartelera**: series y películas.
- **Servidor propio** de bajo consumo, después de la v1.0, para no depender de que el PC esté encendido. La IA pesada seguiría en el PC.
- **Linux**: la app ya compila; falta publicar una versión.
