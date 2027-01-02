# Hoja de ruta

Dónde va Martín.exe y qué sigue. El detalle técnico de lo ya hecho está en [README.md](README.md).
Se actualiza al cerrar cada etapa. Última revisión: 31-12-2026, versión 0.11.20.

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
| v0.10 | Cancionero | Cerrada |
| v0.11 | Tablaturas | Cerrada |
| **v1.0** | **Música completa** | **Sigue** |

Orden de prioridad de instrumentos: guitarra, ukelele, bajo.

### v0.10 Cancionero

Cerrada el 22-12-2026.

1. **Arreglo previo** (0.9.1, hecho): cerrar bien los FLAC y correr las pruebas también en Windows.
2. **Canción con acordes** (0.9.2, hecho): ver y editar acordes sobre la letra, canciones propias sin archivo, transponer,
   cejilla y diagramas con el diccionario de la v0.9.
3. **Buscador y cancioneros** (0.9.3, hecho): filtros por artista, género, tono y acordes; cancioneros propios (por ejemplo, «Música chilena»).
4. **Detección de acordes desde el audio** (0.9.4, hecho), en segundo plano y mostrados al reproducir. Parte con mayores y menores.
5. **Modo escenario** (0.9.5, hecho): pantalla completa, sin barra lateral, letra grande y avance automático.
6. **Cierre** (0.10.0, hecho).

Decisiones:

- Los acordes se guardan en la base de datos, en formato ChordPro (`[Am]texto`); no se escriben en los archivos de música.
- La detección usa un modelo de IA que va dentro de la app (0.10.2, 25-12-2026). Reemplazó al cálculo propio, que fallaba mucho y no reconocía acordes complejos.
- Lo detectado es un borrador: nunca pisa lo que Martin editó.
- Pantalla (22-12-2026): lista a la izquierda que se puede ocultar, y la canción a la derecha. Si la canción no cabe, se desliza sola, con velocidad regulable.
- Exportar a PDF (estaba en la maqueta) queda fuera de esta versión.

### v0.11 Tablaturas

Editor de tablaturas del estilo de Guitar Pro. Cerrada el 28-12-2026.

Decisiones de Martin (26-12-2026):

- Para guitarra, ukelele y bajo, en ese orden.
- Se escribe con el teclado: números para los trastes, flechas para moverse, y duraciones, silencios y técnicas (ligados, slides, bends, palm mute).
- Se escucha con cursor, se cambia la velocidad y se repite un tramo.
- Reutiliza las afinaciones, el sonido de cuerda, el metrónomo y el diccionario de acordes.
- Una tablatura se enlaza con una canción del Cancionero y se ve a la par de su letra (28-12-2026; antes iba a ser con la Colección). Ahí se practica igual que en el editor, y suena con la cejilla de la canción.
- Las técnicas son lo que más le interesa de lo que falta (28-12-2026).
- Se puede pegar una tablatura escrita con números, como las de internet (28-12-2026).
- El editor se hace propio, y alphaTab se usa solo para abrir archivos de Guitar Pro: alphaTab muestra y toca, pero no trae editor.
- Pantalla: la lista a la izquierda, que se puede ocultar, y la hoja a la derecha, como el Cancionero.

Etapas:

1. **Escribir y escuchar** (0.10.9, hecho): crear y guardar tablaturas, notas, duraciones, silencios, compases, deshacer, reproducción con cursor y tiempo de ensayo.
2. **Practicar** (0.10.10, hecho): velocidad, repetir un tramo, metrónomo y cuenta de entrada.
3. **Pegar y enlazar** (0.10.14, hecho): pegar una tablatura escrita como texto, y verla al lado de la letra en el Cancionero.
4. **Ligados y slides** (0.10.14, hecho): hammer-on, pull-off y slides.
5. **Bends y vibrato** (0.10.14, hecho): bend de ½, 1 y 1½ tonos, con vuelta, y vibrato.
6. **Mano derecha** (0.10.15, hecho): palm mute, apagadas (x), dejar sonar y notas ligadas de un compás a otro.
7. **Estructura** (0.10.18, hecho): repeticiones, partes (Intro, Coro) y cambios de compás y tempo a mitad de la canción.
8. **Acordes** (0.10.19, hecho): insertarlos desde el diccionario, con su nombre arriba y rasgueo.
9. **Abrir Guitar Pro** (0.10.20, hecho): `.gp3` a `.gp5`, `.gpx` y `.gp`, eligiendo la pista.
10. **Cierre** (0.11.0, hecho): recorrido completo en la app y arreglos.

