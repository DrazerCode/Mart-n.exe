# Normas de las mascotas

Para que una mascota, un baile, una interacción o un accesorio nuevo se sienta de la misma familia.
Martin pidió estas normas el 30-12-2026. Lo marcado con **(M)** lo decidió él; el resto es la forma en que se ha hecho
hasta ahora y se puede cambiar si hay un buen motivo. Cómo está hecho el código: [README.md](README.md), sección «Mascota».

## El hilo conductor

- **Es compañía y también asistencia (M).** Vive en la app, reacciona a lo que pasa y ayuda con datos que la app ya tiene. Sin IA ni conversación.
- **Suma y no castiga (M).** Nada se pierde por descuidarla. La única consecuencia es irse al bosque tras unos 6 meses sin abrir la app, y ni así se pierden el álbum ni los accesorios.
- **Todo se gana con lo que Martin ya hace (M):** escuchar, ensayar, ordenar, descubrir. De a poco y por varios caminos.
- **Tiene que ver con él.** Lo mejor ha salido de sus cosas: sus perras, su ciudad, sus bandas. Antes de inventar algo genérico, pregúntate qué de lo suyo calza ahí.
- **Píxel, al estilo Digimon (M).** El logo del chucao es otra cosa: no se anima, no se colorea ni se deforma.

## Cómo se trabaja

1. **Ideas**: 2 o 3 en palabras, cada una con su detalle propio, y una recomendada. Si es algo real (una banda, un lugar, un animal), pide o busca una referencia antes de dibujar.
2. **Dibujo**: en `maquetas/mascota/`, con los mapas de letras.
3. **Muestra**: siempre animada y en **todas** las mascotas. Primero revísala tú, cuadro por cuadro:
   `python3 muestra.py salida.gif <animación> [accesorio ...]` (deja un GIF y un PNG con los 8 cuadros).
4. **Visto bueno de Martin** sobre el GIF. Sin eso no entra a la app.
5. **App**: hojas nuevas, código, pruebas y novedades. Anota lo decidido aquí o en [hoja-de-ruta.md](hoja-de-ruta.md).

Las fotos y carátulas de referencia **no se suben** al repositorio, que es público. A las personas de una foto no se las dibuja.

## Dibujo

- **Cuadro de 40 × 34 puntos, 8 cuadros por animación.** Mira a la derecha y pisa la fila 33 (`SUELO`). Una fila por animación, la misma en todas las hojas.
- **Colores**: los de `COLOR` en `sprites.py`. Cada mascota tiene además su paleta propia (`PELAJE`). Un color nuevo, solo si ninguno sirve.
- **Volumen con tres tonos**: base, luz arriba y sombra abajo. Sin degradados, transparencias ni bordes suavizados.
- **Sin contorno negro**, salvo que la pieza se pierda contra una mascota: el peluche de Juanito lo lleva porque se confundía con Mamerta (M).
- **Se ve sobre fondo oscuro** (`#151E05`, la barra lateral en los dos modos) y a escala entera (×2, ×3, ×4).
- **Una idea por pieza.** En tan pocos puntos, dos ideas juntas no se leen: al skate de blink-182 hubo que quitarle la carita (M).
- **Se reconoce por la silueta** y uno o dos colores, no por el detalle ni por texto.

## Movimiento

- **Se mueve la misma figura**: agacharse, saltar, ladearse, girar, mover cabeza, cola o ala entre 1 y 3 puntos. No se redibuja el cuerpo en cada cuadro.
- **Con peso**: se agacha antes de saltar y al caer. El último cuadro calza con el primero.
- **El ritmo cuenta la historia**: de 0,7 a 1,3 segundos la vuelta si es enérgico; de 1,5 a 2,5 si es un juego o una tarea; de 3 a 4 si es tranquilo.
- **Efectos cortos** (notas, corazones, chispas, polvo) alrededor de la figura, sin taparle la cara.

## Su forma adulta

- **Es la más suya entre las que le faltan (M, 31-12-2026)**: no se repite ninguna hasta tener las ocho, para que cada vida sume al álbum.
- **Si la baila, cuenta (M, 31-12-2026)**: los accesorios, las formas y los bailes conocidos usan el mismo género que el baile, también en la
  música que no lo trae.

## Un baile nuevo

