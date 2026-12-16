# Prueba de tecnología (Etapa 1 de la hoja de ruta)

Dos mini apps que hacen **exactamente lo mismo**, cada una con una tecnología distinta, para
elegir con datos con cuál se construye Martín.exe. No son código definitivo: se descartan después.

| Carpeta | Tecnología | Interfaz | Audio |
| --- | --- | --- | --- |
| `wails/` | Go + Wails v3.1 | HTML, CSS y JavaScript (WebView2 de Windows) | `<audio>` del navegador |
| `avalonia/` | C# + Avalonia 12 (.NET 10) | XAML nativo (dibuja con Skia) | NAudio (solo Windows) |

Las dos hacen cuatro cosas:

1. **Elegir carpeta** y leer todas las canciones (MP3, FLAC, M4A, OGG), también en USB o disco externo.
2. Mostrar los discos en un **Cover Flow** con portadas reales y reflejo.
3. Ver las canciones del disco al centro y **reproducir** (play, pausa, anterior, siguiente, barra de tiempo, volumen).
4. **Precargar** la siguiente canción para que el cambio sea inmediato.

## Cómo probarlas

1. Entra a la pestaña **Actions** del repo → «Prueba de tecnología» → la ejecución más reciente →
   descarga el artefacto `prueba-tecnologia-windows` (un .zip con los dos .exe).
2. Abre cada .exe. Windows puede avisar «Windows protegió su PC» porque no están firmados:
   «Más información» → «Ejecutar de todas formas».
3. En cada una, elige tu carpeta de música y anota:

| Qué mirar | Dónde |
| --- | --- |
| Tiempo de lectura de la carpeta | Arriba, junto al número de canciones |
| Fluidez del Cover Flow | Recorre con la rueda o las flechas ← →; arriba a la derecha sale el número de **fps** (60 = perfecto) |
| Arranque | Cuánto tarda en aparecer la ventana |
| Cambio de canción | ¿Hay silencio o corte al pasar a la siguiente? |
| El código | Abre `wails/frontend/app.js` y `avalonia/VentanaPrincipal.axaml.cs`: ¿cuál entiendes mejor? |

## Lo que ya se sabe (medido al compilar)

| | Wails | Avalonia |
| --- | --- | --- |
| Tamaño del .exe | ~12 MB | ~49 MB (incluye .NET completo) |
| Necesita instalar algo | WebView2 (ya viene en Windows 10/11) | Nada |
| Funcionaría en Linux | Sí, sin cambios | La interfaz sí; el audio (NAudio) habría que cambiarlo |
| Líneas de código | ~580 | ~520 |

## Cómo está armada cada una

**Wails** (`wails/`)
- `main.go`: abre la ventana y registra la biblioteca como "servicio".
- `biblioteca.go`: lee la carpeta en paralelo, agrupa en discos y entrega portadas y audio por `/medios/...`.
- `frontend/`: la interfaz. `app.js` llama a Go con `Call.ByName("main.Biblioteca.Escanear", carpeta)`.
  Los colores vienen de `paleta.css`, la misma de las maquetas.

**Avalonia** (`avalonia/`)
- `VentanaPrincipal.axaml`: el diseño de la ventana (como HTML, pero en XAML).
- `VentanaPrincipal.axaml.cs`: la lógica de la ventana y el Cover Flow, animado cuadro a cuadro.
- `Biblioteca.cs`: lo mismo que `biblioteca.go`.
- `Reproductor.cs`: la cola y la precarga con NAudio.

## Compilar a mano (opcional)

- Wails: `cd wails && GOOS=windows CGO_ENABLED=0 go build -ldflags "-H windowsgui" -o PruebaWails.exe .`
- Avalonia: `cd avalonia && dotnet publish -c Release -r win-x64 -o salida`