Orden aprobado por Martin (28-12-2026). Cada técnica se escribe, se dibuja, suena y se lee al pegar; hasta que exista, al
pegar se salta. Guitar Pro va al final porque esos archivos traen técnicas, repeticiones y cambios de compás.

Sin etapa: la tablatura en el modo escenario, y pegar pedazos de 1 a 3 cuerdas.

### v1.0 Música completa

Plan aprobado por Martin (28-12-2026): es un cierre, no más funciones.

1. **Uso**: Martin usa la app unos días y anota lo que le moleste. De Tablaturas falta oírla por sus parlantes y el HomePod, y
   probar las tablaturas que él pega.
2. **Pendientes de Martin**, sobre todo de Metadatos (v0.6).
3. **Revisión general** (0.11.2, hecho; qué se encontró, en el README): recorrer toda la sección Música en la app de verdad, con datos y música de prueba, y arreglar lo que
   aparezca. Cómo manejarla desde un script está en el README, «v0.11 cerrada».
4. **Decidir lo postergado**: Whisper, la tablatura en el modo escenario, y pegar pedazos de 1 a 3 cuerdas.
5. **Cierre** (1.0.0).

Se parte por la revisión general, mientras Martin usa la app.

Pedidos de Martin durante la revisión (29-12-2026), hechos en la 0.11.2: MusicBrainz solo sugiere en Metadatos, botones de
reproducción en la barra de tareas, y artista desde el nombre del archivo.

### Pedidos de uso (30-12-2026)

Lo que Martin anotó al usar la app. Orden: arreglos, logros, bailes y lo más escuchado.

1. **Arreglos** (0.11.6, hecho): géneros parecidos, comida predilecta, flecha de volver, carátula que lleva a la canción y buscar en Google.
2. **Bailes de las crías** (0.11.6, hecho): uno por familia de música, para que no solo salten.
3. **Logros** (0.11.7, hecho): por ordenar, escuchar y tocar, con aviso, premio y pestaña propia. Con Daft Punk se ganan sus dos cascos.
   También accesorios por género y por anime (Digimon, One Piece, Naruto y Bleach).
   **Un desbloqueable por anime** (pendiente): Martin está juntando los openings y endings de cada anime en un disco con su nombre, con el
   artista real en cada canción. Cuando termine, cada anime con más de 3 canciones debe tener el suyo.
4. **Bailes** (0.11.11, hecho): rock argentino y grunge.
5. **Artistas favoritos** (0.11.12, hecho): Bersuit Vergarabat y The Smashing Pumpkins, cada uno con su accesorio.
6. **Lo más escuchado** en el Inicio (0.11.14, hecho): canciones, artistas y discos lado a lado, por mes, semestre y año de calendario (Martin eligió
   verlos los tres a la vez, 31-12-2026).
   **La presentación** del semestre y del año (0.11.25, hecho): se abre desde ese bloque. Martin eligió el recital de su mascota y cerrar con un
   afiche que se guarda, se comparte o se copia (02-01-2027); no se sube a ninguna parte. La mascota la ofrece una vez, en enero y en julio.

### Mejoras de las mascotas (31-12-2026)

De la revisión de mascotas y logros; a Martin le parecieron bien las observaciones y pidió partir. En este orden:

1. **Reglas** (0.11.15, hecho): la música sin género cuenta como la baila, y la forma adulta es la más suya entre las que faltan.
2. **Accesorios por ganar que se distingan** (0.11.16, hecho): la mascota en gris y el accesorio en color tenue.
3. **Gastar la comida que sobra** en adornos para el rincón (0.11.17, hecho): 30, con seis de Chiloé que pidió Martin (Castro y Ancud). Tres le
   parecieron pocos. Sobraban unas 190 raciones por vida, y todos juntos cuestan 1.290, cerca de siete vidas.
