// versiones.js: qué cambió en cada versión de Martín.exe, de la más nueva a la más antigua.
//
// Es la única fuente: de aquí salen la ventana que aparece al actualizar (ventana.js) y el
// registro de Ajustes (registro.js). CADA VERSIÓN NUEVA SE AGREGA ARRIBA: si la de
// internal/app/version.go no está aquí, falla novedades.test.js y no se puede publicar.
//
// Un cambio es { icono, titulo, texto }, con un ícono de iconos.js. Los de antes de la 0.10.12
// son frases sueltas, porque solo se ven en el registro.
// Solo están las versiones publicadas; lo de una que no salió va en la siguiente que sí.

// Etapas del registro: cada una parte en la versión que dice.
export const ETAPAS = [
  { desde: "0.11.10", nombre: "Videojuegos" },
  { desde: "0.11.3", nombre: "Mascota" },
  { desde: "0.10.10", nombre: "Tablaturas" },
  { desde: "0.9.1", nombre: "Cancionero" },
  { desde: "0.8.1", nombre: "Ensayo" },
  { desde: "0.7.2", nombre: "Descubridor" },
  { desde: "0.6.2", nombre: "Letras y karaoke" },
  { desde: "0.5.1", nombre: "Metadatos" },
  { desde: "0.4.1", nombre: "Control desde el teléfono" },
  { desde: "0.3.2", nombre: "Parlantes de la red" },
  { desde: "0.2.1", nombre: "Sonido" },
  { desde: "0.1.1", nombre: "Listas" },
  { desde: "0.0.5", nombre: "Primeros pasos" },
];