- Lleva tres cosas: **un paso propio**, **algo que lo vista o acompañe** (gorro, instrumento, objeto) y **un efecto o un fondo**. Si al quitarle el gorro es igual a otro baile, falta el paso.
- **Un baile distinto para cada tipo de música (M).** Los de rock chileno llevan a Concepción: el Campanil, la lluvia y el Biobío (M).
- **Rock argentino y grunge (M, 31-12-2026)**: el argentino es un recital en la cancha (piluso, trapo, papelitos y público); el grunge, Seattle bajo la
  lluvia con la Space Needle. Martin la prefirió a un amplificador detrás.
- Lo que va detrás se pone en `fondo`; lo de adelante, en `fx`.
- Las manos que tocan un instrumento van del color de cada mascota (`MANOS`).
- **Quién lo baila**: el artista gana al género, y el género específico va antes que el general («ska punk» es ska). En uno con varios («Funk/Rock Chileno») manda el primero, y «Rock» a secas cede ante los demás. Un género mal escrito se entiende igual (M, 30-12-2026), y si falta se usa el de su artista. Agrega casos a la prueba de `baileDe`.
- **Las crías tienen cuatro bailes (M, 30-12-2026)**, uno por familia: rock, ritmo, fiesta y calma (`DE_CRIA`). Un baile nuevo de adulta se
  suma a su familia. Se revisan con `python3 muestra.py salida.gif crias <familia>`.
- **La fila va al final de la hoja**, para no correr las de antes. Hay que rehacer todas las hojas y sumarla a `ANIMACIONES`, y a `BAILES` si se muestra en el rincón.

## Un accesorio nuevo

- **Un sitio cada uno**: cabeza, cara, cuello, manos o espalda. Se lleva uno por sitio. Si el baile ya trae algo ahí, el accesorio se esconde.
- **Calza en todas las mascotas y en todas las poses.** Revísalo al menos en `quieto`, `celebra`, `duerme`, `come` y un baile que gire.
- **No tapa la cara.** Lo que se toca con la boca toca apenas el borde del pico o del hocico: la zampoña de Los Jaivas quedó mal cuando el pico se metía encima (M).
- Si va a la altura de la boca o se toma con las manos, necesita **una hoja por mascota** (como la guitarra). La mano que lo sostiene se agrega a `MANO_DE`.
- **Compara los colores con cada mascota**, sobre todo con Mamerta (dorada), Bodoca (blanca) y Juanito (amarillo).
- **Por ganar se ve en color tenue, sobre la mascota en gris, y al conseguirlo pasa a todo color (M, 31-12-2026).**
- **Se gana como un logro (M)**, con el aviso de «Logro obtenido». La meta se dice en pocas palabras y se cuenta con datos que ya existen; lo escuchado antes también vale.
- **Los logros con niveles (M, 30-12-2026)** son otra cosa: se ganan por ordenar, escuchar y tocar; los dos primeros niveles dan comida (3 y 6
  raciones) y el último, una medalla dorada que se ve en su rincón. Se agregan en `LOGROS` (`catalogo.js`).
- **Daft Punk (M, 30-12-2026)**: los dos cascos, el dorado a las 30 canciones y el plateado a las 60. Tapan los ojos, como los lentes, pero no el pico.
- **Bersuit y The Smashing Pumpkins (M, 31-12-2026)**: pijama a rayas y calabaza rota. Descartada la polera con estrella, porque Martin quería algo más
  grunge. La calabaza va sobre la melena del baile grunge (`tapado`, en `sprites.py`); los demás accesorios se esconden si el baile trae algo ahí.
- **De animes (M, 30-12-2026)**: una canción es de un anime si su **disco** lleva el nombre del anime, sea opening, ending, banda sonora o
  música incidental. El artista es quien la canta de verdad. Van en `ANIMES` (`animes.js`), a las 20 canciones, y son para los animes con más de 3 canciones en la Colección.
- **Por género (M)**: a las 50 canciones. Los que van en la cabeza se esconden en los bailes que ya traen algo ahí.
- **Se filtran (M, 31-12-2026)** por estado (ganados, por ganar) y por tema (bandas, géneros, animes, tu uso): cada accesorio nuevo lleva un tema.
- **De bandas**: sirve algo propio de la banda o de su estilo (un instrumento, una prenda, su mascota), no el logo copiado. Las que Martin escucha mucho merecen uno hecho a mano (M). Se ganan escuchándola: la referencia son unas 30 canciones (M).