4. **Videojuegos**: una forma propia y su menú en esa área. Los logros van en la Vitrina (ver «Videojuegos», más abajo).
5. **La joven usa accesorios**, al menos los de cabeza.
6. **Premios dobles**: 1.000 canciones y 10 horas de ensayo dan accesorio y logro a la vez.

### Pedidos nuevos (31-12-2026)

Lo que Martin pidió al ordenar ideas. Falta definir cómo se ve cada uno y en qué orden van.

- **Lomos llamativos en Físicos** (0.11.24, hecho): sus juegos propios se deben ver y guardar con lomos vistosos, ojalá parecidos a los originales.
  Eligió dos ideas (01-01-2027): la franja y el color típicos de cada consola, automáticos para todos, y la imagen real del lomo, opcional por juego.
  De tres estilos eligió «como la caja», y lo quiere lo más idéntico posible al lomo real (01-01-2027).
  Falta: que lleguen solos desde internet (ver «Los lomos» en `docs/README.md`).
- **Libreta** (0.11.22, hecha): la custodia la mascota, con notas libres y sin atarlas a un disco o juego. Es sobre todo para ir anotando cosas de la app (01-01-2027).
  Martin la eligió en una hoja al costado, y no en el globo ni como pestaña de su rincón (01-01-2027).
- **Una vitrina a la vez** (0.11.23, hecha): Nintendo de sobremesa, Nintendo portátil, PlayStation, y Retro y Modernos. Se pasan fácilmente, y así se ven
  más grandes y ordenadas (01-01-2027).
- **Reproducir siempre suena** (0.11.23, hecho): con el reproductor vacío, por ejemplo al partir en Videojuegos, el botón igual pone música (01-01-2027).

### Pedidos de la libreta (02-01-2027)

Lo que Martin anotó en la libreta de la mascota, agrupado. Falta definir el orden y cómo se ve cada uno.

**Por corregir**
- El aleatorio repite siempre al mismo artista.
- Con la libreta abierta se montan los botones de volumen y de repetir.

**Colección de videojuegos**
- Físicos y Vitrina podrían ir dentro del Catálogo.
- Anotar también las consolas que tiene, con sus accesorios y lo que les falta, a la vista para no olvidarlo; y los juegos digitales.
- Marcas para un juego o una consola: «de viaje» (no está en casa) y «solo el cartucho».
- Tomar los lomos y reacomodarlos; ordenarlos solos por nombre, género o tiempo jugado.
- Rediseñar los filtros de Físicos y ver fácil cuántos juegos hay. Lo segundo está hecho (0.11.24), igual que cambiar el nombre de un juego.
- Los adornos de Retro y Modernos no ameritan una vitrina propia: mejor que sirvan para decorar las otras.
- Puntuar juegos, y sumar capturas a la bitácora.

**Inicio de Videojuegos**
- Juegos recomendados según los géneros que juega, o un descubridor como el de Música.
- Lista de deseos, con aviso de ofertas de Nintendo eShop y PlayStation si se puede.

**RetroArch**
- Una sola carpeta de juegos, y probar al menos uno por consola.
- Revisar que los núcleos queden en sus mejores opciones.
- Conectar el control fácil y llegar a configurar todo desde la app.

**Ensayo**
- Puntuar los acordes generados, dejar algunos por revisar y marcar favoritos.
- Que los acordes se desplacen de forma continua con la canción.

**Música**
- Listas de canciones por revisar, por ejemplo una que llegó censurada.
- Revisar los discos.

**Libreta**
- Negrita, cursiva, subrayado y quizás un título por nota.

**Mascota**
- Ver qué bailes faltan, y si lo nuevo de la app merece algún logro, accesorio, adorno o baile.
- Sus bandas favoritas para accesorios, logros y bailes: Red Hot Chili Peppers, Pink Floyd y Angels & Airwaves.

**General**
- Revisar `main`: corroborar el código y ver lo pendiente.

### Marcas y listas de YouTube

Decisiones de Martin (28-12-2026):

1. **Marcas** (0.10.16, hecho): palabras propias para agrupar canciones («Anime», «En vivo»). Una canción puede tener
   varias, cada marca aparece sola como lista, y sirve de regla en las listas inteligentes y de filtro en la Colección.
   Van en la base de datos, no en los archivos de música.
