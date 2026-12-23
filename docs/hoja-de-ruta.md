# Hoja de ruta

Dónde va Martín.exe y qué sigue. El detalle técnico de lo ya hecho está en [README.md](README.md).
Se actualiza al cerrar cada etapa. Última revisión: 22-12-2026, versión 0.9.1.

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
| v0.9 | Ensayo: afinador, metrónomo y acordes | Cerrada |
| **v0.10** | **Cancionero** | **Sigue** |
| v0.11 | Tablaturas | Pendiente |
| v1.0 | Música completa | Pendiente |

Orden de prioridad de instrumentos: guitarra, ukelele, bajo.

### v0.10 Cancionero

Plan aprobado por Martin el 22-12-2026. Los números 0.9.x son tentativos.

1. **Arreglo previo** (0.9.1, hecho): cerrar bien los FLAC y correr las pruebas también en Windows.
2. **Canción con acordes** (0.9.2, hecho): ver y editar acordes sobre la letra, canciones propias sin archivo, transponer,
   cejilla y diagramas con el diccionario de la v0.9.
3. **Buscador y cancioneros** (0.9.3, hecho): filtros por artista, género, tono y acordes; cancioneros propios (por ejemplo, «Música chilena»).
4. **Detección de acordes desde el audio** (0.9.4), en segundo plano y mostrados al reproducir. Parte con mayores y menores.
5. **Modo escenario** (0.9.5): pantalla completa, sin barra lateral, letra grande y avance automático.
6. **Cierre** (0.10.0).

Decisiones:

- Los acordes se guardan en la base de datos, en formato ChordPro (`[Am]texto`); no se escriben en los archivos de música.
- La detección usa primero un cálculo propio, sin descargas; un modelo de IA solo si falla mucho.
- Lo detectado es un borrador: nunca pisa lo que Martin editó.
- Pantalla (22-12-2026): lista a la izquierda que se puede ocultar, y la canción a la derecha. Si la canción no cabe, se desliza sola, con velocidad regulable.
- Exportar a PDF (estaba en la maqueta) queda fuera de esta versión.

### v0.11 Tablaturas

Editor de tablaturas del estilo de Guitar Pro.

### Postergado

- **Whisper** (sincronizar letras con IA cuando LRCLIB no las tiene): revisar cerca de cerrar la v1.0, solo si hace falta.
- **YouTube Data API** para el Descubridor: solo si las muestras de Apple no bastan.
- **Extractor de audio** de videos locales con FFmpeg: aceptado, sin versión asignada.

## Después de Música

- **App propia para iPhone**: Martin la quiere tras cerrar la v0.9, instalada con BloomBox (lo está probando). Sobre el Remoto suma micrófono directo y música guardada en el teléfono, sin PC.
- **Inicio general** de todas las áreas, cuando haya al menos dos hechas: se abre al iniciar la app y con clic en el chucao de la barra lateral. Se diseña en conjunto con Martin.
- **Videojuegos**: catálogo con portadas y filtros, como la Colección, que lanza los juegos en emuladores desde la app. Propuesta para jugar en TV, celular o iPad: lo retro con un emulador web; lo pesado, emulado en el PC y transmitido (Sunshine + Moonlight).
- **Biblioteca**: libros, cómics, manga y documentos. Integrará la app de traducción de EPUB que Martin ya tiene.
- **Cartelera**: series y películas.
- **Servidor propio** de bajo consumo, después de la v1.0, para no depender de que el PC esté encendido. La IA pesada seguiría en el PC.
- **Linux**: la app ya compila; falta publicar una versión.
