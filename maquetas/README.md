# Maquetas de Martín.exe

Aquí se guardan las **maquetas visuales** (diseños de pantalla) de la app. No son la app: son dibujos en HTML que muestran cómo se verá cada pantalla, para decidir colores, distribución y textos antes de programar.

De las áreas, por ahora solo está **Música**, con la **paleta A · Musgo y mostaza** (elegida el 10-12-2026), en modo claro y oscuro.

También está la **mascota** ([`mascota/chucao.html`](mascota/chucao.html)): el chucao en píxel con todas sus animaciones, etapas, formas y accesorios. Doble clic para verlo en el navegador. Las imágenes están en `mascota/sprites/`, se dibujan con `mascota/sprites.py`, `perras.py` y `juanito.py`, y el archivo explica cómo funcionan y qué copiar para llevarlo a la app.

Desde el 10-12-2026 las maquetas llevan la **identidad gráfica de Martin** (repo privado `DrazerCode/Identidad`): sus colores, sus tipografías, el logo del chucao y sus íconos. La identidad ya era musgo y mostaza, así que la paleta elegida no cambió de idea: solo se ajustó cada color al tono exacto de la identidad (diferencias casi invisibles).

## Qué hay en cada carpeta

```
maquetas/musica/
├── capturas/   Imágenes PNG de cada pantalla (claro y oscuro). Lo más rápido para mirar.
├── html/       Las pantallas como páginas web normales: doble clic y se abren en el navegador.
│   ├── claro/
│   └── oscuro/
├── fuente/     Los archivos originales del lienzo de diseño de Claude (.dc.html + canvas.json).
├── logos/      Logo del chucao en blanco y negro (copiado sin cambios de la identidad): blanco para la barra oscura, negro para fondo claro.
├── paleta.css  Los colores y fuentes como variables CSS, para copiar a otro proyecto.
└── temas.json  Los mismos colores en JSON (los usa el script de exportación).
```

## Las pantallas

| Pantalla | Qué muestra |
|---|---|
| **Paleta** | Resumen de la paleta en claro y oscuro, y el acento de cada área. |
| **Inicio** | Página de entrada de Música: banner con el nombre del área, resúmenes y accesos rápidos. |
| **Colección** | La biblioteca de MP3: discos recientes, lista de canciones, estado (portada/letra) y editor de metadatos. |
| **Reproductor** | Reproductor con modo karaoke (quitar voz, tono), letra sincronizada con los acordes detectados del MP3 y ecualizador. |
| **Descubridor** | Recomendaciones según tu colección, en secciones “seguras” y “arriesgadas”. |
| **Afinador** | Afinador (guitarra, ukelele, bajo), metrónomo y diccionario de acordes. |
| **Cancionero** | Canciones con sus acordes: crear, editar, transponer y exportar a PDF. |

![Colección en modo claro](musica/capturas/Coleccion-claro.png)

## Paleta A · Musgo y mostaza

| Uso | Modo claro | Modo oscuro |
|---|---|---|
| Fondo | `#F2ECE0` | `#181712` |
| Paneles | `#FAF7EF` | `#22211A` |
| Fondo suave (chips, filas) | `#E9E2D4` | `#2C2A22` |
| Barra lateral | `#37461C` | `#151E05` |
| Texto | `#24221A` | `#ECE8D9` |
| Texto secundario | `#5F5B4E` | `#ADA896` |
| Bordes y líneas | `#D9D2C3` | `#39372E` |
| Principal (botones verdes) | `#4C5E2B` | `#A3B77B` |
| Acento de Música | `#B5820A` | `#DAA339` |
| Acento suave | `#F4E5C5` | `#3B2E18` |

La lista completa (16 colores por modo) está en [`musica/paleta.css`](musica/paleta.css).

### Acento de cada área

Cada área usa la misma base y cambia solo su color de acento (el punto de la barra lateral y el banner de su Inicio):