2. **Listas de YouTube en Agregar** (0.11.1, hecho): al pegar una lista se eligen los videos en una ventana con casillas, con
   los repetidos desmarcados, y entran a la cola. Se les puede poner una marca a todos.

### Tiempo de ensayo en el inicio de Música (0.10.1, hecho)

Tiempo de la semana, racha y «Las más ensayadas». Decisiones de Martin (22-12-2026):

- Cuentan Metrónomo, Acordes, Cancionero (con el modo escenario) y, desde la 0.10.9, Tablaturas. El Afinador no.
- Pausa tras 10 minutos sin mouse ni teclado, y esos 10 minutos se descuentan. No se pausa si suena el metrónomo, avanza la letra o suena la canción abierta en el Cancionero; otra música no cuenta, para no inflar el tiempo.
- «Esta semana» son hoy y los 6 días anteriores, completos, tanto para el ensayo como para la escucha.
- Racha: días seguidos con 10 minutos o más. Si hoy falta, se muestra hasta ayer.
- «Las más ensayadas»: 5 canciones de los últimos 30 días, con 5 minutos o más. Las propias también entran, y se les puede cargar una imagen de portada. El recuadro va debajo de «Lo más escuchado».

### Buscar acordes en internet (0.10.4, hecho)

La app abre el navegador, Martin copia y pega, y la app ajusta el tono y ubica cada acorde en el tiempo. No los baja sola: los sitios lo prohíben (25-12-2026).

### Letra y acordes (0.10.5, hecho)

Decisiones de Martin (25-12-2026):

- La letra y los acordes se editan en el mismo lugar: clic en la letra para escribir, clic arriba para un acorde.
- En la barra, los acordes se abren con un ícono fijo (una púa con nota), no con el acorde que va cambiando.
- La letra se puede ver traducida entre paréntesis, con DeepL y su clave gratuita.

### Metadatos por canción (hecho)

Decisión de Martin (26-12-2026): los datos del disco se pueden cambiar en una sola canción («Editar solo esta canción») o en varias («Solo las elegidas»), porque a veces dos canciones quedan por error en el mismo disco.

### Eliminar canciones, novedades y registro de cambios (0.10.12, hecho)

Decisiones de Martin (28-12-2026):

- Las canciones se eliminan con un basurero en la fila, que se pone rojo al pasar por encima, y pregunta antes. El archivo va a la Papelera de reciclaje.
- Al abrir una versión nueva, una ventana con el estilo de la app cuenta las novedades.
- Ajustes guarda el registro de cambios desde la primera versión; se despliega por etapas.
- No se lleva un registro de cada cambio de canción: le pareció en su mayoría innecesario. Solo se anota la que se salta por no poder leerse.

### Postergado

- **Whisper** (sincronizar letras con IA cuando LRCLIB no las tiene): revisar cerca de cerrar la v1.0, solo si hace falta.
- **YouTube Data API** para el Descubridor: solo si las muestras de Apple no bastan.

### Agregar audio (0.10.6 a 0.10.8, hecho)

Decisiones de Martin (26-12-2026):

- Se integra su extractor de audio de YouTube como módulo opcional: las herramientas se bajan al usarlo por primera vez y se actualizan solas.
- Va en su propia sección de Música, con cola e historial, y no como botón en la Colección: la probó como botón y prefirió separarla.
- La cola sigue corriendo al cambiar de sección.
- Avisa cuando el nombre de una canción coincide con una que ya está en la Colección.
- Las recomendaciones del Descubridor tienen «Conseguir»: descarga gratis del artista, dónde comprarla o «Ya la tengo», que lleva sus datos a Agregar. La app no las busca ni las baja sola.
- Al llegar a Agregar con «Ya la tengo», pulsar el nombre abre su búsqueda en YouTube, no en YouTube Music (27-12-2026).
- Desde el historial se editan los metadatos de la canción agregada, y se ve cuánto dura y cuánto pesa.
- Al escribir el nombre de un disco se despliegan los de la Colección; elegir uno rellena los datos del disco, no los de la canción.

## Después de Música