## Un adorno del rincón nuevo

- **Se canjea por comida y queda para siempre (M, 31-12-2026)**, aunque cambie la mascota. El precio va por sitio: 20 colgado, 30 suelo, 40 ambiente, 80 fondo.
- **Un sitio cada uno**: suelo (caben dos, uno por lado), fondo, colgado o ambiente. Se dibuja a 4 píxeles por punto, como el bosque, en un rincón de 93 × 78.
- **La mascota tapa el centro**: lo importante de un fondo va a un costado o arriba. A los lados quedan unos 24 puntos de ancho.
- **Que sea suyo (M)**: su música, sus juegos, Concepción y Chiloé. Un lugar se dibuja como es, no uno genérico.
- Si se mueve, son 8 cuadros y el último calza con el primero. Revísalo con `python3 adornos.py muestra <carpeta> <mascota> <adorno>…`

## Una mascota nueva

- **Tiene una razón para estar**: Maqui es el chucao del logo; Mamerta y Bodoca, sus perras; Juanito, la mascota de una de sus bandas.
- **La cabeza queda en el mismo lugar** que la de Maqui. Así le calzan los accesorios y sirven las mismas animaciones: se escribe una función con los mismos parámetros que `adulto`.
- **Una silueta que no se confunda** con las otras, y un rasgo fijo: Mamerta va de verde, Bodoca de rojo, Juanito con gorro verde y jardinera roja.
- **Tres edades que se distingan**: la cría es pura cabeza; la joven es más chica y cabezona, con un detalle propio; la adulta, completa. La joven no es una adulta encogida: la primera de Juanito no convenció (M).
- **Trae todo**: las mismas filas, las formas adultas, su nombre y cómo se consigue.
- **Cómo llega**: las de siempre salen al azar del huevo, sin repetir la última (M). Una secreta se desbloquea con algo difícil y suyo: Juanito, con 300 canciones de Chancho en Piedra (M).
- Agrégala a `mascotas()` en `muestra.py`, a `MASCOTAS`, `NOMBRES` y `TEXTOS` en `catalogo.js` (y a `SECRETAS` si hay que ganársela), y a las pruebas.
- Si lleva siempre algo en la cabeza, va en una capa aparte, como el gorro de Juanito: así se lo saca al ponerse un accesorio ahí.

## Una interacción o un aviso nuevo

- **Responde siempre a algo real**: un toque, una canción, una tarea, un logro. Se ve al instante, con un gesto corto. Un gesto manda sobre la música, y la música sobre el sueño.
- **Según dónde esté Martin (M)**: al tocarla ofrece tres opciones, distintas en un disco, en Ensayo o en el resto. Debajo va siempre su
  libreta (M, 01-01-2027).
- **Habla poco**: un aviso cada media hora como mucho, y cada tipo descansa sus días. Si se ignora, descansa más (M). Todo aviso dice algo útil y trae un botón que lo resuelve.
- **No molesta**: callada en Karaoke y en el modo escenario (M), con una ventana abierta o silenciada. No tapa lo que se está usando.
- **Sus palabras** son cortas, cercanas y en español. Nunca reta ni culpa por no haber entrado.
- **La comida predilecta llena el doble (M, 30-12-2026)**: Maqui el maqui, Mamerta el hueso, Bodoca la croqueta y Juanito la sandía.
- **Los cuidados suman (M)**: si dan comida o ánimo sin esfuerzo, llevan un tope por día. Todos los números van en `REGLAS`.
- **Gasta lo mínimo**: un solo reloj, detenido con la ventana minimizada, y quieta si Windows pide menos movimiento.
- Valen también las [normas de la app](normas.md): se cierra al hacer clic fuera, se maneja con teclado y no lleva textos de ayuda.

## Antes de darlo por listo

- [ ] Martin vio el GIF y le gustó.
- [ ] Se ve bien en todas las mascotas, girada y saltando, a tamaño ×2.
- [ ] No se confunde con ningún baile, accesorio o mascota que ya exista.
- [ ] Las hojas se rehicieron todas y se copiaron a `frontend/img/mascota/`.
- [ ] Pasan las pruebas (`cd frontend/js && node --test`).
- [ ] Están las novedades de la versión, y anotado lo que Martin decidió.
