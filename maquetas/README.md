# Maquetas de Martín.exe

Aquí se guardan las **maquetas visuales** (diseños de pantalla) de la app. No son la app: son dibujos en HTML que muestran cómo se verá cada pantalla, para decidir colores, distribución y textos antes de programar.

Por ahora solo está el área **Música**, con la **paleta A · Musgo y mostaza** (elegida el 10-12-2026), en modo claro y oscuro.

## Qué hay en cada carpeta

```
maquetas/musica/
├── capturas/   Imágenes PNG de cada pantalla (claro y oscuro). Lo más rápido para mirar.
├── html/       Las pantallas como páginas web normales: doble clic y se abren en el navegador.
│   ├── claro/
│   └── oscuro/
├── fuente/     Los archivos originales del lienzo de diseño de Claude (.dc.html + canvas.json).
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
| Fondo | `#F3EEE2` | `#1D1C16` |
| Paneles | `#FBF8F0` | `#27261E` |
| Fondo suave (chips, filas) | `#EAE3D2` | `#302E25` |
| Barra lateral | `#3F4A2D` | `#15150F` |
| Texto | `#27251C` | `#EEE8D6` |
| Texto secundario | `#5F5A4A` | `#ABA48D` |
| Bordes y líneas | `#DDD4C0` | `#3A382D` |
| Principal (botones verdes) | `#566A36` | `#A3B572` |
| Acento de Música | `#C8901E` | `#E2A83A` |
| Acento suave | `#F1E2BE` | `#3A3120` |

La lista completa (16 colores por modo) está en [`musica/paleta.css`](musica/paleta.css).

### Acento de cada área

Cada área usa la misma base y cambia solo su color de acento (el punto de la barra lateral y el banner de su Inicio):

| Área | Contenido | Acento |
|---|---|---|
| **Música** | Colección, reproductor, afinador… | Mostaza `#D19A2A` |
| **Videojuegos** | Juegos, partidas, logros | Ciruela `#8C5A86` |
| **Biblioteca** | Libros, cómics, mangas, documentos | Grafito `#76716A` |
| **Cartelera** | Series, películas, documentales | Rojo telón `#B4553F` |

### Tipografías (Google Fonts, gratuitas)

- **Bricolage Grotesque**: títulos.
- **Inter**: texto general.
- **JetBrains Mono**: números, tiempos y acordes.

## Cómo abrirlas

- **Ver rápido:** abre cualquier PNG de `musica/capturas/` (en GitHub se ven directamente).
- **En el navegador:** descarga el repo y haz doble clic en un archivo de `musica/html/claro/` o `musica/html/oscuro/`. Necesita internet solo para cargar las fuentes; sin internet se ven con la fuente del sistema.
- **Editarlas en el lienzo de Claude:** el original está en el lienzo de diseño de claude.ai. Los archivos de `musica/fuente/` son una copia; por sí solos no se abren en el navegador porque necesitan el motor del lienzo.

## Cómo reutilizarlas en otro proyecto

1. Copia `musica/paleta.css` y enlázalo en tu HTML. Usa los colores como `var(--acc)`, `var(--bg)`, etc. Para modo oscuro pon `data-modo="oscuro"` en la etiqueta `<html>`.
2. Copia la pantalla que te sirva de `musica/html/` y cambia los textos. Los estilos van escritos dentro de cada elemento (`style="…"`), así que basta con buscar y cambiar.

## Si cambias una maqueta en `fuente/`

El script [`herramientas/exportar_maquetas.py`](../herramientas/exportar_maquetas.py) vuelve a generar `musica/html/`. Rellena los huecos de color (por ejemplo `{{t.acc}}`) con los valores de `temas.json` y quita lo que solo usa el lienzo. Desde la raíz del repo:

```
python herramientas/exportar_maquetas.py
```

Las capturas PNG no se regeneran solas: se hacen abriendo el HTML y guardando una captura de pantalla.