- **App propia para iPhone**: Martin la quiere tras cerrar la v0.9, instalada con BloomBox (lo está probando). Sobre el Remoto suma micrófono directo y música guardada en el teléfono, sin PC.
  Al principio no lleva Tablaturas, y abre en el Inicio de Música (banner, últimos discos y accesos a Ensayo), como el escritorio (26-12-2026). La app mínima funcionó en su iPhone y su iPad (26-12-2026). Sigue la 0.1.x con las pantallas del diseño, música guardada y la que Martin ya pasó al iPad con iTunes, para escucharla sin PC (28-12-2026) ([iphone/](../iphone/README.md)); después, Acordes y Cancionero. Actualizador dentro de la app: postergado (Martin, 28-12-2026). Descubridor sin depender siempre del PC (Martin, 28-12-2026), una vez que él confirme la 0.1.3: primero lo que ya tiene (redescubre, para arriesgarse y favoritas olvidadas), calculado en el aparato sin internet; después, música nueva, con internet.
- **Inicio general** de todas las áreas, cuando haya al menos dos hechas: se abre al iniciar la app y con clic en el chucao de la barra lateral. Se diseña en conjunto con Martin.
- **Mascota**: Maqui, un chucao animado que vive en la app, como compañía (reacciona a la música y a lo que pasa) y como asistencia (avisos con reglas y datos que la app ya tiene, sin IA). Conversar con él, por ahora no. En píxel, porque le recuerda a los Digimon (Martin, 30-12-2026). Dibujo y animaciones en [maquetas/mascota](../maquetas/mascota/chucao.html). Le gustan los ocho avisos de la maqueta y quiere que la asistencia sea responsiva (Martin, 30-12-2026). Un baile distinto para cada tipo de música, con rap, urbano, funk y disco incluidos. La evolución cambia según lo que Martin hace en la app, no solo con el tiempo. Vive 21 días en que se abre la app, y el huevo no cuenta: eclosiona con canciones escuchadas, porque un día entero era mucho (Martin, 30-12-2026). Al terminar vuela al bosque y deja un huevo, para poder conseguir todas las formas, que se juntan en un álbum tipo pokédex con su descripción y lo obtenido (Martin, 30-12-2026). Los accesorios se desbloquean como logros, y le gustaría una página propia para gestionar todo lo suyo (Martin, 30-12-2026). Se llama Maqui, como el fruto del bosque del sur (Martin, 30-12-2026). Son tres mascotas: Maqui y dos perras, Mamerta y Bodoca; cuál nace de cada huevo sale al azar, sin repetir la última y con más opciones para la que lleva más tiempo sin salir (Martin, 30-12-2026). Se la puede alimentar y cuidar: el cuidado suma y no castiga, salvo tras una ausencia muy larga, de unos 6 meses: ahí se fue al bosque y dejó una nota y un huevo, sin perder el álbum ni los accesorios. Cuidarla bien da una estrella en el álbum y un baile propio. La comida se gana de a poco y con varias acciones, no con un disco entero (Martin, 30-12-2026). Reglas de partida: el huevo eclosiona con 5 canciones (10 minutos de ensayo valen una); un día cuenta como bien cuidado si barriga, ánimo y limpieza llegan a 3 de 5; 7 días dan el baile y 14 la estrella, sin que sean seguidos; una ración sale de 3 canciones, 10 minutos de ensayo, abrir la app, buscar en los arbustos (3 al día), una favorita o nota, el Descubridor, una tarea terminada o hacerle caso a un aviso. Se repasa cada cierto tiempo para irla mejorando (Martin, 30-12-2026). Al desbloquear un accesorio aparece un aviso de «logro obtenido», y las tareas en segundo plano tienen cada una su animación, porque se veían vacías (Martin, 30-12-2026). Entra ahora, en las 0.11.x y antes de la v1.0, porque Música está prácticamente lista, y a la par parte Videojuegos (Martin, 30-12-2026). Etapas: **0.11.3** (hecha) Maqui en la barra lateral, con bailes, avisos y menú; **0.11.4** (hecha) su rincón con vidas, huevo, cuidados, Mamerta y Bodoca; **0.11.5** (hecha) formas, álbum, accesorios como logros, los de sus bandas, Juanito, los bailes de Concepción y las tareas acompañadas. Cinco accesorios más, elegidos mirando su colección (Martin aceptó las cinco ideas, 30-12-2026): candelabro (Candelabro), antiparras (Digimon), violín (Mägo de Oz), corona de espinas (Kendrick Lamar) y chaqueta de Sgt. Pepper (The Beatles). Hechos en la 0.11.6; el violín queda de madera rojiza, porque lo prefirió a uno claro, uno negro y un sombrero de mago.
  También le gustaron estas siete ideas (Martin, 30-12-2026), y pidió pulir bien la 3, 5, 6 y 7 para que sean atractivas: (1) da menos los avisos que ignoras; (2) al tocarlo, tres opciones según dónde estés; (3) acompaña las tareas: busca, celebra y duda; (4) en Karaoke y Modo escenario no habla, solo baila; (5) evoluciona, sin castigar por no entrar; (6) humor según la música; (7) accesorios por logros.
