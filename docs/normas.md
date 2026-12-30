# Normas de Martín.exe

Decisiones de Martin que valen para toda la app, también para las áreas futuras.
Si una maqueta antigua dice otra cosa, manda este archivo.

## Navegación

- La barra lateral no lleva ítem «Inicio»: al entrar a un área se abre su página de inicio, con un solo clic.
- Cada área es un desplegable, contraído por defecto. Responde toda la fila (punto, nombre y flecha), con hover en toda la fila.
- Cada área tiene nombre de una palabra: Música, Videojuegos, Biblioteca, Cartelera.
- Música tiene solo cuatro secciones: **Colección** (Discos, Listas), **Descubridor**, **Ensayo** (Afinador, Metrónomo, Acordes, Cancionero, Tablaturas) y **Agregar** (26-12-2026). Martin puede cambiarlas de orden (27-12-2026: quiere libertad para moverlas). Las herramientas musicales nuevas van en Ensayo. Reproductor, Sonido y Karaoke se abren desde la barra de reproducción.
- La página de inicio de un área debe verse viva: banner con su nombre e iconografía, portadas, resúmenes y accesos rápidos.
- La app abre maximizada; F11 es pantalla completa.

## Interfaz

- **Sin textos de ayuda** ni explicaciones de uso. Si Martin pide una, va en una ⓘ. Única excepción: la lista de atajos, que se abre con F1 (`frontend/js/teclado/ayuda.js`); un atajo nuevo se agrega ahí.
- **ⓘ** para información secundaria: siempre arriba a la derecha de la sección a la que pertenece; se abre al pasar el mouse o con Tab (componente `.info`).
- **Todo botón responde**: se achica al pulsarlo y muestra el foco. Acciones como «agregar a la cola» dan además un aviso corto (`frontend/js/aviso.js`).
- **Todo se puede hacer con el teclado**: los botones, enlaces y campos ya funcionan solos con las flechas. Una fila o tarjeta clicable nueva se agrega a `FILAS` o `TARJETAS` en `frontend/js/teclado/foco.js` (y su clic va en `onclick`).
- **Paneles y menús flotantes** se cierran al hacer clic fuera.
- **Tablas**: los encabezados ordenan en tres toques: verde ↑ ascendente, rojo ↓ descendente, orden original. Una sola columna activa (`frontend/js/orden-columnas.js`).
- **Ajustes**: nada desplegado por defecto.
- **Novedades**: cada versión trae las suyas, en palabras simples, y se muestran en una ventana al actualizar (28-12-2026).
- **Rendimiento**: el desplazamiento no se traba y el trabajo en segundo plano no se nota. Lo que corre todo el tiempo debe gastar lo mínimo (22-12-2026).

## Identidad visual

- Paleta musgo y mostaza, en claro y oscuro. Usa las variables de `frontend/css/paleta.css`, no colores sueltos.
- Acentos: Música mostaza `#B5820A`, Videojuegos morado `#865988`, Biblioteca piedra `#89867D`, Cartelera teja `#A74D39`.
- Tipografías: IBM Plex Sans y Mono, y Bricolage Grotesque; van dentro del .exe.
- Logo del chucao en blanco y negro: blanco sobre oscuro, negro sobre claro. A color, solo si Martin lo pide.
- Mascota: Maqui, un chucao en píxel, con sus colores reales y movimiento a saltos. Es un dibujo aparte; el logo sigue en blanco y negro (30-12-2026: le recuerda a los Digimon). Toda mascota, baile, accesorio o interacción nueva sigue [mascotas.md](mascotas.md) (30-12-2026).
- Íconos de trazo 2 (`frontend/js/iconos.js`).
- La portada que suena puede teñir la barra o la app, sin reemplazar el mostaza de la identidad.
- Las [maquetas](../maquetas/README.md) del repositorio son de la primera etapa de diseño: sirven de referencia visual, pero su navegación quedó antigua.

## Producto

- **Descargas**: se puede agregar audio desde un enlace de YouTube, como módulo opcional y pensado para lo que se tenga derecho a bajar (26-12-2026: la norma anterior era un lineamiento, no algo decisivo). De Spotify no se descarga. Siguen los enlaces para comprar o descargar legalmente, y guardar en Pendientes.
- **Automático antes que manual**: la app arregla sola lo seguro y deja a Martin solo lo dudoso, siempre con Deshacer.
- **Metadatos no cambia nada por su cuenta mientras Martin edita**: lo que encuentra MusicBrainz va en una nota vistosa, sin avisos, y se pone solo si pulsa «Usar estos datos» (29-12-2026: le sobrescribía lo suyo). El arreglo automático de fondo sigue igual.
- **El artista sale del nombre del archivo** (29-12-2026): a una canción sin artista cuyo archivo se llama «Artista - Título» se le completa solo, dentro del arreglo automático y con Deshacer. Si ya tiene artista no se toca; y si el archivo dice otro (lo bajado de YouTube trae el canal), queda en «Para revisar» con la sugerencia y decide él.
- **Gamificación**: a Martin le interesa llevarla a los procesos de la app, y la mascota es parte de ese camino (30-12-2026). El cuidado suma y no castiga.
- **Preguntar antes de perder algo** (29-12-2026): al salir de Metadatos con cambios sin guardar y al quitar una carpeta de música.
- **Botones en la barra de tareas** (29-12-2026): anterior, reproducir o pausa y siguiente al pasar el mouse por el ícono, también con la app minimizada.
- **«Sin disco»**: así se muestra una canción que no dice a qué disco pertenece, agrupada por artista, y no con el nombre de su carpeta (28-12-2026). Su carpeta «Anime» pasó a ser una lista.
- **Los archivos de Martin se cuidan**: lo que editó a mano no se pisa, y lo que se elimina va a la Papelera de reciclaje (28-12-2026).
- **Módulos independientes**: cada uno debe poder ser también una herramienta aparte, con su propio repositorio.
- **Reutilizar** lo que Martin ya tiene, como el [Actualizador](https://github.com/DrazerCode/Actualizador), antes de rehacerlo.
