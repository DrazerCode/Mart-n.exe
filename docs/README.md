# Cómo está hecho Martín.exe

Esta carpeta explica el código para poder tocarlo con confianza. Se actualiza en cada etapa.

## La idea en una frase

Go hace el trabajo pesado (archivos, base de datos, actualizar) y una ventana web dentro
del .exe dibuja la interfaz. **Wails v3** une las dos partes: desde JavaScript se llama a
funciones de Go como si fueran locales.

## Carpetas

```
Mart-n.exe/
  main.go                 arranque: crea la ventana, carga la interfaz y registra los servicios
  go.mod / go.sum         dependencias de Go (Wails y las que vengan)
  internal/
    app/servicio.go       datos generales: versión de la app
    biblioteca/           la colección de música en SQLite (no depende de Wails: futura herramienta aparte)
      bd.go               abre la base y crea/actualiza sus tablas (migraciones)
      carpetas.go         agregar, quitar y listar carpetas de música
      volumen*.go         reconocer un USB o disco externo aunque cambie de letra
      escaner.go          leer las carpetas (solo lo nuevo o cambiado)
      lector.go           etiquetas de cada archivo
      duracion.go         duración de MP3 y FLAC sin decodificar el audio
      portadas.go         miniaturas de 300 y 600 px y color promedio
      vigilante.go        detectar cambios en las carpetas y unidades que se conectan
      consultas.go        lo que pide la interfaz: resumen, discos, canciones, escuchas
      testdata/           MP3 y FLAC de prueba (diminutos)
    musica/servicio.go    conecta la biblioteca con la interfaz (métodos, eventos, /medios)
  frontend/               la interfaz (va metida dentro del .exe)
    index.html            esqueleto: barra lateral + página
    css/paleta.css        colores de la identidad, claro y oscuro (la misma de las maquetas)
    css/app.css           estilos de la barra lateral, banners, paneles
    css/fuentes.css       IBM Plex Sans/Mono y Bricolage Grotesque, guardadas en fuentes/
    js/app.js             arranque: lee la dirección y dibuja la página
    js/areas.js           las 4 áreas y sus secciones  ← aquí se agregan secciones nuevas
    js/barra-lateral.js   desplegables de cada área
    js/rutas.js           direcciones tipo #/musica/coleccion
    js/modo.js            claro / oscuro / como Windows
    js/go.js              puente para llamar a Go
    js/paginas/           una página por archivo
  build/windows/          ícono (chucao) y manifiesto del .exe
  maquetas/               diseños de referencia
  .github/workflows/      compilación automática en GitHub
```

## Cómo se llama a Go desde JavaScript

1. En Go, un método público de un servicio registrado en `main.go`:
   ```go
   func (s *Servicio) InfoVersion() map[string]string { ... }
   ```
2. En JavaScript:
   ```js
   import { llamar } from "./go.js";
   const v = await llamar("app.Servicio.InfoVersion");
   ```
   `"app.Servicio.InfoVersion"` = paquete `app` (carpeta `internal/app`), tipo `Servicio`, método `InfoVersion`.
3. Go también puede avisar a la interfaz: `Event.Emit("musica:cambio", resumen)` en Go y
   `escuchar("musica:cambio", (r) => ...)` en JavaScript.

## Dónde se guardan los datos

En Windows: `%AppData%\Martin.exe\` (en Linux: `~/.config/Martin.exe/`).

- `martin.db`: la base de datos. Se puede abrir con [DB Browser for SQLite](https://sqlitebrowser.org) para mirarla.
- `portadas/`: miniaturas de las portadas.

Borrar esa carpeta deja la app como nueva (tus archivos de música no se tocan nunca).

## La base de datos

| Tabla | Guarda |
| --- | --- |
| `carpetas` | Cada carpeta de música: número de serie de la unidad + ruta dentro de ella. |
| `artistas` | Nombre y nombre para ordenar («Prisioneros, Los»). |
| `discos` | Título, artista, año, género, portada y su color promedio. |
| `canciones` | Ruta (relativa a su carpeta), título, pista, duración, tamaño y fecha del archivo, escuchas, calificación, si tiene letra o acordes. |
| `escuchas` | Cada vez que se escuchó una canción (servirá al Descubridor). |

Para cambiar la estructura **no se edita** la migración 1 de `bd.go`: se agrega una nueva al final de la lista.
Así la base de quien ya usa la app se actualiza sola.

## Cómo se leen las carpetas

1. Se recorre la carpeta y se compara cada archivo con la base por **tamaño y fecha**. Si no cambió, no se abre.
2. Los archivos nuevos o cambiados se abren en paralelo (uno por núcleo del procesador).
3. Todo se guarda de una vez (una transacción): si algo falla, no queda nada a medias.
4. Lo que ya no está se borra de la base, **salvo** que la unidad esté desconectada: entonces se conserva.

Con 1.500 MP3 de prueba (150 discos con portada): primera lectura 1,6 s; las siguientes, 5 ms.
Para medir con tu música: `MARTIN_CARPETA_PRUEBA="D:\Música" go test -run Velocidad -v ./internal/biblioteca/`

Mientras la app está abierta, el vigilante relee 3 s después del último cambio en una carpeta
y revisa cada 20 s si se conectó una unidad que faltaba.

## Pruebas

`go test ./...` corre las pruebas (también en GitHub en cada cambio).

## Normas de diseño que ya están en el código

- Sin ítem «Inicio» en la barra lateral: pulsar un área abre su página de inicio.
- Cada área es un desplegable contraído por defecto; toda la fila lo despliega.
  Si ya estás dentro del área, pulsarla de nuevo la contrae.
- Sin textos de ayuda en la app.

## Compilar

**Lo normal:** subir los cambios a GitHub. La acción «Compilar» genera `Martin.exe` y lo deja en
Actions → la ejecución → artefacto `Martin-windows`. También comprueba que compila en Linux.

**En tu PC con Windows** (necesitas [Go](https://go.dev/dl/) 1.26 o más nuevo):

```bash
go run github.com/tc-hib/go-winres@v0.3.3 make --in build/windows/winres.json --arch amd64
go build -ldflags "-H windowsgui" -o Martin.exe .
```

El primer comando pone el ícono del chucao y el nombre en el .exe; sin él, el .exe funciona igual.

**En Linux:** instalar `libgtk-4-dev` y `libwebkitgtk-6.0-dev`, y luego `go build -o martin .`

## Decisiones y por qué

| Decisión | Por qué |
| --- | --- |
| Go + Wails v3 | Mismo lenguaje que el Actualizador y Unir PDF; la interfaz web reutiliza las maquetas; compila para Windows y Linux. Elegido tras comparar con C# + Avalonia (prueba en el commit `b8b4341`, PR #3). |
| JavaScript sin framework | Menos capas que aprender. Cada página es una función que devuelve HTML. Si crece mucho, se puede pasar a Svelte. |
| Fuentes dentro del .exe | La app funciona sin internet y se ve igual siempre. |
| Direcciones con `#/…` | Permite volver atrás y abrir una sección directo sin recargar nada. |
| Compilar para Windows desde Linux | Wails no necesita cgo en Windows: GitHub compila más rápido y gratis. |

## Hoja de ruta

[Martín.exe: Hoja de ruta hacia la v0.1](https://claude.ai/artifact/Ku53WivyL1pL6ehHHDsaJB)