| Área | Contenido | Acento |
|---|---|---|
| **Música** | Colección, reproductor, afinador… | Mostaza `#B5820A` |
| **Videojuegos** | Juegos, partidas, logros | Ciruela `#865988` |
| **Biblioteca** | Libros, cómics, mangas, documentos | Grafito `#89867D` |
| **Cartelera** | Series, películas, documentales | Rojo telón `#A74D39` |

### Tipografías de la identidad (Google Fonts, gratuitas)

- **Bricolage Grotesque**: títulos.
- **IBM Plex Sans**: texto general (antes Inter).
- **IBM Plex Mono**: números, tiempos y acordes (antes JetBrains Mono).

### Logo e íconos

- Arriba de la barra lateral va el **chucao en blanco** (`martin-chucao-oscuro-pequeno.svg`, a una tinta, porque la barra es oscura) en lugar de la "M" cuadrada. En la pantalla Paleta va el **chucao en negro** (`martin-chucao-claro.svg`) sobre el fondo claro. La identidad usa el logo en blanco y negro; las versiones a color quedan solo como respaldo.
- Los íconos que tienen equivalente en la identidad (inicio, reproducir, buscar, ajustes, listo, archivo, escribir) se cambiaron por los de la identidad. Los demás (afinador, cancionero, karaoke, etc.) se mantienen, pero con el mismo trazo de 2 px, puntas redondas y `currentColor`.

### Cambios de color respecto a la primera versión

| Uso | Antes (claro / oscuro) | Ahora (claro / oscuro) | Token de la identidad |
|---|---|---|---|
| Fondo | `#F3EEE2` / `#1D1C16` | `#F2ECE0` / `#181712` | fondo |
| Barra lateral | `#3F4A2D` / `#15150F` | `#37461C` / `#151E05` | musgo-800 / musgo-950 |
| Principal | `#566A36` / `#A3B572` | `#4C5E2B` / `#A3B77B` | primario |
| Acento Música | `#C8901E` / `#E2A83A` | `#B5820A` / `#DAA339` | acento |
| Ciruela (Videojuegos) | `#8C5A86` | `#865988` | morado-600 |
| Grafito (Biblioteca) | `#76716A` | `#89867D` | piedra-500 |
| Rojo telón (Cartelera) | `#B4553F` | `#A74D39` | teja-600 |

Las portadas de ejemplo (los cuadrados con círculos) también usan ahora solo colores de la identidad.

## Cómo abrirlas

- **Ver rápido:** abre cualquier PNG de `musica/capturas/` (en GitHub se ven directamente).
- **En el navegador:** descarga el repo y haz doble clic en un archivo de `musica/html/claro/` o `musica/html/oscuro/`. Necesita internet solo para cargar las fuentes; sin internet se ven con la fuente del sistema.
- **Editarlas en el lienzo de Claude:** el original está en el lienzo de diseño de claude.ai. Los archivos de `musica/fuente/` son una copia; por sí solos no se abren en el navegador porque necesitan el motor del lienzo.

## Cómo reutilizarlas en otro proyecto

1. Copia `musica/paleta.css` y enlázalo en tu HTML. Usa los colores como `var(--acc)`, `var(--bg)`, etc. Para modo oscuro pon `data-modo="oscuro"` en la etiqueta `<html>`.
2. Copia la pantalla que te sirva de `musica/html/` y cambia los textos. Los estilos van escritos dentro de cada elemento (`style="…"`), así que basta con buscar y cambiar.

## Si cambias una maqueta en `fuente/`

El script [`herramientas/exportar_maquetas.py`](../herramientas/exportar_maquetas.py) vuelve a generar `musica/html/`. Rellena los huecos de color (por ejemplo `{{t.acc}}`) con los valores de `temas.json`, cambia los logos subidos al lienzo por los archivos de `musica/logos/` y quita lo que solo usa el lienzo. Desde la raíz del repo:

```
python herramientas/exportar_maquetas.py
```

Las capturas PNG no se regeneran solas: se hacen abriendo el HTML y guardando una captura de pantalla (a doble resolución, 2560 px de ancho).