export const VERSIONES = [
  { version: "0.11.25", nombre: "El recital", fecha: "2027-01-02", cambios: [
    { icono: "reproducir", titulo: "Tu año y tu semestre, en vivo", texto: "Tu mascota sube al escenario y cuenta tus horas de música, tu artista, tu disco, tu género y tu canción número uno, cada uno con su baile. Está en «Lo más escuchado», en Semestre y Año." },
    { icono: "descargar", titulo: "Un afiche de recuerdo", texto: "Al final, para guardarlo como imagen, compartirlo desde el panel de Windows o copiarlo y pegarlo en un chat." },
  ] },
  { version: "0.11.24", nombre: "De lomo", fecha: "2027-01-02", cambios: [
    { icono: "cartucho", titulo: "Lomos como los de verdad", texto: "Tus juegos físicos tienen el alto y el grosor de su caja, la franja de su consola arriba y los colores de su saga. Todos están a la misma escala." },
    { icono: "nuevo", titulo: "Pon el lomo real", texto: "En la ficha, el botón del cartucho recibe una imagen pegada con Ctrl + V, arrastrada o elegida. Si es la carátula completa, saca la franja del lomo sola." },
    { icono: "vitrina", titulo: "Un mueble a la vez", texto: "Nintendo de sobremesa, Nintendo portátil y PlayStation, con cuántos juegos hay en cada uno. Cada consola tiene su repisa, y el buscador mira en todos." },
    { icono: "editar", titulo: "Cambiar el nombre", texto: "Con clic derecho sobre un lomo, sin tener que decir de nuevo qué juego es." },
  ] },
  { version: "0.11.23", nombre: "De a una", fecha: "2027-01-01", cambios: [
    { icono: "vitrina", titulo: "Una vitrina a la vez", texto: "Nintendo de sobremesa, Nintendo portátil, PlayStation, y Retro y Modernos. Se pasan con las flechas o por su nombre, y todo se ve más grande. Al volver, sigue la última que miraste." },
    { icono: "reproducir", titulo: "Reproducir siempre suena", texto: "Aunque no haya nada puesto y estés en otra área, el botón retoma el último disco que escuchaste, desde la canción que venía. También con Espacio y desde la barra de tareas." },
  ] },
  { version: "0.11.22", nombre: "La libreta", fecha: "2027-01-01", cambios: [
    { icono: "libreta", titulo: "Una libreta que cuida tu mascota", texto: "Tócala y elige «Libreta»: se abre una hoja al costado, para anotar sobre la página que estás viendo. Sigue abierta aunque cambies de sección." },
    { icono: "listo", titulo: "Tacha lo resuelto", texto: "Marca una nota y pasa al final, tachada. Un clic en su texto la edita." },
    { icono: "copiar", titulo: "Copia las pendientes", texto: "Un botón copia todo lo que falta, una nota por línea, para pegarlo donde quieras." },
  ] },
  { version: "0.11.21", nombre: "Retro y Modernos", fecha: "2027-01-01", cambios: [
    { icono: "vitrina", titulo: "Una repisa para cada época", texto: "Tus juegos retro ganan una tele de tubo, una máquina arcade y un estante de cartuchos. Los modernos, unos audífonos con luces, una tele plana y una silla gamer. Es retro toda consola que salió hasta 2005." },
    { icono: "trofeo", titulo: "Tres logros nuevos", texto: "«Vieja escuela», «Nueva generación» y «Dos épocas», con tres niveles cada uno. Están en los logros de tu mascota." },
    { icono: "filtro", titulo: "Filtro por época", texto: "En el Catálogo, dentro de Filtros. En Físicos aparece cuando tienes juegos de las dos épocas." },
    { icono: "listo", titulo: "Las insignias se ven", texto: "Los logros de RetroAchievements aparecían sin su ícono." },
  ] },
  { version: "0.11.20", nombre: "Con logros", fecha: "2026-12-31", cambios: [
    { icono: "trofeo", titulo: "Tus logros de RetroAchievements", texto: "La ficha de cada juego dice cuántos llevas, y al pulsarla se ven todos, con su insignia y el día en que los ganaste. Tu cuenta se pone en Ajustes, y la clave queda solo en este PC." },
    { icono: "traducir", titulo: "Traducidos al español", texto: "«Traducir» pasa las descripciones con tu clave de DeepL, una sola vez por juego. La mascota avisa cuando se renuevan los caracteres del mes, y traducir juegos da un logro nuevo." },
    { icono: "listo", titulo: "Se marcan solos", texto: "Un juego que terminas en RetroArch con tu cuenta puesta queda como terminado y suma para la vitrina." },
    { icono: "filtro", titulo: "Filtro «Con logros»", texto: "Para ver qué juegos los tienen. Si un juego los da solo con otra versión de su archivo, la ficha lo dice." },
  ] },
  { version: "0.11.19", nombre: "La vitrina", fecha: "2026-12-31", cambios: [
    { icono: "vitrina", titulo: "Una vitrina para tus consolas", texto: "Veinte consolas de Nintendo y PlayStation en píxel. Cada una se gana al terminar tres juegos suyos, y al pulsarla se agranda y muestra lo que has hecho en ella." },
    { icono: "cartucho", titulo: "Tus juegos físicos", texto: "Un mueble con tus cartuchos y discos de lomo: estado, avance, desde cuándo los tienes y una bitácora para anotar en qué quedaste. También suman para la vitrina." },
    { icono: "nuevo", titulo: "La vitrina se va llenando", texto: "Con cinco terminados llega el accesorio de esa consola, y con diez, una edición especial en otros colores. Sumándolas todas ganas luces, una planta, un letrero de neón y más." },
    { icono: "listo", titulo: "«Lo terminé»", texto: "Un botón en la ficha de cada juego del Catálogo, y un filtro para ver los terminados." },
  ] },
  { version: "0.11.18", nombre: "Al día antes", fecha: "2026-12-31", cambios: [
    { icono: "actualizar", titulo: "Reintenta sola", texto: "Si no hay internet al buscar una versión nueva, por ejemplo cuando el PC despierta, la app vuelve a intentarlo al minuto y no a la media hora." },
  ] },
  { version: "0.11.17", nombre: "Tu rincón", fecha: "2026-12-31", cambios: [
    { icono: "casa", titulo: "Adornos para el rincón", texto: "Son 30: amplificador, tocadiscos, arcade, fogata, luces, lluvia y más. Van a los lados, de fondo, colgados o como ambiente, y se combinan." },
    { icono: "corazon", titulo: "Se canjean por la comida que sobra", texto: "En la pestaña Adornos. Cuestan de 20 a 80 raciones y son para siempre, aunque cambie la mascota." },
    { icono: "recuerdo", titulo: "De Concepción y de Chiloé", texto: "El Campanil y el puente del Biobío; los palafitos y la iglesia de Castro, el cañón de Ancud, los pingüinos de Puñihuil, el Caleuche y un curanto en hoyo." },
  ] },
  { version: "0.11.16", nombre: "Accesorios a la vista", fecha: "2026-12-31", cambios: [
    { icono: "varita", titulo: "Se ve qué te falta por ganar", texto: "Cada accesorio aparece en color tenue sobre la mascota en gris, y a todo color cuando lo consigues." },
  ] },
  { version: "0.11.15", nombre: "El álbum avanza", fecha: "2026-12-31", cambios: [
    { icono: "nota", titulo: "Si la baila, cuenta", texto: "La música sin género ahora suma con el de su artista o su marca para los accesorios, la forma de tu mascota y sus bailes." },
    { icono: "coleccion", titulo: "Una forma nueva en cada vida", texto: "Al crecer toma la más tuya entre las que le faltan a esa mascota. Con ocho vidas se llena su página del álbum." },
    { icono: "varita", titulo: "Rockero, por fin", texto: "Antes casi no podía salir si siempre escuchas rock." },
  ] },
  { version: "0.11.14", nombre: "Lo más escuchado", fecha: "2026-12-31", cambios: [
    { icono: "nota", titulo: "Canciones, artistas y discos", texto: "Lo que más sonó, lado a lado en el inicio de Música. Un clic hace sonar la canción o abre el artista o el disco." },
    { icono: "pendiente", titulo: "Por mes, semestre o año", texto: "Con flechas para volver a los anteriores. La app recuerda el que dejaste elegido." },
  ] },
  { version: "0.11.13", nombre: "Portadas de juegos", fecha: "2026-12-31", cambios: [
    { icono: "mando", titulo: "Tus juegos con su caja", texto: "La app reconoce cada juego y le pone su portada, año, género, estudio y cuántos juegan. La primera vez tarda menos de un minuto y después no necesita internet." },
    { icono: "coleccion", titulo: "Más consolas", texto: "Además de Super Nintendo: Nintendo, Nintendo 64, GameCube, Wii, Game Boy, Game Boy Color y Advance, DS, 3DS, PlayStation, PSP y Mega Drive. Cada una necesita su núcleo en RetroArch, y la ficha dice cuál." },
    { icono: "filtro", titulo: "Filtros", texto: "Por consola, género, década, año, jugadores, estudio, región o en español. Se pueden combinar." },
    { icono: "editar", titulo: "¿Qué juego es?", texto: "Si una portada no corresponde o falta, el lápiz de la ficha te deja elegir el juego correcto." },
  ] },
  { version: "0.11.12", nombre: "Calabaza rota", fecha: "2026-12-31", cambios: [
    { icono: "nota", titulo: "El pijama de Bersuit", texto: "A rayas, con 30 canciones de Bersuit Vergarabat." },
    { icono: "nota", titulo: "Una calabaza rota", texto: "Con 30 canciones de The Smashing Pumpkins. En el baile grunge se queda puesta sobre la melena." },
  ] },
  { version: "0.11.11", nombre: "Bailes de rock", fecha: "2026-12-31", cambios: [
    { icono: "nota", titulo: "Rock argentino, en la cancha", texto: "Piluso, trapo al fondo, papelitos y el público saltando. Lo bailan con el género «Rock Argentino» y con Charly García, Soda Stereo, Cerati, Fito, Bersuit y más." },
    { icono: "nota", titulo: "Grunge, bajo la lluvia de Seattle", texto: "Melena en la cara, franela y la guitarra colgada muy abajo. También con Pearl Jam, Nirvana, Alice in Chains, Soundgarden y The Smashing Pumpkins." },
  ] },
  { version: "0.11.10", nombre: "Super Nintendo", fecha: "2026-12-31", cambios: [
    { icono: "mando", titulo: "Llegó Videojuegos", texto: "Tus juegos de Super Nintendo en un estante, con la ficha del que elijas al lado. Los nombres se ven limpios y tus archivos no se tocan." },
    { icono: "reproducir", titulo: "Jugar desde la app", texto: "El botón Jugar, o doble clic en la caja, abre el juego en RetroArch a pantalla completa. Necesita RetroArch con su núcleo Snes9x." },
    { icono: "pendiente", titulo: "Lo que has jugado", texto: "Se anota cuánto y cuándo jugaste cada uno. Puedes ordenar por eso, marcar favoritos y ver los que te faltan por jugar." },
    { icono: "carpeta", titulo: "Tus carpetas de juegos", texto: "En Ajustes. Los juegos que agregues o saques de ahí se ven al volver al Catálogo." },
  ] },
  { version: "0.11.9", nombre: "Filtros", fecha: "2026-12-31", cambios: [
    { icono: "filtro", titulo: "Accesorios con filtro", texto: "Por ganados o por ganar, y por bandas, géneros, animes o tu uso. En «Por ganar», primero lo que está más cerca de salir." },
    { icono: "filtro", titulo: "Logros con filtro", texto: "En curso o completos. La app recuerda lo que dejaste elegido." },
  ] },
  { version: "0.11.8", nombre: "Animes por disco", fecha: "2026-12-30", cambios: [
    { icono: "coleccion", titulo: "Los animes van por su disco", texto: "Junta los openings y endings en un disco con el nombre del anime y deja al artista real en cada canción: los accesorios se cuentan por el disco." },
  ] },
  { version: "0.11.7", nombre: "Logros", fecha: "2026-12-30", cambios: [
    { icono: "varita", titulo: "Logros con premio", texto: "Por ordenar la Colección, escuchar y tocar. Dan comida para tu mascota y, al completarlos, una medalla dorada. Lo que ya hiciste cuenta." },
    { icono: "casa", titulo: "Dónde verlos", texto: "En su rincón, pestaña Logros: qué llevas ganado y cuánto falta para el siguiente." },
    { icono: "microfono", titulo: "Accesorios de tus bandas", texto: "Los dos cascos de Daft Punk, el candelabro de Candelabro, el violín de Mägo de Oz, la corona de Kendrick Lamar y la chaqueta de Sgt. Pepper." },
    { icono: "nota", titulo: "Y por género", texto: "Rastas con ska y reggae, tachas con metal, keytar con electrónica y un afro con funk y disco, a las 50 canciones." },
    { icono: "corazon", titulo: "Los animes", texto: "Antiparras de Digimon, sombrero de paja, chaleco y bandana ninja, y un espadón enorme. Se ganan escuchando canciones que tengan de artista el nombre del anime." },
    { icono: "buscar", titulo: "La lupa, también en «Más campos»", texto: "Buscar una canción en Google desde las dos vistas de Metadatos." },
    { icono: "marca", titulo: "La marca también dice qué bailar", texto: "Con las canciones marcadas «Anime» que no dicen género, ahora baila anime." },
  ] },
  { version: "0.11.6", nombre: "Baila de verdad", fecha: "2026-12-30", cambios: [
    { icono: "nota", titulo: "Cada música, su baile", texto: "Reconoce los géneros mal escritos («reguetón», «reggueton»), los que venían como número y los que traen varios. Si una canción no dice género, usa el de su artista." },
    { icono: "aleatorio", titulo: "Las crías también bailan", texto: "Tocan una olla con el rock, se balancean con el rap, giran en la pista y se mecen con lo tranquilo." },
    { icono: "corazon", titulo: "Comida predilecta", texto: "La que más le gusta a cada mascota llena el doble. Es la que lleva un corazón." },
    { icono: "volver", titulo: "Volver atrás", texto: "Una flecha junto al logo, desde cualquier página." },
    { icono: "coleccion", titulo: "La carátula lleva a la canción", texto: "Púlsala en la barra de reproducción y se abre su disco, con la canción a la vista." },
    { icono: "buscar", titulo: "Buscar en Google desde Metadatos", texto: "Cada canción tiene su lupa, y «Buscar carátula» abre Google Imágenes." },
  ] },
  { version: "0.11.5", nombre: "El álbum", fecha: "2026-12-30", cambios: [
    { icono: "varita", titulo: "Ocho formas por mascota", texto: "Al crecer toma la forma de lo que hiciste más que de costumbre. La pestaña Vida muestra hacia dónde va." },
    { icono: "coleccion", titulo: "El álbum", texto: "Guarda cada forma que consigues, con su historia y una estrella si la cuidaste bien." },
    { icono: "corazon", titulo: "Accesorios como logros", texto: "Son 15. Cinco bandas tienen los suyos con 30 canciones: Chancho en Piedra, Ska-P, blink-182, Pearl Jam y Los Jaivas." },
    { icono: "recuerdo", titulo: "Juanito", texto: "Con 300 canciones de Chancho en Piedra, el siguiente huevo lo trae a él." },
    { icono: "nota", titulo: "Bailes de Concepción", texto: "Tocata penquista para el rock chileno, Rocanrol de bar para Los Tres y La Rata Blusera, y Bajo la lluvia para el rock indie chileno." },
    { icono: "buscar", titulo: "Trabaja contigo", texto: "Busca letras, pinta carátulas, revisa datos, ordena lo que llega y escucha tus canciones. Debajo se ve cuánto falta." },
  ] },
  { version: "0.11.4", nombre: "El rincón", fecha: "2026-12-30", cambios: [
    { icono: "casa", titulo: "Un rincón en el bosque", texto: "La casita junto a la mascota abre su página: cómo está, sus bailes, sus vidas anteriores y qué avisos da." },
    { icono: "nota", titulo: "Todo parte con un huevo", texto: "Eclosiona con 5 canciones, y 10 minutos de ensayo valen una. Puede nacer Maqui, Mamerta o Bodoca." },
    { icono: "corazon", titulo: "Se la cuida", texto: "Come, juega, se baña y recibe mimos. Con 7 días bien cuidados aprende un baile propio, y un día sin cuidarla no resta." },
    { icono: "buscar", titulo: "La comida se gana", texto: "Escuchando, ensayando, marcando favoritas, haciéndole caso a un aviso o buscando en los arbustos." },
    { icono: "recuerdo", titulo: "Vive 21 días", texto: "Solo cuentan los días en que abres la app. Crece y, al final, se va al bosque y te deja otro huevo." },
  ] },
  { version: "0.11.3", nombre: "Maqui", fecha: "2026-12-30", cambios: [
    { icono: "nota", titulo: "Llegó Maqui", texto: "Un chucao en píxel vive en la barra lateral: respira, se duerme si no pasa nada y baila distinto según el género que suena." },
    { icono: "campana", titulo: "Avisa lo útil", texto: "Discos olvidados, música nueva, pendientes, candidatas a favoritas y más. Habla poco, y menos de lo que ignoras. En Karaoke y en el modo escenario no habla." },
    { icono: "varita", titulo: "Tócalo", texto: "Te ofrece tres cosas según dónde estés: sorprenderte con una canción, poner algo parecido, afinar…" },
    { icono: "campanaNo", titulo: "Se silencia con un clic", texto: "La campana que tiene al lado apaga los avisos. Sigue bailando." },
  ] },
  { version: "0.11.2", nombre: "Revisión general", fecha: "2026-12-29", cambios: [
    { icono: "buscar", titulo: "Buscar sin tildes", texto: "En la Colección, «ultimo» encuentra «Último», y «nandu», «Ñandú»." },
    { icono: "lista", titulo: "Títulos que se leen", texto: "En una ventana baja o angosta, las tablas de canciones ya no cortan el título: los botones de la fila aparecen encima al pasar el mouse." },
    { icono: "editar", titulo: "Metadatos no cambia nada solo", texto: "Lo que encuentra MusicBrainz queda en una nota destacada, con lo que cambiaría. Tus datos no se tocan hasta que pulses «Usar estos datos»." },
    { icono: "reproducir", titulo: "Botones en la barra de tareas", texto: "Pasa el mouse por el ícono de la app, aunque esté minimizada: anterior, pausa y siguiente." },
    { icono: "nota", titulo: "El artista, desde el nombre del archivo", texto: "Las canciones sin artista que se llaman «Artista - Título» se completan solas, y se puede deshacer. Si el archivo dice otro artista, queda en «Para revisar»." },
    { icono: "pausa", titulo: "Pregunta antes de perder algo", texto: "Al salir de Metadatos con cambios sin guardar, por donde sea que salgas, y al quitar una carpeta en Ajustes." },
    { icono: "varita", titulo: "Más prolijo", texto: "Barras de desplazamiento oscuras en modo oscuro, nada salta ni queda cortado, y sin errores al cambiar rápido de sección." },
  ] },
  { version: "0.11.1", nombre: "Listas de YouTube", fecha: "2026-12-28", cambios: [
    { icono: "lista", titulo: "Agrega listas de YouTube", texto: "Pega el enlace en Agregar y elige los videos. Los que ya tienes vienen desmarcados." },
    { icono: "marca", titulo: "Con su marca", texto: "Ponles una marca a todos al agregarlos, como «Anime», y quedan juntos en Colección › Listas." },
    { icono: "pausa", titulo: "Si YouTube frena las descargas", texto: "La cola se pausa sola y nada se pierde: sigue donde quedó cuando pulses Continuar." },
  ] },
  { version: "0.11.0", nombre: "Tablaturas", fecha: "2026-12-28", cambios: [
    { icono: "tablatura", titulo: "Tablaturas completa", texto: "Escribe, pega o abre de Guitar Pro; practica con velocidad, tramo y metrónomo, y mírala junto a la letra en el Cancionero." },
    { icono: "varita", titulo: "Arreglos al usarla", texto: "La página ya no salta mientras suena en una ventana baja, y después de elegir en un menú se sigue escribiendo sin otro clic." },
  ] },
  { version: "0.10.20", nombre: "Guitar Pro", fecha: "2026-12-28", cambios: [
    { icono: "coleccion", titulo: "Abre archivos de Guitar Pro", texto: "Los .gp3, .gp4, .gp5, .gpx y .gp: eliges la pista viéndola dibujada y queda como una tablatura tuya, para editarla y practicarla." },
  ] },
  { version: "0.10.19", nombre: "Acordes", fecha: "2026-12-28", cambios: [
    { icono: "acordes", titulo: "Acordes en Tablaturas", texto: "Con la tecla A eliges uno del diccionario viendo cómo se pisa. Ofrece también los de la canción enlazada." },
    { icono: "tablatura", titulo: "Rasgueo", texto: "Mayús con ↓ y ↑: marca el ritmo de corrido y el acorde se repite solo. Las cuerdas suenan una tras otra." },
  ] },
  { version: "0.10.18", nombre: "Estructura", fecha: "2026-12-28", cambios: [
    { icono: "estructura", titulo: "Partes y repeticiones en Tablaturas", texto: "Marca la Intro o el Coro, y repite compases las veces que quieras, con finales distintos en cada vuelta. Con la tecla C." },
    { icono: "metronomo", titulo: "Cambios de compás y tempo", texto: "A mitad de la canción, desde el compás donde está el cursor." },
  ] },
  { version: "0.10.16", nombre: "Marcas", fecha: "2026-12-28", cambios: [
    { icono: "marca", titulo: "Marca tus canciones", texto: "«Anime», «En vivo» o lo que quieras: con clic derecho en una canción o en un disco entero. Se ven junto al título." },
    { icono: "lista", titulo: "Cada marca es una lista", texto: "Aparece sola en Colección › Listas. Una lista que ya tenías se convierte en marca con un clic." },
    { icono: "inteligente", titulo: "Combínalas", texto: "Úsalas como regla en las listas inteligentes, por ejemplo «Anime» con 4 estrellas o más, y como filtro en la Colección." },
  ] },
  { version: "0.10.15", nombre: "Mano derecha", fecha: "2026-12-28", cambios: [
    { icono: "tablatura", titulo: "Palm mute y notas apagadas", texto: "En Tablaturas, con P y X. El palm mute va en todo el pulso o en los compases que elijas." },
    { icono: "sonido", titulo: "Arpegios que no se cortan", texto: "Con D las notas se dejan sonar hasta que la cuerda se pulsa de nuevo. Ctrl + A elige toda la tablatura." },
    { icono: "nota", titulo: "Notas que siguen en el otro compás", texto: "Con U, lo que venía sonando continúa sin pulsarse otra vez." },
  ] },
  { version: "0.10.14", nombre: "Técnicas", fecha: "2026-12-28", cambios: [
    { icono: "nota", titulo: "Técnicas en Tablaturas", texto: "Ligados, slides, bends y vibrato: se escriben con H, S, B y V, se dibujan y suenan. También se leen al pegar." },
    { icono: "letra", titulo: "Pega una tablatura escrita con números", texto: "Como las de internet. La ves dibujada antes de crearla, y el ritmo se calcula por el espacio entre los números." },
    { icono: "tablatura", titulo: "La tablatura junto a la letra", texto: "Enlázala con una canción del Cancionero para verla, escucharla y practicarla ahí mismo, con su cejilla." },
  ] },
  { version: "0.10.13", nombre: "Datos al día", fecha: "2026-12-28", cambios: [
    { icono: "editar", titulo: "Lo que editas se ve en la Colección", texto: "Arreglo: algunas canciones seguían con el nombre de su carpeta, como «#-G», aunque les cambiaras el disco." },
    { icono: "varita", titulo: "Canciones que recuperan sus datos", texto: "Las que habían entrado sin título, artista o disco se vuelven a leer solas, una vez, y conservan sus escuchas y estrellas." },
    { icono: "coleccion", titulo: "«Sin disco» en vez de la carpeta", texto: "Así se ven, agrupadas por artista, las canciones que no dicen a qué disco pertenecen. Las de la carpeta Anime quedan en una lista." },
  ] },
  { version: "0.10.12", nombre: "Novedades", fecha: "2026-12-28", cambios: [
    { icono: "borrar", titulo: "Elimina canciones de tu Colección", texto: "Con el basurero de la fila o con clic derecho. El archivo va a la Papelera de reciclaje." },
    { icono: "nuevo", titulo: "Novedades al actualizar", texto: "Una ventana cuenta qué cambió la primera vez que abres cada versión." },
    { icono: "lista", titulo: "Registro de cambios", texto: "Todo lo que ha cambiado desde la primera versión, en Ajustes." },
  ] },
  { version: "0.10.11", nombre: "Mover secciones", fecha: "2026-12-28", cambios: [
    "Las secciones de la barra lateral se cambian de orden arrastrándolas, con el teclado o con clic derecho.",
    "En Agregar, pulsar el nombre de una recomendación la busca en YouTube.",
  ] },
  { version: "0.10.10", nombre: "Tablaturas", fecha: "2026-12-26", cambios: [
    "Tablaturas para guitarra, ukelele y bajo, que se escriben con el teclado y se escuchan con un cursor.",
    "Para practicar: velocidad, repetir un tramo, metrónomo y cuenta de entrada.",
    "«Conseguir» en las recomendaciones del Descubridor: descarga gratis del artista, dónde comprarla o «Ya la tengo».",
    "Agregar también recibe archivos MP3 y FLAC.",
  ] },
  { version: "0.10.8", nombre: "Elegir disco", fecha: "2026-12-26", cambios: [
    "Al escribir el nombre de un disco se despliegan los de tu Colección; elegir uno rellena sus datos.",
    "Desde el historial de Agregar se editan los metadatos, y se ve cuánto dura y cuánto pesa cada canción.",
  ] },
  { version: "0.10.7", nombre: "Sección Agregar", fecha: "2026-12-26", cambios: [
    "Agregar pasa a ser una sección, con cola e historial, y sigue trabajando aunque cambies de sección.",
    "Avisa si la canción ya está en tu Colección.",
  ] },
  { version: "0.10.6", nombre: "Agregar audio", fecha: "2026-12-26", cambios: [
    "Agrega audio desde un enlace de YouTube o un video del PC.",
    "Edita los datos de una sola canción, o solo de las elegidas, sin tocar el resto del disco.",
  ] },
  { version: "0.10.5", nombre: "Letra y acordes", fecha: "2026-12-26", cambios: [
    "La letra y los acordes se editan en el mismo lugar.",
    "La letra se puede ver traducida entre paréntesis.",
    "Los acordes se abren desde la barra de reproducción con un ícono fijo.",
  ] },
  { version: "0.10.4", nombre: "Buscar acordes", fecha: "2026-12-25", cambios: [
    "Busca acordes en internet desde el Cancionero: se pegan, y la app ajusta el tono y los ubica en la canción.",
  ] },
  { version: "0.10.3", nombre: "Afinador más atento", fecha: "2026-12-25", cambios: [
    "El afinador también oye una guitarra que llega bajita.",
    "Las cuerdas afinadas quedan marcadas con más facilidad.",
  ] },
  { version: "0.10.2", nombre: "Acordes más completos", fecha: "2026-12-25", cambios: [
    "La detección de acordes acierta más y reconoce los complejos: séptimas, suspendidos, disminuidos y otros.",
  ] },
  { version: "0.10.1", nombre: "Tiempo de ensayo", fecha: "2026-12-24", cambios: [
    "El inicio muestra tu tiempo de ensayo de la semana, la racha y las canciones más ensayadas.",
    "Las canciones propias del Cancionero pueden llevar portada.",
  ] },
  { version: "0.10.0", nombre: "Cancionero", fecha: "2026-12-22", cambios: [
    "Canciones con acordes sobre la letra, de tu Colección o propias, con tono, cejilla y diagramas.",
    "Filtros por artista, género, tono y acordes, y cancioneros propios.",
    "Detecta los acordes desde el audio.",
    "Modo escenario: pantalla completa, letra grande y avance automático.",
  ] },
  { version: "0.9.1", nombre: "FLAC sin bloqueos", fecha: "2026-12-22", cambios: [
    "Arreglo: a veces no se podían guardar los metadatos de un FLAC.",
  ] },
  { version: "0.9.0", nombre: "v0.9", fecha: "2026-12-22", cambios: ["Cierre de la etapa de Ensayo."] },
  { version: "0.8.10", nombre: "Acordes", fecha: "2026-12-22", cambios: [
    "Diccionario de acordes para guitarra, ukelele y bajo, en cualquier afinación, con sonido, favoritos y acordes propios.",
  ] },
  { version: "0.8.9", nombre: "Remoto al día", fecha: "2026-12-22", cambios: [
    "En el teléfono: listas, favoritas, estrellas, letra, Descubridor, Metrónomo y Afinador de oído.",
    "Arreglo: el control desde el teléfono recuerda si estaba encendido.",
  ] },
  { version: "0.8.8", nombre: "Metrónomo", fecha: "2026-12-22", cambios: [
    "Metrónomo de 30 a 300, con compases, acentos, subdivisiones, tres sonidos y marcar el tempo a mano.",
  ] },
  { version: "0.8.7", nombre: "Favoritas y teclado", fecha: "2026-12-22", cambios: [
    "Corazón para guardar canciones en Favoritas.",
    "Toda la app se puede usar con el teclado; F1 muestra los atajos.",
    "Botones para retroceder y adelantar 5 segundos.",
    "El artista y el disco de la barra de reproducción se pueden pulsar.",
  ] },
  { version: "0.8.6", nombre: "Modo manual", fecha: "2026-12-22", cambios: [
    "Modo manual en el afinador, para afinar de oído con la nota de referencia.",
  ] },
  { version: "0.8.5", nombre: "Nota como audio", fecha: "2026-12-22", cambios: [
    "Arreglo: otra forma de tocar la nota de referencia, que seguía sin oírse.",
  ] },
  { version: "0.8.4", nombre: "Micrófono y sonido", fecha: "2026-12-22", cambios: [
    "Arreglo: el micrófono del afinador y el sonido se turnan.",
  ] },
  { version: "0.8.3", nombre: "Afinador sin cortes", fecha: "2026-12-22", cambios: [
    "Primer arreglo de la música que sonaba mal con el micrófono del afinador abierto.",
  ] },
  { version: "0.8.2", nombre: "Nota de referencia", fecha: "2026-12-22", cambios: [
    "La nota de referencia usa el volumen y la salida de la música.",
  ] },
  { version: "0.8.1", nombre: "Afinador", fecha: "2026-12-22", cambios: [
    "Afinador con micrófono para guitarra, ukelele y bajo, con muchas afinaciones y las tuyas propias.",
  ] },
  { version: "0.8.0", nombre: "v0.8", fecha: "2026-12-20", cambios: ["Cierre de la etapa del Descubridor."] },
  { version: "0.7.4", nombre: "Mezclas", fecha: "2026-12-20", cambios: [
    "Mezclas que se arman solas cada día con canciones de tu Colección, y se pueden guardar como lista.",
  ] },
  { version: "0.7.3", nombre: "Muestras", fecha: "2026-12-20", cambios: [
    "Las muestras del Descubridor suenan en el parlante elegido.",
  ] },
  { version: "0.7.2", nombre: "Música nueva", fecha: "2026-12-20", cambios: [
    "Descubridor según tus gustos: qué volver a escuchar, para arriesgarse y favoritas olvidadas.",
    "Recomienda artistas que no tienes, con una muestra de 30 segundos.",
  ] },
  { version: "0.7.0", nombre: "v0.7", fecha: "2026-12-20", cambios: ["Cierre de la etapa de letras y karaoke."] },
  { version: "0.6.7", nombre: "Fluidez", fecha: "2026-12-20", cambios: [
    "La app ocupa menos memoria y el desplazamiento ya no se traba.",
  ] },
  { version: "0.6.6", nombre: "Modo fiesta", fecha: "2026-12-20", cambios: [
    "Modo fiesta: la cola se prepara sin voz para el karaoke.",
    "«Preparar para karaoke» en el clic derecho.",
  ] },
  { version: "0.6.5", nombre: "Voz con IA", fecha: "2026-12-20", cambios: ["El karaoke quita la voz con IA."] },
  { version: "0.6.4", nombre: "Edición", fecha: "2026-12-20", cambios: [
    "La letra se puede escribir o pegar a mano.",
    "Los datos del disco se completan en todas sus canciones.",
    "Sugerencias al escribir los metadatos.",
  ] },
  { version: "0.6.3", nombre: "Karaoke", fecha: "2026-12-19", cambios: [
    "Karaoke a pantalla completa: la letra se pinta al ritmo de la canción y se puede quitar la voz.",
  ] },
  { version: "0.6.2", nombre: "Portadas", fecha: "2026-12-18", cambios: [
    "Busca sola la letra de tus canciones y la muestra mientras suenan.",
    "Mejora las portadas chicas.",
  ] },
  { version: "0.5.5", nombre: "Automático", fecha: "2026-12-18", cambios: [
    "Los metadatos seguros se arreglan solos y se pueden deshacer; lo dudoso queda para revisar.",
  ] },
  { version: "0.5.4", nombre: "Revisar", fecha: "2026-12-17", cambios: [
    "Al abrir un disco, la propuesta ya viene puesta: solo queda revisarla y guardar.",
    "Asistente para arreglar los discos uno por uno.",
  ] },
  { version: "0.5.3", nombre: "Renombrar", fecha: "2026-12-17", cambios: [
    "Autocompletar: reconoce el disco y sugiere sus datos y su portada.",
    "Ordena y renombra los archivos de un disco.",
  ] },
  { version: "0.5.1", nombre: "Metadatos", fecha: "2026-12-17", cambios: [
    "Editor de los datos y la portada de discos y canciones.",
    "«Por arreglar» en el inicio: los discos a los que les falta algo.",
  ] },
  { version: "0.5.0", nombre: "v0.5", fecha: "2026-12-17", cambios: [
    "El banner de Música lleva un vinilo, barras de ecualizador y notas.",
    "Cierre de la etapa del control desde el teléfono.",
  ] },
  { version: "0.4.7", nombre: "Remoto", fecha: "2026-12-17", cambios: [
    "Arreglo: el iPhone se detiene cuando el PC vuelve a sonar, aunque esté bloqueado.",
  ] },
  { version: "0.4.6", nombre: "Remoto", fecha: "2026-12-17", cambios: [
    "La música suena en un solo lugar: el PC o el teléfono.",
  ] },
  { version: "0.4.5", nombre: "Remoto", fecha: "2026-12-17", cambios: ["Escucha tu música en el mismo iPhone o iPad."] },
  { version: "0.4.4", nombre: "Remoto", fecha: "2026-12-17", cambios: [
    "Tus discos y la salida de audio, desde el teléfono.",
    "El teléfono se tiñe con el color de la portada.",
  ] },
  { version: "0.4.2", nombre: "Remoto", fecha: "2026-12-17", cambios: [
    "Arreglo: el ícono en la pantalla de inicio del iPhone daba error.",
  ] },
  { version: "0.4.1", nombre: "Remoto", fecha: "2026-12-17", cambios: [
    "Controla la app desde el iPhone o el iPad con un código QR.",
    "Al terminar la cola, sigue sonando otro disco.",
  ] },
  { version: "0.4.0", nombre: "v0.4", fecha: "2026-12-17", cambios: ["Cierre de la etapa de parlantes de la red."] },
  { version: "0.3.7", nombre: "Cast y DLNA", fecha: "2026-12-17", cambios: [
    "La música suena también en Chromecast, televisores y radios WiFi.",
  ] },
  { version: "0.3.6", nombre: "Retraso", fecha: "2026-12-17", cambios: ["El retraso del HomePod se puede ajustar."] },
  { version: "0.3.5", nombre: "HomePod", fecha: "2026-12-17", cambios: [
    "Arreglo: el HomePod quedaba en silencio al abrir Sonido.",
  ] },
  { version: "0.3.4", nombre: "HomePod", fecha: "2026-12-17", cambios: ["La música suena en el HomePod."] },
  { version: "0.3.3", nombre: "AirPlay", fecha: "2026-12-17", cambios: [
    "Busca los parlantes AirPlay de la casa y los prueba con un sonido.",
  ] },
  { version: "0.3.2", nombre: "Banner", fecha: "2026-12-17", cambios: [
    "El inicio de Música muestra un abanico con tus portadas.",
  ] },
  { version: "0.3.1", nombre: "FLAC por canción", fecha: "2026-12-17", cambios: [
    "El modo FLAC se elige canción por canción y se recuerda.",
  ] },
  { version: "0.3.0", nombre: "v0.3", fecha: "2026-12-17", cambios: [
    "Transiciones suaves entre canciones, y sin pausas dentro del mismo disco.",
    "Volumen parejo entre canciones.",
    "Modo FLAC para las canciones que también están en ese formato.",
  ] },
  { version: "0.2.1", nombre: "Sonido", fecha: "2026-12-17", cambios: [
    "Ecualizador de 10 bandas, con ajustes propios y uno automático según el género.",
    "La salida de audio se elige dentro de la app.",
  ] },
  { version: "0.2.0", nombre: "v0.2", fecha: "2026-12-16", cambios: [
    "Carpeta de entrada: la música que dejas ahí se ordena sola en tu Colección.",
  ] },
  { version: "0.1.2", nombre: "Listas inteligentes", fecha: "2026-12-16", cambios: [
    "Estrellas para calificar tus canciones.",
    "Listas inteligentes, que se arman solas con reglas.",
  ] },
  { version: "0.1.1", nombre: "Listas", fecha: "2026-12-16", cambios: [
    "Listas de canciones que se ordenan arrastrando, y Pendientes por escuchar.",
    "Mover o renombrar archivos no hace perder escuchas ni estrellas.",
  ] },
  { version: "0.1.0", nombre: "v0.1", fecha: "2026-12-16", cambios: [
    "Historial de lo que escuchaste, junto a la cola.",
    "El inicio de cada área se abre con un solo clic.",
  ] },
  { version: "0.0.9", nombre: "Etapa 6.3", fecha: "2026-12-16", cambios: [
    "Colores de la portada más vivos; se elige si tiñen la barra, toda la app o nada.",
  ] },
  { version: "0.0.8", nombre: "Etapa 6.2", fecha: "2026-12-16", cambios: [
    "Arreglo: el aviso de actualización quedaba pegado en «Comprobando…».",
  ] },
  { version: "0.0.7", nombre: "Etapa 6.1", fecha: "2026-12-16", cambios: ["Las versiones nuevas se avisan al instante."] },
  { version: "0.0.6", nombre: "Etapa 6", fecha: "2026-12-16", cambios: [
    "Inicio de Música: seguir escuchando, lo último, lo recién agregado y lo más escuchado.",
    "La Colección filtrada se puede ver por canción.",
    "Registro de errores en Ajustes.",
  ] },
  { version: "0.0.5", nombre: "Etapa 5", fecha: "2026-12-16", cambios: [
    "Primera versión publicada: la app se actualiza sola.",
    "Colección con Cover Flow, filtros y orden.",
    "Reproductor con cola, aleatorio, repetir y teclas multimedia.",
    "Lee tus carpetas de música y reconoce un disco externo aunque cambie de letra.",
  ] },
];