- **Videojuegos**: catálogo que lee las carpetas y lanza los juegos en un emulador externo, RetroArch. El emulador web queda para después (Martin, 30-12-2026). Parte por Super Nintendo, y el Catálogo es un estante de cajas con la ficha del juego al lado, elegido entre tres diseños (Martin, 30-12-2026). Etapas:
  1. **0.11.10** (hecha): Super Nintendo de punta a punta: leer la carpeta, estante con ficha, jugar y tiempo jugado.
  2. **0.11.13** (hecha): portadas, año, género, estudio y jugadores; filtros que se combinan; trece consolas.
  3. **0.11.19** (hecha): **Vitrina** y **Físicos**, decididos por Martin (31-12-2026):
     - Una consola en píxel se gana al terminar tres juegos suyos, y al apretarla se agranda y muestra lo hecho en ella.
     - En la Vitrina va todo lo de Nintendo y PlayStation. Mega Drive no, pero el Catálogo la sigue reconociendo por si juega algo.
     - Sus juegos físicos quedan como constancia, con su avance. Eligió verlos de lomo en un mueble, y no como cajas.
  4. **Decoraciones para la Vitrina** (0.11.19, hecha): Martin pidió que con más juegos terminados se desbloqueen accesorios y adornos, y le gustó
     en su mayoría como quedó, aunque lo ve perfectible (31-12-2026). Con 5, el accesorio de la consola; con 10, una edición especial; y seis adornos sumando todas.
  5. **RetroAchievements** (0.11.20, hecha; falta que Martin la pruebe con su cuenta): los logros de RetroArch en la ficha de cada juego, y que un juego terminado ahí cuente solo. Lo pidió Martin (31-12-2026). No sirve para 3DS, y para GameCube y Wii el núcleo Dolphin de RetroArch no figura como compatible.
     - Las descripciones se traducen con DeepL solo al pulsar «Traducir», para cuidar los caracteres del mes. La mascota avisa cuando se renuevan, y traducir da un logro (Martin, 31-12-2026).
  6. **Retro y Modernos** (0.11.21, hecha): una distinción para los desbloqueables y los logros, que pidió Martin (31-12-2026). Aprobó:
     - Manda la consola y no el año del juego: es retro si salió hasta 2005. Partió en 2010, pero prefirió Wii y PS3 (2006) en Modernos. Quedan 11 retro y 9 modernas.
     - Tres adornos por época, según sus juegos terminados. Retro: tele de tubo (10), máquina arcade (25) y estante de cartuchos (50). Modernos: audífonos con luces (5), tele plana (12) y silla gamer (25). Los de antes siguen contando el total.
     - Tres medallas de tres niveles: «Vieja escuela» (5, 20 y 50 retro terminados), «Nueva generación» (3, 10 y 25 modernos) y «Dos épocas» (1, 3 y 5 consolas ganadas de cada una).
     - Un filtro Retro / Modernos en Catálogo y Físicos. La Vitrina sigue ordenada por marca.
  7. Inicio del área, con «seguir jugando» y lo más jugado.
  - Más adelante, propuesta para jugar en TV, celular o iPad: lo retro con un emulador web; lo pesado, emulado en el PC y transmitido (Sunshine + Moonlight).
- **Biblioteca**: libros, cómics, manga y documentos. Integrará la app de traducción de EPUB que Martin ya tiene.
- **Cartelera**: series y películas.
- **Servidor propio** de bajo consumo, después de la v1.0, para no depender de que el PC esté encendido. La IA pesada seguiría en el PC.
- **Linux**: la app ya compila; falta publicar una versión.
