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
