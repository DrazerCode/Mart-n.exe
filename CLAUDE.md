# Martín.exe

App de escritorio personal de Martin, para un solo usuario: Música, Videojuegos, Biblioteca (libros y cómics) y Cartelera (series y películas). Hoy solo Música tiene contenido.
Go + Wails v3, interfaz en JavaScript sin framework, SQLite. Windows primero; siempre debe compilar en Linux.

Todo en español: respuestas, código, comentarios, commits, PR y textos de la app.

## Qué leer (solo lo que toque la tarea)

- `docs/README.md`: cómo está hecho el código. Es largo: busca la sección con `grep -n '^#' docs/README.md`.
- `docs/hoja-de-ruta.md`: qué está hecho, qué sigue y qué quedó postergado. Léelo al empezar una versión o etapa.
- `docs/normas.md`: normas de diseño y de producto. Léelo antes de tocar la interfaz.
- `docs/mascotas.md`: normas de las mascotas. Léelo antes de crear o cambiar una mascota, un baile, un accesorio o una interacción.
- `docs/claude-code.md`: preparar el PC con Windows (para Martin).

## Comandos

```bash
go test ./internal/biblioteca/          # pruebas de un paquete (cambia la ruta)
go test ./...                           # todas las de Go
cd frontend/js && node --test           # todas las de JavaScript
go vet ./...
go build -ldflags "-H windowsgui" -o Martin.exe .   # .exe de prueba en Windows
```

La interfaz va dentro del .exe (`go:embed`): un cambio en `frontend/` se ve al recompilar y abrir de nuevo.
En Linux, compilar o probar los paquetes que usan Wails (`.`, `internal/app`, `internal/musica`) pide `libgtk-4-dev` y `libwebkitgtk-6.0-dev`.

## Cuidado

- El .exe de prueba usa los **datos reales** de Martin (`%AppData%\Martin.exe`), y Metadatos, Arreglo automático y Carpeta de entrada escriben o mueven sus archivos de música. Para probar eso o una migración, usa datos aparte y copias de canciones (ver `docs/claude-code.md`).
- Base de datos: nunca edites una migración existente de `internal/biblioteca/bd.go`; agrega una nueva al final.
- No edites a mano `descarga/version.json` (lo escribe «Publicar»).
- El repositorio es **público**: nada de claves, datos personales ni música.
- `biblioteca`, `metadatos`, `salidas`, `remoto`, `descubrir` y `sinvoz` no dependen de Wails. Mantenlo así: cada módulo debe poder salir como herramienta aparte.

## Forma de trabajo

- Optimiza recursos: una conversación por versión o etapa, junta pedidos, capturas de pantalla solo si cambia el diseño, y no vigiles la CI ni los PR.
- Martin quiere entender el código y poder tocarlo: explica qué se hizo y por qué, y actualiza `docs/README.md` en cada etapa.
- Lo visual se decide con opciones concretas: propón 2 o 3 y recomienda una.
- Rama nueva desde `main` actualizado y PR; nunca directo a `main`. **Martin** une los PR y publica (Actions › «Publicar»).
- Antes de empezar, `git fetch` y revisa ramas y PR abiertos: también se trabaja desde la nube. No toques lo que otra rama tenga a medias.
- La versión se sube solo en `internal/app/version.go`, y sus novedades se escriben en `frontend/js/novedades/versiones.js` (si faltan, fallan las pruebas). El trabajo de la v0.N usa 0.(N-1).x y 0.N.0 la cierra (la v0.9 va en 0.8.x y cierra en 0.9.0).
- Anota las decisiones sin que Martin lo pida. Cuando decida algo que valga para más adelante (diseño, producto, prioridades, algo descartado o postergado) o se cierre una etapa, en ese mismo turno:
  - Normas de diseño o producto: `docs/normas.md`. Avance, orden de etapas e ideas futuras: `docs/hoja-de-ruta.md`.
  - Una línea por decisión, con fecha y el motivo si lo dio. Si cambia una anterior, reemplázala; no dejes las dos.
  - Solo lo que Martin decidió, no tus propuestas ni ajustes de una sola vez. Si dudas, pregúntale.
  - Va en la rama y el PR de lo que se esté haciendo; si no hay ninguno, en una rama y un PR propios. Súbelo a GitHub y dile en una línea qué anotaste.
  - No lo anotes en este archivo, que debe seguir breve, ni pongas datos personales, compras o precios: el repo es público.
