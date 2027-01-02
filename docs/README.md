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
    app/version.go        LA versión de la app (versionNum y version): se sube aquí antes de publicar
    app/servicio.go       datos generales para la interfaz
    app/actualizador.go   actualización automática (módulo DrazerCode/Actualizador)
    app/novedades.go      recuerda la última versión cuyas novedades se vieron
    app/registro.go       registro de errores (errores.log): Go, Wails y la interfaz anotan ahí sus fallos
    biblioteca/           la colección de música en SQLite (no depende de Wails: futura herramienta aparte)
      bd.go               abre la base y crea/actualiza sus tablas (migraciones)
      carpetas.go         agregar, quitar y listar carpetas de música
      volumen*.go         reconocer un USB o disco externo aunque cambie de letra
      escaner.go          leer las carpetas (solo lo nuevo o cambiado)
      lector.go           etiquetas de cada archivo
      duracion.go         duración de MP3 y FLAC sin decodificar el audio
      portadas.go         miniaturas de 300 y 600 px y color promedio
      eliminar.go         eliminar una canción; papelera_*.go la manda a la Papelera de reciclaje
      vigilante.go        detectar cambios en las carpetas y unidades que se conectan
      consultas.go        lo que pide la interfaz: resumen, discos, canciones, escuchas
      inicio.go           inicio de Música (escuchado últimamente, agregados) e historial
      mas_escuchado.go    lo más escuchado en un período: canciones, artistas y discos
      listas.go           listas de reproducción y «Pendientes por escuchar»
      favoritas.go        la lista fija «Favoritas» (el corazón)
      marcas.go           las marcas («Anime», «En vivo»): un tipo de lista
      inteligentes.go     estrellas y listas inteligentes (reglas → SQL)
      entrada.go          carpeta de entrada: mueve lo que llega a la Colección, ordenado
      metadatos.go        editor de metadatos: ficha del disco y guardar (archivos + base al día)
      renombrar.go        ordenar y renombrar los archivos de un disco con un patrón
      arreglos.go         arreglo automático: qué disco se revisó, cómo terminó, respaldo para deshacer
      testdata/           MP3 y FLAC de prueba (diminutos)
    barratareas/          botones de reproducción bajo la miniatura de la barra de tareas de Windows (no depende de Wails)
    extraer/              audio de un enlace o de un video: herramientas.go (bajarlas y renovarlas), extraer.go y lista.go
    salidas/              mandar audio a aparatos de la red (no depende de Wails)
      buscar.go           buscar todo a la vez: AirPlay y Cast (mDNS) y DLNA (SSDP)
      airplay.go          parlantes AirPlay (HomePod, AirPort…) en el anuncio mDNS
      airplay_destino.go  la transmisión hacia un parlante AirPlay
      cast.go             Google Cast (Chromecast, Nest, TV): protocolo CASTV2 a mano
      dlna.go             DLNA/UPnP (radios WiFi, TV): descripción, formatos y órdenes SOAP
      flujo.go            servidor HTTP en la red: la música en vivo como WAV o L16 (Cast y DLNA)
      raop.go             hablar con el parlante: RTSP + audio por RTP (AirPlay 1)
      alac.go             empaquetar el audio en ALAC «sin comprimir» (lo que pide AirPlay 1)
      prueba.go           el ding-dong de prueba
      transmision.go      la música de la app sonando en el aparato (colchón + órdenes comunes)
    metadatos/            leer y escribir etiquetas: ID3v2.3 en MP3, Vorbis en FLAC, preparar portadas (no depende de Wails ni de la base; ver «Editar metadatos»)
      buscar.go           autocompletar: MusicBrainz, emparejar pistas, portada de Cover Art Archive
      aplicar.go          arreglo automático: ¿la propuesta es segura? y aplicarla a las etiquetas
      letra.go            leer y escribir la letra dentro del archivo (USLT en MP3, LYRICS en FLAC)
      lrclib.go           buscar letras (sincronizadas) en LRCLIB
      portadas_grandes.go buscar la portada original en grande (MusicBrainz/Cover Art y Apple Music)
      agrandar.go         agrandar una portada x4 con IA en el PC (Real-ESRGAN, se descarga solo)
      huella.go           huella acústica (fpcalc) y AcoustID
    acordes/              qué acordes suenan en una canción y cuándo (no depende de nada; ver «Cancionero»)
    traducir/deepl.go     traducir letras con DeepL (no depende de nada)
    sinvoz/sinvoz.go      descargar ONNX Runtime Web + modelo HTDemucs (SHA-256) y guardar la pista sin voz en FLAC
    remoto/remoto.go      la página para el iPhone/iPad en la red de la casa (no depende de Wails; ver «Remoto»)
    musica/servicio.go    conecta la biblioteca con la interfaz (métodos, eventos, /medios)
    musica/arreglo.go     arreglo automático de metadatos en segundo plano (ArreglarDisco)
    musica/letras.go      letras automáticas en segundo plano (BuscarLetraDe)
    musica/completar.go   datos del disco a las canciones que no los tienen; valores usados; guardar letra
    musica/acordes.go     acordes desde el audio en segundo plano (AcordesDe)
    musica/cancionero.go  lo que llama Ensayo › Cancionero
    musica/tablaturas.go  lo que llama Ensayo › Tablaturas
    musica/portadas.go    mejorar portadas chicas en segundo plano (MejorarPortadaDe)
  frontend/               la interfaz (va metida dentro del .exe)
    index.html            esqueleto: barra lateral + página + barra de reproducción
    css/paleta.css        colores de la identidad, claro y oscuro (la misma de las maquetas)
    css/app.css           estilos de la barra lateral, banners, paneles
    css/cancionero.css    el Cancionero y su modo escenario
    css/tablaturas.css    las Tablaturas (la lista y la cabecera son las del Cancionero)
    css/fuentes.css       IBM Plex Sans/Mono y Bricolage Grotesque, guardadas en fuentes/
    js/app.js             arranque: lee la dirección y dibuja la página
    js/areas.js           las 4 áreas y sus secciones  ← aquí se agregan secciones nuevas
    js/barra-lateral.js   desplegables de cada área
    js/separar-voz.js     quitar la voz con IA (descarga, decodifica, guarda la pista sin voz)
    js/separar-voz-trabajo.js  el Web Worker que corre el modelo (WebGPU)
    js/vendor/demucs/     demucs-web (MIT), recortado para calcular solo la voz
    js/vendor/alphatab/   alphaTab 1.9.0 (MPL-2.0), sin cambios: solo lee archivos de Guitar Pro
    js/coleccion/preparar-karaoke.js  opción de menú «Preparar para karaoke»
    js/karaoke.js         la pantalla Karaoke (letra grande, quitar voz, desfase)
    js/actualizador.js    indicador de versión (verde «Actualizado» / ámbar «Actualizar a…»)
    js/rutas.js           direcciones tipo #/musica/coleccion
    js/modo.js            claro / oscuro / como Windows
    js/go.js              puente para llamar a Go
    js/package.json       permite correr las pruebas de JavaScript con node --test
    js/motor-audio/       todo lo que suena (ver «Cómo suena la música»)
      cola.js             la cola: siguiente, anterior, aleatorio, repetir… (sin audio: se prueba sola)
      cola.test.js        pruebas de la cola
      motor.js            Web Audio: dos reproductores, precarga y volumen
      captura.js          toma el sonido final para mandarlo a un parlante AirPlay (AudioWorklet)
      reproductor.js      une cola + motor; escuchas, teclas multimedia, recordar ajustes
      continuar.js        «Seguir sonando»: qué disco poner cuando se acaba la cola (con pruebas)
    js/remoto-puente.js   publica el estado para el teléfono y ejecuta sus órdenes (ver «Remoto»)
    js/barra-reproduccion.js  la barra de abajo y el panel de la cola (botón ↑): pestañas Cola e Historial
    js/tono.js            color vivo de la portada que suena (tiñe la barra o toda la app; Ajustes)
    js/estrellas.js       calificar con 1 a 5 estrellas (tablas y barra de reproducción)
    js/favoritos.js       el corazón: marcar canciones como favoritas (barra, tablas, cola, menús)
    js/marcas.js          las marcas: etiquetitas junto al título y el menú «Marcas…»
    js/teclado/           manejar toda la app con el teclado (ver «Teclado»)
      atajos.js           qué hace cada tecla
      ayuda.js            la ventanita de F1 con la lista de atajos
      foco.js             mover el foco con las flechas y no perderlo al redibujar
      geometria.js        cuál es el elemento más cercano hacia un lado (con pruebas)
    js/orden-columnas.js  encabezados que ordenan con 3 toques (verde ↑, rojo ↓, original)
    js/coleccion/         piezas de Colección › Discos (ver «La Colección»)
      cover-flow.js       el carrusel 3D
      ordenes.js          las 9 formas de ordenar
      filtros.js          filtros, valores y accesos rápidos fijados
      canciones.js        tablas de canciones: la de un disco y la «Por canción» (varios discos)
      listas.js           la pestaña Listas (panel de listas, lista abierta, arrastrar para ordenar)
      agregar-a-lista.js  «Agregar a Pendientes» y «Agregar a lista…» de los menús de clic derecho
      editor-reglas.js    crear y editar listas inteligentes (con vista previa)
      coleccion.test.js   pruebas de órdenes y filtros
      metadatos.js        lógica del editor de metadatos (qué falta, valores comunes, contar cambios, capas de la revisión, discos por arreglar; con pruebas)
    remoto/               la página del teléfono: index.html, remoto.js, remoto.css, íconos y manifest
    js/mascota/           Maqui, Mamerta y Bodoca: bailes, avisos, menú y las reglas de su vida (ver «Mascota»)
    js/videojuegos/       lo que calculan Catálogo, Físicos y Vitrina, sin pantalla, y sus ventanitas (con pruebas; ver «Videojuegos»)
    js/novedades/         qué cambió en cada versión, la ventana al actualizar y el registro de Ajustes
    js/paginas/           una página por archivo (coleccion.js arma la Colección, inicio-area.js el inicio de cada área, sonido.js el ecualizador, metadatos.js el editor de metadatos)
  build/windows/          ícono (chucao) y manifiesto del .exe (la versión la pone herramientas/poner_version.py)
  iphone/                 la app propia de iPhone (Swift + página; ver iphone/README.md)
  descarga/version.json   la última versión publicada (lo escribe el flujo «Publicar»; no tocar a mano)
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
- `juegos.db`: la base de Videojuegos, aparte de la de Música (ver «Videojuegos»).
- `juegos/`: sus portadas y las listas que se bajan. Si se borra, la app las pide de nuevo.
- `errores.log`: registro de errores. Cada línea dice cuándo, en qué versión, de dónde vino
  (`go`, `wails`, `interfaz`, `caída`) y el mensaje. Si el reproductor salta una canción porque no pudo leerla, también queda aquí («canción saltada»). En **Ajustes › Registro de errores** se ven los
  últimos, se abre el archivo («Mostrar archivo») y se vacía. Pasado 1 MB se renombra a `errores.anterior.log`.

- `version-vista.txt`: la última versión cuyas novedades se vieron.

Borrar esa carpeta deja la app como nueva (tus archivos de música no se tocan nunca).

## La base de datos

| Tabla | Guarda |
| --- | --- |
| `carpetas` | Cada carpeta de música: número de serie de la unidad + ruta dentro de ella. |
| `artistas` | Nombre y nombre para ordenar («Prisioneros, Los»). |
| `discos` | Título, artista, año, género, portada y su color promedio. |
| `canciones` | Ruta (relativa a su carpeta), título, pista, duración, tamaño y fecha del archivo, escuchas, calificación, si tiene letra o acordes. |
| `escuchas` | Cada vez que se escuchó una canción (servirá al Descubridor). |
| `listas` | Nombre y tipo de cada lista: `manual`, `pendientes` (una sola, fija) o `inteligente` (con reglas). |
| `ajustes` | Ajustes guardados en la base (clave → valor): la carpeta de entrada y su destino, y el estado de la mascota. |
| `lista_canciones` | Qué canciones tiene cada lista y en qué posición (una canción no se repite en la misma lista). |

Para cambiar la estructura **no se edita** la migración 1 de `bd.go`: se agrega una nueva al final de la lista.
Así la base de quien ya usa la app se actualiza sola.

## Cómo se leen las carpetas

1. Se recorre la carpeta y se compara cada archivo con la base por **tamaño y fecha**. Si no cambió, no se abre.
2. Los archivos nuevos o cambiados se abren en paralelo (uno por núcleo del procesador).
3. Todo se guarda de una vez (una transacción): si algo falla, no queda nada a medias.
4. Lo que ya no está se borra de la base, **salvo** que la unidad esté desconectada: entonces se conserva.
   Antes de borrar, se revisa si en realidad **se movió o se renombró**: si en esa misma lectura apareció
   una canción nueva con el mismo título y tamaño, hereda sus escuchas, calificación, fecha de agregada
   y su lugar en las listas (`rescatar` en `escaner.go`).

Con 1.500 MP3 de prueba (150 discos con portada): primera lectura 1,6 s; las siguientes, 5 ms.
Para medir con tu música: `MARTIN_CARPETA_PRUEBA="D:\Música" go test -run Velocidad -v ./internal/biblioteca/`

Mientras la app está abierta, el vigilante relee 3 s después del último cambio en una carpeta
y revisa cada 20 s si se conectó una unidad que faltaba.

## Cómo suena la música

```
Colección / barra ──► reproductor.js ──► cola.js    (qué canción toca)
                                    └──► motor.js   (cómo suena)
motor.js:  <audio> A ─┐
                      ├─► entrada ─► preamplificador ─► ecualizador (10 filtros) ─► volumen ─► salida elegida
           <audio> B ─┘
```

- Mientras una canción suena, el otro `<audio>` ya carga la siguiente; al terminar se
  intercambian, así el salto es casi inmediato.
- El audio lo entrega Go en `/medios/audio/<id>` (con soporte para adelantar).
  En Linux, WebKitGTK no puede leer audio desde la dirección `wails://` (error conocido de
  WebKit, bug 146351): ahí el archivo se baja entero a memoria antes de sonar. En Windows no hace falta.
- **Escuchas:** se cuenta una cuando se oyó más de la mitad de la canción. Adelantar con la
  barra no suma; repetir una canción sí cuenta otra vez.
- **Teclas multimedia** del teclado y el recuadro de Windows usan `navigator.mediaSession`.
- Volumen, aleatorio y repetir se recuerdan entre sesiones (`localStorage`).
- Atajos: ver «Teclado».
- «Anterior» vuelve al inicio de la canción si ya pasaron 3 s; si no, va a la de antes.
- Si un archivo no se puede leer (USB desconectado), se salta; si fallan 5 seguidas, se detiene.

## Sonido

Botón con deslizadores en la barra de reproducción → `#/musica/sonido` (vuelve a pulsarlo o «Cerrar sonido»).

```
motor-audio/ecualizador.js   lógica pura: bandas, presets, «automática por género» (con pruebas)
motor-audio/sonido.js        estado guardado (localStorage «sonido.eq») + salidas de audio
motor-audio/transiciones.js  lógica pura: crossfade y «sin pausas» (con pruebas)
motor-audio/nivelacion.js    lógica pura: qué ganancia usar en cada canción (con pruebas)
paginas/sonido.js            la página
```

- **Ecualizador de 10 bandas** (32 Hz … 16 kHz, ±12 dB): `BiquadFilter` del navegador; la primera es
  «lowshelf», la última «highshelf», el resto «peaking». Los cambios se aplican suavizados
  (`setTargetAtTime`) para que no suenen clics.
- **Automática por género:** el género del disco elige un preset (tabla de palabras en
  `presetParaGenero`: «rock», «metal», «punk» → Rock; «folk», «acoustic» → Acústico…). Si mueves una
  banda en este modo, se guarda **tu ajuste para ese género** y se usa la próxima vez que suene ese género.
- Presets: Plano, Acústico, Rock, Voz, Graves, Noche + los tuyos («Guardar como preset»; la × los borra).
- **Guardar para… esta canción / este disco / este artista:** la curva que suena se guarda en
  `porCancion` / `porDisco` / `porArtista` y se aplica sola cada vez que suena, en cualquier modo.
  Prioridad: canción > disco > artista > género (automática) > preset. Mover una banda mientras suena
  un ajuste guardado corrige ese ajuste; «Restablecer» lo quita.
- **Preamplificador:** baja todo antes del ecualizador para que subir bandas no sature. Doble clic = valor sugerido.
- **Salida de audio:** elige dónde suena *solo la app*, sin tocar Windows (`AudioContext.setSinkId`).
  WebView2 solo entrega los nombres de los aparatos si la página tiene permiso de micrófono, por eso
  `main.go` lo concede (la app nunca graba: se abre y se cierra al instante solo para leer los nombres).
  Si el aparato elegido se desconecta, vuelve a «La de Windows» con un aviso. En Linux (WebKitGTK) no
  existe `setSinkId` y la lista no se muestra.
- **Transiciones** (`transiciones.js` decide, `motor.js` ejecuta):
  - *Crossfade* (0–12 s, 0 = apagado): la siguiente empieza N segundos antes del final; cada
    `<audio>` tiene su propia ganancia y una baja mientras la otra sube con curvas de «igual
    potencia» (seno/coseno), para que el volumen no haga un bache al medio. Nunca dura más de un
    tercio de la canción.
  - *Sin pausas en el mismo disco*: si la siguiente es la pista que sigue del mismo disco (también
    del último tema del CD 1 al primero del CD 2), se empalman con un solape de 60 ms en vez de
    fundido, para discos en vivo o conceptuales. Tiene prioridad sobre el crossfade.
  - Cómo se lanza: `timeupdate` llega ~4 veces por segundo; cuando falta poco se programa un
    temporizador para el momento exacto. Pausar, adelantar o elegir otra canción corta el cruce.
  - Se guarda en `localStorage` «sonido.transicion».
  - *Seguir con otro disco al terminar* («Seguir sonando», de fábrica encendido; `localStorage`
    «rep.continuar»): cuando empieza la última canción de la cola, `reproductor.js` pide los discos y
    `continuar.js` elige uno: mismo género que lo que sonaba pero de otro artista; si no hay, mismo
    género; si no, cualquiera. Nunca uno que ya esté en la cola ni de los últimos 30 que agregó solo.
    Se agrega *antes* de que termine la canción para que el paso tenga precarga y crossfade como
    cualquier otro. Con «Repetir» encendido no hace nada (la cola nunca se acaba).
- **Nivelación de volumen** (ReplayGain 2.0): todas las canciones a −18 LUFS.
  - Go (`biblioteca/nivelacion.go`): si el archivo trae etiquetas `REPLAYGAIN_*` (foobar2000,
    Picard, mp3gain…) se usan al leer la carpeta. Si no, `AnalizarVolumen` mide la canción en
    segundo plano, una sola vez, con la mitad de los núcleos (evento `musica:volumen` con el avance).
  - La medida (`biblioteca/sonoridad.go`) sigue la norma EBU R128 / BS.1770: filtro «K», bloques de
    400 ms, puertas de −70 LUFS y −10 LU. Decodifica en Go: MP3 con `hajimehoshi/go-mp3`, FLAC con
    `mewkiz/flac` (m4a/ogg quedan sin medir). Las pruebas la comparan con FFmpeg (diferencia < 0,2 LU).
    Un MP3 mono se mide con un solo canal (go-mp3 lo entrega duplicado).
  - Ganancia del disco: promedio de energía de sus canciones pesado por duración.
  - Modos (`nivelacion.js`): Automática (disco si la anterior o la siguiente son del mismo disco;
    si no, canción), Por canción, Por disco, Apagada. Una canción suave nunca se sube más de lo que
    permite su pico. Las que aún no se miden suenan con −7 dB para no saltar de volumen.
  - En el motor, cada `<audio>` tiene su propio nodo «nivel» antes del de los fundidos.
  - Base: migración 4 (`ganancia_pista`, `ganancia_disco`, `pico`, `sonoridad`, `analisis`).
- **Modo FLAC** (`biblioteca/flac.go`): si una canción está en MP3 y en FLAC (mismo artista, mismo
  título sin importar mayúsculas ni espacios, duración a 2 s o menos), la Colección la muestra **una
  sola vez**: la fila del MP3 (guarda escuchas, estrellas y listas) con la marca «FLAC», y el FLAC
  queda oculto (`oculta = 1`; el MP3 apunta a él con `flac_id`, migración 5). Se recalcula al final de
  cada lectura; si se borra el MP3, el FLAC vuelve a verse. El formato se elige **canción por
  canción** (de fábrica, MP3): el botón «FLAC» de la barra de reproducción o el switch «Modo FLAC» de
  Sonido cambian la que suena sin perder el punto, y se recuerda para la próxima vez
  (`localStorage` «sonido.flac.canciones»). Si la canción no tiene versión FLAC, el switch queda
  desactivado y la barra no muestra el botón.

## La Colección

- **Cover Flow 3D clásico:** escenario negro, la portada del centro de frente y las demás
  inclinadas 72° a los lados, con reflejo. Solo se dibujan las 25 portadas cercanas al centro,
  así anda igual con 100 o 2.000 discos.
  Se mueve con clic, flechas ← →, Inicio/Fin, Re Pág/Av Pág (5 discos), rueda, arrastre y la barra de abajo.
  Clic (o Enter) en la portada del centro abre «Ver canciones».
- **Ordenar:** artista (sin «Los/The»), título, año ↑/↓, agregados, más escuchados, calificación,
  género y al azar. Al cambiar el orden, el disco del centro se mantiene. Se recuerda.
- **Filtros:** Artista, Año, Década, Género, Calificación y las listas rápidas (agregados en los
  últimos 30 días, top 50 más escuchados, metadatos incompletos = sin año, género o portada).
  Se pueden fijar hasta 3 como accesos rápidos (chincheta en el menú); por defecto Artista, Año y Género.
- **Buscador:** busca en título del disco, artista y títulos de canciones (en Go, con SQL).
- Con filtro o búsqueda, el Cover Flow pasa a **lista con portada**; clic en un disco despliega sus canciones.
- **Ver canciones:** columnas #, Canción, Letra, Acordes, Escuchas, Dur.; Letra y Acordes tenues si faltan.
- **Por disco / Por canción:** en la lista filtrada se elige ver discos (con sus canciones desplegables)
  o todas las canciones juntas. Con búsqueda, «Por canción» muestra solo las que coinciden.

## El inicio de Música

- **Banner:** saludo, «Seguir escuchando», «Aleatorio», tres cifras y un **abanico de portadas** a la
  derecha, como un Cover Flow en miniatura (elegido por Martin en la v0.4): hasta 7 discos entre los
  escuchados y los agregados hace poco, el más reciente al centro y los demás alternando a cada lado,
  con reflejo. Clic en una portada abre el disco. En ventanas angostas quedan 3 portadas, y en muy
  angostas ninguna.

Se abre al entrar a Música (o al pulsar su nombre en la barra lateral). Los datos salen de una sola
llamada, `musica.Servicio.Inicio` (`internal/biblioteca/inicio.go`):

- **Banner:** saludo según la hora y, si un artista sonó 3 veces o más en 7 días, «Esta semana sonó mucho …».
  «Seguir escuchando» retoma el disco de la última canción escuchada, desde la siguiente.
  Desde la 0.11.23 hace lo mismo el botón de reproducir si la cola está vacía, en cualquier área (`retomar`, en `reproductor.js`), y también
  Espacio, las teclas multimedia, la barra de tareas y el teléfono. Si nunca se ha escuchado nada, pone una canción al azar.
  Cifras: canciones, discos y tiempo escuchado esta semana (suma de la duración de cada escucha), más el
  ensayo de la semana y la racha (ver «Tiempo de ensayo»); un clic en esas dos abre Ensayo.
- **Escuchado últimamente:** los 8 últimos discos que sonaron, con «hace 5 h», «ayer»…
- **Agregados recientemente:** los 8 discos más nuevos.
- **Lo más escuchado** (0.11.14, `coleccion/lo-mas-escuchado.js`): 5 canciones, 5 artistas y 5 discos por mes, semestre o año de calendario
  (`coleccion/periodos.js` calcula las fechas y `LoMasEscuchado`, en `mas_escuchado.go`, cuenta). Los empates los gana lo más reciente. El artista
  es el de la canción; «Sin disco» y «Artista desconocido» no compiten. Si el período actual aún no tiene nada, se ve el anterior.
- **El recital** (0.11.25, `js/presentacion/`): «Ver mi semestre» y «Ver mi 2026», en ese bloque. `Presentacion`, en `presentacion.go`, da los datos;
  `guion.js` decide las pantallas y el baile de cada una (lo que sonó una sola vez no da para un número uno); `recital.js` las muestra, con las
  medidas en `--u`; `afiche.js` dibuja el afiche en un lienzo; `GuardarAfiche` lo escribe, y compartir (panel de
  Windows) y copiar los hace la ventana, solo si el equipo puede. La canción suena con `tocarMuestra`, así que no cuenta
  como escucha. El aviso de la mascota es la fuente `resumen` (`fuentes.js`).
- **Las más ensayadas:** debajo, 5 canciones del Cancionero con más ensayo en 30 días; un clic la abre.

En la barra lateral, un clic en «Música» desde cualquier sección lleva directo a este inicio
(sin contraer la lista); estando ya en el inicio, el clic la contrae.

Clic en una portada abre el disco en la Colección; el ▶ que aparece al pasar el mouse lo hace sonar.
Clic derecho: reproducir, a continuación, al final de la cola o ver el disco.

- **Dibujo de fondo del banner** (`FONDO_MUSICA` en `paginas/inicio-area.js`, como en las maquetas): un
  vinilo con surcos detrás del abanico, barras de ecualizador y corcheas sueltas, todo en el color del
  texto del banner al 14 % (`.banner-fondo` en app.css). Es un SVG que se ajusta a la altura del banner.

## Salidas (parlantes de la red)

En Sonido › Salida de audio, «Buscar parlantes» lista los aparatos de la red: AirPlay (HomePod
mini, AirPort, Apple TV…), Google Cast (Chromecast, parlantes Nest, TV con Google TV) y DLNA
(radios WiFi, equipos de música, muchas TV). Clic en uno y la música pasa a sonar ahí; clic en «La de Windows» la devuelve
al PC. La app recuerda el parlante elegido y se reconecta al abrir (si cambió de IP, lo busca por su
nombre). Si la conexión se corta, vuelve sola a la salida de Windows y avisa.

El camino del sonido con un parlante elegido:

```
<audio> → nivelación → crossfade → ecualizador → volumen (al 100 %)
   → captura.js (AudioWorklet: trozos de 0,1 s, 16 bits)
   → POST /medios/salida → Go: colchón (0,3 s a 1 s) → RTP → parlante
```

Así el ecualizador, el crossfade y la nivelación siguen funcionando, porque se aplican antes de
mandar. El volumen de la app mueve el volumen del parlante. AirPlay suena con retraso (colchón contra
cortes del WiFi): al pausar, adelantar o cambiar de canción se le manda un FLUSH para que bote lo
guardado y se note al tiro.

**Retraso** (aparece bajo el parlante elegido): Normal 1,5 s (como pyatv), Corto 0,75 s (de
fábrica) o Mínimo 0,35 s. Es lo que tarda en oírse un adelanto o un cambio de canción; menos
retraso aguanta menos cortes del WiFi. Si el parlante exige un mínimo (cabecera Audio-Latency),
se respeta. A eso se suman ~0,3 s fijos: trozos de 0,05 s de la captura, colchón de 0,15 s en Go
y 0,1 s de adelanto del envío. El AudioContext trabaja a 44,1 kHz, la frecuencia
de AirPlay.

**Google Cast y DLNA** funcionan al revés que AirPlay: la app abre un pequeño servidor en la red
(flujo.go) y el aparato viene a buscar la música, en vivo, como WAV (o L16 si la radio solo acepta
eso). La primera vez, **Windows pregunta si Martín.exe puede usar la red: hay que permitirlo en
redes privadas**, o el aparato no podrá entrar. Estos aparatos deciden su propio colchón (por eso
no muestran «Retraso»), así que los tiempos se cuidan con órdenes:

- Pausar: se le dice al aparato que pause (Cast PAUSE, DLNA Pause) y el flujo deja de mandar; al
  reanudar sigue justo donde quedó, sin perder lo que tenía guardado.
- Adelantar o elegir otra canción: se vuelve a cargar el flujo, así bota lo guardado.
- Cuando una canción termina sola no se bota nada (en ningún aparato): su final se oye completo.

Cast se habla en su protocolo propio (CASTV2: TLS al puerto 8009 con mensajes protobuf que llevan
JSON) y usa el reproductor de Google (Default Media Receiver). DLNA se busca con SSDP, se lee qué
formatos acepta (GetProtocolInfo) y se le dan órdenes SOAP (SetAVTransportURI, Play, Pause,
SetVolume).

Para que la transmisión no se corte:

- Cada 25 s se le manda al parlante un «sigo aquí» (POST /feedback, como hace pyatv).
- Ninguna pregunta al parlante espera más de 6 s; si no contesta, la app intenta reconectar una vez
  y, si no puede, vuelve a la salida de Windows y avisa.
- Cada segundo se revisa que el AudioContext siga corriendo (Windows puede suspenderlo, por
  ejemplo al abrir el micrófono) y se reanuda.
- Los nombres de las salidas del PC se guardan; el micrófono (que el navegador exige para darlos)
  se abre como mucho una vez por sesión y nunca mientras suena por AirPlay.

Cómo funciona (todo en Go, `internal/salidas`):

1. **Buscar**: los parlantes AirPlay se anuncian por mDNS como `_raop._tcp` (librería
   grandcat/zeroconf, solo IPv4). El nombre viene como `MAC@Nombre`; se limpia. El modelo
   (`am=AudioAccessory5,1` = HomePod mini) dice qué aparato es.
2. **Conectar** (RTSP, parecido a HTTP): OPTIONS → ANNOUNCE (describe el audio: ALAC, 44,1 kHz,
   16 bit, estéreo) → SETUP (el parlante responde a qué puerto UDP mandar) → RECORD → volumen.
3. **Mandar audio**: paquetes RTP de 352 cuadros en ALAC «sin comprimir» (una cabecera de 23 bits
   y las muestras tal cual), a ritmo real. Cada segundo va un paquete de sincronía; si el parlante
   pide reenviar un paquete perdido, se le reenvía.
4. **La hora**: el HomePod pregunta la hora por UDP *durante* el SETUP; si nadie responde, rechaza
   la conexión (error 520). Por eso el que responde la hora arranca antes del SETUP.
5. **Cerrar**: TEARDOWN.

Se probó contra shairport-sync (un receptor AirPlay para Linux); el HomePod real lo prueba Martin.

## Remoto (iPhone/iPad)

Ajustes › «Control desde el iPhone o el iPad». Al encenderlo, la app abre un servidor en la red de la
casa (puerto **47810**) y muestra un código QR con la dirección `http://<ip del PC>:47810/<clave>/`.
En el iPhone: escanear el QR con la cámara → Safari › Compartir › «Agregar a inicio». Queda un ícono
del chucao que abre la página a pantalla completa, como una app.

```
internal/remoto/remoto.go     el servidor: página, estado en vivo, órdenes, portadas (no depende de Wails)
frontend/remoto/              la página del teléfono (usa paleta.css, fuentes e iconos.js de la app)
frontend/js/remoto-puente.js  en la app de escritorio: manda el estado y ejecuta las órdenes
```

- **Clave**: 18 letras al azar en la dirección (se guarda en `remoto.json`). Sin ella, el servidor
  responde «no existe»; «Nueva clave» deja afuera a los teléfonos que ya la tenían. Solo se sirven
  los archivos de la lista `permitido` (nada de la base de datos ni del resto de la interfaz).
- **Estado en vivo** (`/<clave>/estado`, Server-Sent Events): una conexión que queda abierta y por
  la que el PC manda cada cambio. La app de escritorio publica solo si hay teléfonos mirando
  (`PublicarRemoto` responde si hay alguien), así no gasta nada cuando no se usa. Entre un aviso y
  otro, el teléfono calcula el tiempo él mismo para que la barra avance suave.
- **Órdenes** (`POST /<clave>/orden`, `{accion, valor}`): alternar, siguiente, anterior, volumen,
  buscar, adelantar, irA, aleatorio, repetir… Go las reenvía a la interfaz con el evento `musica:remoto` y
  `remoto-puente.js` las ejecuta como si fueran clics.
- **Lecturas** (`GET /<clave>/leer/<qué>[/<número>]`) y **cambios con respuesta** (`POST
  /<clave>/hacer/<acción>`): ver «Remoto al día», más abajo.
- **Dónde suena** (botón con el nombre de la salida, arriba): la orden `salidas` hace que la app lea
  sus salidas y busque aparatos en la red (AirPlay, Cast, DLNA, unos segundos); la lista va en el
  estado (`salidas`, `buscando`) y la orden `salida` con su id (`pc:N` o `red:N`) la cambia.
- **Escuchar en el teléfono** («Dónde suena» › Este iPhone/iPad, `frontend/remoto/local.js`): el
  teléfono pasa a tener su propio reproductor, un `<audio>` que pide los archivos a
  `/<clave>/audio/<id>` (con `ServeFile`, que responde los pedidos por partes con los que Safari adelanta)
  y la misma cola de la app (`cola.js`). Al elegirlo se lleva la canción, la cola y el punto donde iba el
  PC, y el PC se pausa (orden `pausar`). Los botones de la pantalla bloqueada y del Centro de control
  vienen de Media Session. Las escuchas se anotan en el PC (orden `escucha`, al pasar la mitad) y
  «Seguir con otro disco» también corre aquí (`continuar.js`). La cola se guarda en el teléfono
  (`localStorage` «remoto.local»): si iOS cierra la página, vuelve al mismo punto en pausa. El volumen
  es el de los botones del teléfono (iOS no deja cambiarlo desde la página). Al elegir otra salida, el
  teléfono deja de sonar.
  La música suena en un solo lugar: si el teléfono empieza a sonar con el PC sonando, el PC se
  pausa; si el PC empieza a sonar (play allá), el teléfono se detiene y vuelve a ser control remoto.
  Cómo se sabe: el PC cuenta cuántas veces empezó a sonar (`vecesSono` en el estado) y el teléfono
  guarda ese número cuando empieza a sonar él; si después sube y el PC está sonando, se detiene. Como
  iOS corta la conexión en vivo con la pantalla bloqueada, mientras suena el teléfono además pregunta
  cada 4 s por `/<clave>/ahora` (el último estado, de una vez). El play de la pantalla bloqueada o
  del Centro de control también pausa el PC (evento `play` del `<audio>`).
- Windows pregunta la primera vez si permite a Martín.exe usar la red: hay que aceptar «redes privadas».

### Remoto al día (0.8.9)

El teléfono tiene cuatro pestañas, con los mismos nombres de la app: **Sonando | Colección | Descubridor |
Ensayo**. La página se partió en un archivo por pantalla:

| `frontend/remoto/` | Qué hace |
|---|---|
| `remoto.js` | La conexión, Sonando (con la letra), las pestañas y «Dónde suena» |
| `comun.js` | Lo que usan todas: avisos, hojas (menús desde abajo), corazón, estrellas y el menú «⋯» |
| `coleccion.js` | Discos, listas y el **detalle**: una sola pantalla para un disco, una lista o una mezcla |
| `descubridor.js` | El Descubridor |
| `afinador.js`, `metronomo.js` | Ensayo, sobre `js/ensayo/` (lo mismo que usa el escritorio) |
| `local.js` | El reproductor propio del teléfono |

**Tres caminos entre el teléfono y el PC**, según lo que haga falta:

1. `leer/…`: Go lee la biblioteca y responde. Para una lectura nueva basta una línea en `Leer`
   (`internal/musica/remoto.go`).
2. `hacer/…`: un cambio cuya respuesta le sirve al teléfono (cuántas canciones entraron a la lista). También
   en `internal/musica/remoto.go`, y pasa por los métodos de `Servicio`, que avisan a las páginas abiertas del PC.
3. `orden`: lo que hace la app de escritorio como si fuera un clic (`remoto-puente.js`). El corazón y las
   estrellas van por aquí para que la barra y las tablas del PC se repinten al instante.

- **Reproducir** manda solo los ids (`{canciones, inicio, alAzar}`) y el PC busca las canciones enteras.
  Si suena en el teléfono, `local.js` usa las que ya tiene.
- **El corazón cambia al tocarlo**, sin esperar al PC; a los 3 segundos vuelve a mandar lo que diga el PC.
- **Descubridor**: el teléfono muestra lo mismo que el PC ese día (el estado trae la `vuelta` de
  «Actualizar»). Las muestras suenan donde suena la música y se callan al salir de la pestaña.
- **Letra**: ocupa el lugar de la portada; tocar una línea salta a ese momento.
- **Al actualizar la app**, la página del teléfono se recarga sola: el estado trae la versión.
- **Metrónomo**: suena en el teléfono. iOS solo deja sonar un `<audio>` que se tocó dentro de un toque del
  dedo, y el metrónomo estrena uno en cada cambio de tempo; por eso hay cuatro que se «desbloquean» con el
  primer Iniciar y se turnan (`pedirElemento` y `devolverElemento` de `Metronomo`). El volumen es el de los
  botones del teléfono.
- **Afinador**: de oído (cada cuerda suena), con las plantillas propias del PC, que llegan con el estado. Para
  usar el micrófono, «Con micrófono» abre su página propia (abajo).
- **Arreglado**: al cerrar la app, el Remoto quedaba apagado también para la próxima vez. Ahora `Cerrar`
  deja de atender sin tocar lo elegido en Ajustes.

### El Afinador en su página propia

Safari solo entrega el micrófono en páginas https, y el Remoto va por http dentro de la casa. Por eso el
Afinador con micrófono vive en <https://drazercode.github.io/Mart-n.exe/afinador/> (GitHub Pages). Funciona con el
PC apagado y se puede agregar a la pantalla de inicio.

- Es el mismo `frontend/remoto/afinador.js`: donde hay micrófono muestra Automático | Manual; donde no, el botón
  «Con micrófono», que lleva a la página.
- `web/afinador/` tiene solo la portada (`index.html`) y el arranque (`pagina.js`).
  `herramientas/armar_afinador.py` le suma los archivos de `frontend/` que usa (sigue los `import`, sin lista a mano), y
  `.github/workflows/afinador.yml` la publica cuando cambian en `main`.
- **Privacidad**: la página es pública, pero no lleva nada de la colección ni habla con el PC. El sonido se
  analiza en el teléfono. Las plantillas viajan en la dirección después del `#`, que el navegador no manda al servidor.
- **Activarla** (una vez): en GitHub, Settings › Pages › Source: «GitHub Actions».

## Historial

En el panel de la cola (botón ↑ de la barra de reproducción), la pestaña **Historial** muestra las
últimas 100 canciones escuchadas, agrupadas por día (Hoy, Ayer, fecha) y con la hora. Cuenta como
escuchada la que sonó más de la mitad (la misma regla de las escuchas). Clic: suena de nuevo; clic
derecho: a continuación, al final de la cola o ver el disco. Sale de `musica.Servicio.Historial`.

## Listas

Colección › **Listas** (o `#/musica/coleccion/listas`). A la izquierda las listas, a la derecha la
elegida: mosaico con hasta 4 portadas, Reproducir, aleatorio, a continuación, al final, renombrar y borrar.

- **Agregar**: clic derecho sobre cualquier canción o disco (Colección, inicio, cola, historial) →
  «Agregar a Pendientes» o «Agregar a lista…» (segundo menú con «Nueva lista…» y las listas; ✓ si ya está).
  Las repetidas se saltan.
- **Guardar la cola como lista**: botón en el panel de la cola.
- **Reordenar**: arrastrar el asa ⠿ que aparece al pasar el mouse por el número. Solo con el orden
  original: si hay una columna ordenada, el asa se oculta. Se hace con el puntero (no con el arrastre
  del sistema) para que funcione igual en Windows y Linux.
- **Favoritas** y **Pendientes por escuchar** son listas fijas y van primero.
- **Pendientes por escuchar**: lista fija (no se renombra ni borra). Cuando una canción suya se escucha
  casi entera (90 %, sin contar lo adelantado), sale sola (`reproductor.alTerminar` → `QuitarDePendientes`).
- Go avisa con el evento `musica:listas` cuando una lista cambia, y la pestaña se redibuja.
- Las ventanitas para escribir un nombre o confirmar están en `aviso.js` (`pedirTexto`, `preguntar`).

### Estrellas

Columna **Estrellas** en todas las tablas de canciones y bajo el nombre en la barra de reproducción.
Un clic en la estrella 4 deja 4; un clic en la estrella que ya tiene, la borra. Se guarda en
`canciones.calificacion` (`Calificar`) y todas las tablas abiertas se enteran por el evento
`calificada` de `window`.

### Favoritas (0.8.7)

El corazón está en la barra de reproducción, en todas las tablas de canciones, en la cola, en el historial,
en «Lo más escuchado» y en los menús de clic derecho (ahí también sirve para un disco entero). Marcarlo
pone la canción al instante en la lista fija **Favoritas**; desmarcarlo la saca.

- **No hay una columna «favorita»**: ser favorita es estar en esa lista (`favoritas.go`, migración 11).
  Así el dato vive en un solo lugar y hereda lo que ya hacían las listas, como sobrevivir a que el
  archivo se mueva. `Cancion.Favorita` se calcula al consultar.
- La última marcada queda arriba: toma la posición más baja menos uno. Se puede arrastrar u ordenar por columna.
- Es independiente de las estrellas: ellas califican, el corazón guarda.
- En la interfaz, `favoritos.js` atiende todos los corazones con un solo oyente y recuerda lo marcado
  en la sesión, porque la cola y las tablas guardan copias de cada canción.
- En el Descubridor, el botón de guardar de un disco **tuyo** queda marcado mientras alguna de sus
  canciones siga en Pendientes; pulsarlo de nuevo las saca (`alternarPendiente` en `paginas/descubridor.js`).

### Marcas (0.10.16)

Palabras propias para agrupar canciones, como «Anime» o «En vivo». Una canción puede tener varias.

- **Marcar**: clic derecho en una canción, un disco o una mezcla → «Marcas…». El ✓ dice que la tienen todas, y
  elegirla se la quita; «3 de 12» dice que la tienen algunas, y elegirla completa las que faltan.
- **Una marca es una lista** de tipo `marca` (`marcas.go`), igual que Favoritas es la de tipo `favoritas`. Hereda lo
  de las listas (reordenar, sobrevivir a que el archivo se mueva, pasar del FLAC al MP3, verse en el teléfono) y no
  hizo falta una migración. No se escribe nada en los archivos de música.
- **Dónde se ven**: en su grupo de Colección › Listas, junto al título en las tablas, y en Filtros › Marca. El
  filtro muestra los discos con alguna canción marcada; con «Por canción», solo las marcadas.
- **Convertir**: una lista manual pasa a marca, o al revés, con sus canciones y su orden (`ConvertirLista`).
- **No hay dos con el mismo nombre**, sin fijarse en tildes ni mayúsculas, porque las reglas de las listas
  inteligentes la guardan por su nombre. Al renombrarla, esas reglas se actualizan (`renombrarMarca`).
- En la interfaz, `marcas.js` guarda las marcas al día (`MarcasPorCancion`). Después de cualquier cambio hay que
  llamar a `refrescarMarcas()`: repinta las etiquetitas y avisa con el evento `marcas` de `window`.

### Listas inteligentes

«Nueva lista» → «Lista inteligente…». Se arman solas con reglas, siempre al día:

| Campo | Condiciones |
| --- | --- |
| Género, Artista | es, no es, contiene |
| Marca | es, no es |
| Disco | es, contiene |
| Año | es, está entre, desde, hasta |
| Calificación | es al menos, es, sin calificar |
| Escuchas | al menos, como máximo |
| Agregada | en los últimos N días, hace más de N días |
| Escuchada | en los últimos N días, no en los últimos N días, nunca |

Con «todas» o «cualquiera», un límite opcional y un orden (más escuchadas, mejor calificadas, al azar…).
Las reglas se guardan como JSON en `listas.reglas` y `inteligentes.go` las traduce a SQL **con
parámetros** cada vez que se pide la lista (nunca se pega texto escrito dentro del SQL). La lista
de campos vive solo en Go (`CamposInteligentes`); el editor la pide para armar sus menús.
Mientras se editan las reglas, la vista previa cuenta las canciones sin guardar nada (`ProbarReglas`).

## Carpeta de entrada

Ajustes › **Carpeta de entrada**: una «bandeja» para música nueva. Cada archivo de audio que cae ahí
(también en subcarpetas) se **mueve** a la carpeta de música elegida en «Se mueve a», ordenado por sus
etiquetas:

```
<carpeta de música>/<Artista del disco>/<Disco>/01 Título.mp3     (2-01 si el disco tiene varios CD)
```

- Los nombres se limpian para Windows (`\ / : * ? " < > |`, puntos finales, CON, NUL…): `nombreSeguro`.
- Si ya existe un archivo con ese nombre **y el mismo tamaño**, es la misma canción: no se mueve y se
  cuenta como «ya estaba». Si es otro, se guarda como «Título (2).mp3».
- Un archivo modificado hace menos de 2 s se deja para la pasada siguiente (se puede estar copiando).
- Si el destino está en otra unidad, se copia y luego se borra el original.
- Lo que no es audio (imágenes, .txt) se queda en la entrada; las subcarpetas que quedan vacías se borran.
- El vigilante (`VigilarEntrada`) importa 3 s después del último cambio y revisa cada 30 s. Después
  se relee la Colección y aparece el aviso «N canciones nuevas en tu Colección» (evento `musica:entrada`).
- La entrada no puede estar dentro de una carpeta de la Colección (ni al revés): se movería en círculo.

## Agregar audio (0.10.6 y 0.10.7)

Música › **Agregar**: enlaces de YouTube y archivos del PC (audio o video) pasan a ser canciones de la Colección. Nace del
[extractor de Martin](https://github.com/DrazerCode/youtube-audio-extractor), sin Python: Go llama directo a los programas.

**Para qué es**: música propia, libre o con permiso. Los términos de YouTube no permiten descargar sin permiso suyo o de
quien tenga los derechos; lo que se baje es responsabilidad de quien usa la app.

- **Módulo opcional** (`internal/extraer`, sin Wails). La primera vez se bajan yt-dlp, Deno (lo necesita yt-dlp) y FFmpeg a
  `<datos>/herramientas/extractor`, unos 155 MB, desde sus publicaciones oficiales y comprobando el SHA-256 que da GitHub.
  Mientras no se usa, no gasta nada. En Linux se usan los programas del sistema.
- **Se actualiza solo** al usarlo: yt-dlp se revisa cada día, Deno cada 60 y FFmpeg cada 180. Si yt-dlp falla por algo
  que no es del video, busca uno nuevo en el momento y reintenta. Sin internet sigue con lo que hay.
- **Del enlace solo se usa el identificador del video** (`Video`): nada de lo pegado llega como opción a yt-dlp.
- **Los datos se proponen y se corrigen**: usa artista, tema y disco si YouTube los trae; si no, separa «Artista - Título».
  La portada es la miniatura cortada en cuadrado.
- **Queda en MP3 V0** (unos 245 kbps), no en el formato original: los m4a no se pueden editar, nivelar ni analizar aquí.
- **Se guarda** en la carpeta «Se mueve a» de la Carpeta de entrada, ordenada igual (`AgregarArchivo`). Después pasa por lo
  de siempre: volumen, metadatos, letra y acordes.
- **La cola corre en Go** (`musica/agregar.go`), no en la página (`paginas/agregar.js`): sigue aunque se cambie de sección, y
  al terminar avisa donde se esté. Un trabajador mira de qué trata cada audio y otro baja y convierte, de a uno. Sin nada
  que hacer, duermen.
- **Se guarda en la base** (tabla `audios`, migración 17). Si se cierra la app, lo pendiente queda en pausa hasta pulsar
  «Continuar»: no se descarga nada solo al abrirla. El historial muestra los últimos 100; vaciarlo no borra canciones.
- **Estados**: nuevo → espera → listo o error, con una parada en «revisar» si falta el título o el artista, o si la canción
  ya está. Los datos se pueden corregir hasta que se guarda.
- **Desde el historial**: Oír, y el lápiz abre los metadatos de esa sola canción («Volver» regresa a Agregar). El historial
  muestra los datos de ahora, cuánto dura y cuánto pesa, no lo que tenía al agregarse.
- **¿Ya la tengo?** (`Biblioteca.Coincidencias`, sin fijarse en tildes, mayúsculas ni signos): mismo título y artista detiene
  la descarga hasta confirmar. Si solo coincide el nombre, o es otra versión («En vivo», «Remaster»), avisa y sigue.

### Listas de YouTube (0.11.1)

Al pegar el enlace de una lista se abre una ventana con sus videos y casillas (`paginas/agregar-lista.js`). Los elegidos
entran a la misma cola, si se quiere con una marca para todos.

- **Leerla no baja nada**: `extraer.MirarLista` pide a yt-dlp solo el listado (`--flat-playlist`). Se muestran hasta 500
  videos, o 50 si es un mix, porque YouTube los arma al vuelo y no se acaban. Las privadas no se pueden leer.
- **Un video dentro de una lista**: se pregunta si es solo el video o la lista. Si se pegó entre varios enlaces, se toma el
  video (`SepararEnlaces`).
- **Lo que ya se tiene viene desmarcado**: el mismo video en la cola o ya agregado (`VideosConocidos`), o una canción con el
  mismo título y artista. Si solo se llama igual, se avisa y queda marcado.
- **Datos provisorios**: el título y el artista de la lista se ven en la cola desde el principio, y al mirar cada video se
  cambian por los suyos, que son mejores (`audios.provisorio`, migración 21).
- **La marca** se guarda con cada audio (`audios.marca_id`) y se pone cuando la canción ya está en la Colección.
- **Para no molestar a YouTube**: con 10 o más videos pendientes se descansan 4 segundos entre uno y otro. Si igual pide
  comprobar que no es un robot (`extraer.ErrBloqueo`), la cola se pausa y dice por qué. Lo que se estaba haciendo sigue
  pendiente, no pasa a error.

## Editar metadatos

Se abre desde Colección › «Ver canciones» › **Editar metadatos**, desde el clic derecho de un disco
o desde **Por arreglar** en el inicio de Música. Dirección: `#/musica/metadatos/<id del disco>`.

### Arreglo automático (0.5.5)

La app arregla sola los metadatos de toda la colección, en segundo plano (`musica/arreglo.go`):
al abrirse y cada vez que llegan canciones nuevas, revisa los discos que aún no vio (los más
incompletos primero) y busca cada uno en MusicBrainz como «Autocompletar».

- **Solo lo seguro** (`metadatos.Segura`): reconocido por el sonido (AcoustID) con al menos 90 % de
  las pistas, o por el nombre con todas las pistas calzando. Eso se escribe solo
  (`metadatos.AplicarPropuesta`): datos del disco, títulos y números de las canciones que calzaron, y
  la portada si no había o la encontrada es más grande. El **género solo se rellena si falta** (el de
  MusicBrainz puede no ser el que Martin usa). Nunca se borra un dato.
- **Lo dudoso no se toca**: si el disco está incompleto queda en «Para revisar» (dudoso o no
  encontrado). Si ya estaba completo, se deja tranquilo.
- **Respaldo**: antes de escribir se guardan las etiquetas de cada canción (tabla
  `respaldo_etiquetas`) y la portada vieja (`%AppData%\Martin.exe\respaldos\`). **Deshacer** las
  vuelve a escribir; si el disco no tenía portada, se le quita la puesta.
- Lo que Martin guarda a mano ya no lo revisa el arreglo automático (no se pisa lo que él decidió).
- Sin internet: tras 3 discos fallidos se detiene y reintenta en 10 minutos.
- Dónde se ve: bloque **Metadatos** en el inicio de Música (avance, para revisar y últimos
  arreglados) y **Ver todo** → `#/musica/metadatos/automatico`. Se apaga en Ajustes › «Arreglar
  metadatos solo». Evento `musica:arreglo` con el avance.
- Con la clave de AcoustID reconoce por el sonido y se atreve con muchos más discos.

### Revisar y aceptar (0.5.4)

La página abre en la **vista simple**: apenas entra, busca el disco sola en MusicBrainz (ver
Autocompletar más abajo). Desde la 0.11.2 lo encontrado queda en una **nota** arriba, que dice qué
cambiaría (`diferencias()`) y sigue a la vista al bajar, pero no toca los campos: se pone con **Usar estos
datos** (`usarPropuesta()`). Cada dato que cambió se ve resaltado, con «antes: ~~valor viejo~~» debajo y un
botón ↺ para dejarlo como estaba. Todo es editable ahí mismo: se corrige lo que esté mal y se pulsa **Guardar**.

- Izquierda: portadas para elegir (la de ahora, la encontrada, o «Elegir imagen…») y los datos del
  disco. Derecha: las canciones (nº y título; la columna Artista solo aparece en recopilatorios).
  En un disco de un solo artista, cambiar el artista del disco cambia también el de cada canción.
- Si hay varias ediciones (normal, deluxe…), se elige con los botones de arriba.
- Lo que se ve se arma **en capas** (`armarEditado` en `coleccion/metadatos.js`): los archivos,
  encima la propuesta, si se pidió usarla (`aplicada`), y encima lo tocado a mano. Por eso cambiar de edición o «Buscar de nuevo» no
  pisa lo que Martin escribió o devolvió con ↺. «Deshacer» vuelve a los datos de los archivos.
- «Al guardar, ordenar los archivos» (se recuerda) mueve los archivos con el patrón de Ordenar y renombrar.
- **Más campos** abre la vista detallada de abajo (compositor, BPM, tono, nº de disco, estrellas,
  otro patrón para renombrar). La app recuerda en qué vista quedó.

**Asistente «Para revisar»** (`#/musica/metadatos/arreglar`, botón «Revisar uno por uno» en la
página Metadatos): recorre los discos que el arreglo automático dejó para revisar, con la misma
vista. **Guardar y seguir** o **Saltar**; una barra muestra el avance. Mientras se revisa un disco,
el siguiente ya se está buscando.

### Una canción o varias, sin tocar el resto del disco

Los datos del disco van a todas sus canciones, salvo en estos dos casos. Sirven cuando una canción quedó en el disco equivocado.

- **Editar solo esta canción** (clic derecho en la canción, o el lápiz de su fila): la misma página con esa sola canción,
  en `#/musica/metadatos/<disco>/<canción>`. MusicBrainz busca solo esa, y «ordenar los archivos» mueve solo el suyo.
  «Todo el disco» vuelve a mostrar las demás.
- **Solo las elegidas** (Más campos, arriba de los datos del disco): lo del disco, la portada, «Buscar de nuevo» y
  **Guardar** valen para las canciones marcadas. Lo escrito en las otras queda pendiente, no se pierde.
- En la página, `ambito()` dice a qué canciones se aplica todo. Cada disco al que llega una canción queda como revisado,
  para que el arreglo automático no la devuelva.
- La app muestra una portada por disco: si cambias la de una canción sin cambiarla de disco, se ve en todo el disco.

### Elegir un disco que ya está (0.10.8)

Al escribir en **Título del disco** se despliegan los discos de la Colección que calzan (`coleccion/elegir-disco.js`): primero
los que empiezan así, después los que tienen palabras que empiezan así. No se fija en tildes, mayúsculas ni signos.

- Elegir uno rellena **solo lo del disco**: título, artista del disco, año, género, sello, total de discos y portada
  (`Biblioteca.DatosDisco`). Título, artista y número de cada canción no se tocan. Lo que ese disco no tiene, tampoco.
- Nada se escribe hasta **Guardar**, y cada dato se puede devolver con ↺.
- Está también en la ventana de datos de «Agregar»: la canción nueva cae en ese disco aunque su artista sea otro.

### Vista detallada (Más campos)

- **Canciones** (izquierda): se eligen una o varias. El punto dice cómo está cada una: verde completa,
  mostaza incompleta, teja sin portada (pasando el mouse se ve qué falta). Mismo criterio en Go
  (`biblioteca.faltantes`) y en JavaScript (`coleccion/metadatos.js`).
- **Disco**: título, artista del disco, año, género, sello y portada. Lo que se escribe aquí va a
  **todas** las canciones del disco, o solo a las elegidas. «Cambiar portada» la prepara con `metadatos.PrepararPortada`:
  si es JPG/PNG de hasta 1200 px y 1 MB queda igual; si no, se reduce a 1200 px y se guarda como JPG.
- **Canción**: título, artista, nº de pista (de cuántas), disco (de cuántos), compositor, BPM y tono.
  Van a las canciones elegidas; con varias elegidas, título y nº de pista se bloquean (son de una sola)
  y un campo con valores distintos aparece vacío con «Varios» (si no se toca, cada una conserva el suyo).
- Nada se escribe hasta **Guardar**; la barra de abajo cuenta los cambios y permite deshacer.

Al guardar (`Biblioteca.GuardarMetadatos`):

1. Se escriben los archivos con `internal/metadatos` (MP3 → ID3v2.3, lo que mejor lee el Explorador
   de Windows; FLAC → comentarios Vorbis). Lo demás del archivo (letra, ReplayGain) se conserva.
   El texto de ID3 se arma a mano: la librería `bogem/id3v2` deja un byte de más en UTF-16 y
   `dhowden/tag` (con la que lee el escáner) rechazaba esas etiquetas.
2. Si la canción tiene gemelo FLAC (modo FLAC), el FLAC recibe lo mismo para que sigan emparejados.
3. La base se pone al día en el momento (sin esperar al vigilante, que queda bloqueado mientras tanto):
   se conservan escuchas, estrellas, listas y la medición de volumen (el audio no cambió).
4. Si se editó el disco entero con otro título o artista, el disco **se renombra en su lugar**
   (conserva su id, su fecha de agregado y la ecualización guardada para él). Si ya existía otro disco
   con ese nombre, las canciones se le unen. Cambiar el disco de una sola canción la saca a otro disco.

### Autocompletar (0.5.2)

Desde la 0.5.4 la búsqueda es automática al abrir el disco («Buscar de nuevo» la repite). Antes, el botón **Autocompletar** buscaba el disco en [MusicBrainz](https://musicbrainz.org) y muestra
**Sugerencias**: cada dato que cambiaría (antes → después) con una casilla, la portada de
[Cover Art Archive](https://coverartarchive.org) y, si hay varias ediciones (normal, deluxe, en vivo…),
botones para elegir. Nada cambia hasta «Aplicar», y aun así no se escribe hasta «Guardar».

Cómo reconoce el disco (`metadatos.BuscarDisco`, en `buscar.go`):

1. **Por el sonido**: si hay clave de AcoustID, calcula la huella de hasta 3 canciones (primera, del
   medio, última) con `fpcalc` y pregunta a AcoustID qué grabación es y en qué ediciones sale.
2. **Por el nombre**: busca el título del disco + artista; si no hay título, la primera canción
   (también desde el nombre del archivo, «Artista - Título.mp3»).
3. Pide completas las 4 ediciones más votadas y **empareja** cada archivo con una pista: misma
   grabación (huella), mismo número, duración parecida (±2 s) y título parecido (sin tildes ni
   «(Remastered)»). La coincidencia (%) dice cuántas pistas calzaron.
4. Propone: título y artista del disco, año (del primer lanzamiento), sello, género (de MusicBrainz),
   y para las canciones que calzaron título, artista, nº de pista y total. Nunca propone borrar un dato.
   Compositor, BPM y tono se conservan.

- MusicBrainz acepta 1 consulta por segundo: un disco tarda unos 5–10 s.
- **Clave de AcoustID**: en Ajustes. Si está vacía, se toma la de la app «Metadatos MP3»
  (`%AppData%\MetadatosMP3\config.json`). Sin clave, se busca solo por nombres.
- **fpcalc** (Chromaprint) no va dentro del .exe: la primera vez se descarga la versión oficial 1.5.1
  de GitHub, se comprueba su SHA-256 y queda en `%AppData%\Martin.exe\herramientas\`. Si Metadatos MP3
  ya lo tenía preparado, se usa ese.
- Las pruebas usan un MusicBrainz de mentira (`httptest`), así no dependen de internet.

### Ordenar y renombrar (0.5.3)

Al final del editor: se elige un patrón (botones con los más comunes, o se escribe uno) y se ve
cada archivo **antes** (tachado) y **después**. «Renombrar N archivos» los mueve.

| Marca | Se reemplaza por |
| --- | --- |
| `{artista}` | artista del disco (o de la canción) |
| `{disco}` | título del disco |
| `{año}` | año |
| `{nº}` | número de pista: `01`, o `2-01` si el disco tiene varios CD |
| `{título}` | título de la canción |
| `{artista canción}` | artista de la canción (para invitados) |

- De fábrica: `{artista}/{disco}/{nº} {título}`, el mismo orden de la carpeta de entrada. Se recuerda el último usado.
- Un trozo que queda vacío se limpia: sin año, `{año} - {disco}` queda «Disco». Los nombres se limpian para Windows (`nombreSeguro`).
- Cada archivo se queda dentro de **su** carpeta de música. Si el destino ya tiene un archivo igual, no se mueve; si es otro, «(2)».
- La vista previa sale de lo que ya está guardado en los archivos: con cambios sin guardar, el botón pide guardar primero.
- La base se pone al día en el momento (la canción conserva id, escuchas, estrellas y listas); el gemelo FLAC se mueve junto.
  Las carpetas que quedan vacías se borran (solo hacia arriba, nunca la carpeta de música).
- Código: `biblioteca/renombrar.go` (`AplicarPatron`, `PlanRenombrar`, `Renombrar`).

`internal/metadatos` no conoce la base de datos: es el código que compartirá la herramienta
independiente [Metadatos MP3](https://github.com/DrazerCode/Metadatos-MP3), de donde nació.

## Pruebas

- `go test ./...` corre las pruebas de Go.
- `cd frontend/js && node --test` corre las de JavaScript: cola, órdenes, filtros y editor de metadatos (necesita [Node](https://nodejs.org) 22).

Las dos corren también en GitHub en cada cambio: las de Go en Linux y en Windows, las de JavaScript en Linux.
Windows importa porque no deja reemplazar ni borrar un archivo que sigue abierto; en Linux ese error no se ve.

## Normas de diseño que ya están en el código

- Sin ítem «Inicio» en la barra lateral: pulsar un área abre su página de inicio.
- Cada área es un desplegable contraído por defecto; toda la fila lo despliega.
  Si ya estás dentro del área, pulsarla de nuevo la contrae.
- Sin textos de ayuda en la app.
- Encabezados de columna ordenables: 1er toque verde ↑, 2º rojo ↓, 3º orden original
  (`js/orden-columnas.js`). La cola sigue el orden que se ve en pantalla.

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
| Web Audio API (no un reproductor en Go) | WebView2 ya trae decodificadores de MP3, FLAC, AAC y Ogg, y la Web Audio API permite enchufar después ecualizador, crossfade, quitar voz (karaoke) y analizar acordes, sin programar audio a bajo nivel. |
| La cola separada del motor | La lógica que más se equivoca (aleatorio, repetir, insertar) se prueba sola, sin sonido ni pantalla. |
| Actualizador: núcleo del módulo, indicador en HTML | El núcleo (descargar, verificar SHA-256, reemplazar, reiniciar) es el mismo de Unir PDF; su indicador walkui es para apps walk, así que aquí se dibuja en la barra lateral. |
| Publicar con un flujo de GitHub y releases | Martin publica con un botón, sin instalar nada. El .exe va en una release (no en el historial de git, que crecería 7 MB por versión); `version.json` sigue el protocolo del Actualizador. |
| Compilar para Windows desde Linux | Wails no necesita cgo en Windows: GitHub compila más rápido y gratis. |

## Publicar una versión (Actualizador)

«Publicar» deja `version.json` en dos lugares: dentro de la release (la app lo lee primero: GitHub lo entrega al instante) y en `descarga/version.json` de main (respaldo; raw.githubusercontent.com lo guarda en caché hasta 5 minutos).

1. Sube `versionNum` y `version` en `internal/app/version.go` (por ejemplo `"0.1.0"` y `"Beta 0.1"`), escribe sus novedades en `frontend/js/novedades/versiones.js` y une el PR.
2. En GitHub: **Actions → Publicar → Run workflow** (rama `main`).
3. El flujo prueba, compila, crea la release `v0.1.0` con `Martin.exe` y **después** escribe
   `descarga/version.json` apuntando a ese .exe con su huella SHA-256.
4. Las apps instaladas lo ven al abrirse, cada 30 min, al volver a la ventana o al pulsar el indicador verde: el indicador de la barra lateral se pone ámbar.
   Si no hay conexión, reintentan a los 1, 2, 4, 8 y 16 minutos, y después cada 30 (`espera`, en `actualizador.go`).
   Un clic descarga, comprueba la huella, reemplaza el .exe y reinicia en la misma página.

- La primera versión con Actualizador (0.0.5) se instala a mano; desde ahí, el indicador.
- No instales la app en `C:\Program Files`: ahí Windows no deja reemplazarla y el indicador abre la descarga en el navegador.
- En Linux el indicador avisa, pero el clic abre la página de releases (aún no hay versión Linux publicada).

## Hoja de ruta

Estado y próximas etapas: [hoja-de-ruta.md](hoja-de-ruta.md). Normas de diseño y de producto: [normas.md](normas.md).
Trabajar con Claude Code en el PC: [claude-code.md](claude-code.md).

Documento original del plan: [Martín.exe: Hoja de ruta hacia la v0.1](https://claude.ai/artifact/Ku53WivyL1pL6ehHHDsaJB)

## Letras (v0.7, 0.6.1)

La app busca sola, en segundo plano, la letra de cada canción en [LRCLIB](https://lrclib.net), una
base libre de letras **sincronizadas** (con tiempos, formato LRC: `[01:23.45] texto`). No pide clave.

- **Dónde se guarda**: dentro del archivo, como la portada (`metadatos/letra.go`): en MP3 el marco
  USLT (armado a mano, como los de texto) y en FLAC el comentario `LYRICS`. Si la canción tiene
  gemelo FLAC, va en los dos. Así la letra viaja con el archivo y otros reproductores la ven.
- **Cómo busca** (`metadatos.BuscarLetra`): primero exacto (artista + título + disco + duración); si
  no, una búsqueda más suelta y elige la de igual título y duración parecida (±3 s), prefiriendo
  las sincronizadas.
- **Qué guarda** (`musica.BuscarLetraDe`): si ya tiene letra sincronizada, nada. Si LRCLIB tiene la
  sincronizada, la guarda (reemplaza una sin tiempos). Si solo hay sin tiempos y la canción no
  tenía, guarda esa. La columna `letra_buscada` (migración 7) recuerda qué ya se buscó: 1 = listo,
  −1 = LRCLIB no la tiene (se vuelve a buscar si después se corrige el título o el artista).
- Con el arreglo automático encendido, solo busca en discos ya revisados (con los nombres
  corregidos). Va de a una canción cada 0,3 s; sin internet se detiene y reintenta en 10 minutos.
- **Dónde se ve**: botón de letra en la barra de reproducción (o pestaña **Letra** del panel de la
  cola). La línea que suena se marca y queda al centro; un clic en una línea salta a ese momento.
  El formato LRC se lee en `coleccion/letra.js` (varias marcas por línea, `[offset:]`), con pruebas.
- Se apaga en Ajustes › «Buscar letras solas». Evento `musica:letras` con el avance.

## Portadas mejoradas (v0.7, 0.6.2)

Las portadas de menos de **600 px** de lado (o los discos sin portada) se mejoran solas, en
segundo plano, disco por disco (`musica/portadas.go`):

1. **Buscar la original en grande** (`metadatos.BuscarPortadaGrande`): primero en MusicBrainz +
   Cover Art Archive (hasta 3 ediciones con el mismo título y artista), después en Apple Music
   (búsqueda de iTunes, que entrega la imagen hasta 1400 px). Tiene que ser al menos 1,5 veces más
   grande que la actual; si no, no vale la pena el cambio.
2. **Si no aparece, agrandarla con IA** (`metadatos/agrandar.go`): Real-ESRGAN (modelo
   `realesrgan-x4plus`) la agranda x4 en el mismo PC. El programa se descarga la primera vez desde
   su página de GitHub y se verifica con SHA-256 (como `fpcalc`), en `herramientas/realesrgan/`.
   Usa la tarjeta de video (Vulkan): con ella tarda segundos; si el PC no puede correrlo, se deja
   de intentar en esa sesión y solo se usan originales.
3. Antes de escribir la nueva se guarda la vieja en `respaldos/` y queda anotado en la tabla
   `portadas_mejoradas` (migración 8): de dónde salió, cuánto medía antes y después.

Cada disco se revisa una vez (también los que ya estaban bien, como `al_dia`). Con el arreglo
automático encendido, espera a que el disco esté revisado (con el nombre corregido busca mejor).
Sin internet se detiene y reintenta en 10 minutos.

**Dónde se ve**: Metadatos (`#/musica/metadatos/automatico`) › **Portadas mejoradas**: cada fila
con antes → después; un clic la abre en grande para comparar, y **Deshacer** pone la de antes
(o la quita, si no tenía). En el inicio de Música, el bloque Metadatos cuenta cuántas van. Se
apaga en Ajustes › «Mejorar portadas solas». Evento `musica:portadas` con el avance.

## Karaoke (v0.7, 0.6.3)

Botón de micrófono en la barra de reproducción → pantalla completa (`js/karaoke.js`), siempre
oscura, con la portada difuminada de fondo. Esc la cierra; espacio pausa.

- **Letra**: la misma de la pestaña Letra (dentro del archivo). La línea que suena va al centro,
  más grande, y se **pinta en mostaza de izquierda a derecha** según el tiempo que falta para la
  siguiente (un reloj propio con `requestAnimationFrame`, para que avance suave). Las que vienen se
  ven un poco más claras que las que ya pasaron. Clic en una línea = saltar ahí. Sin tiempos, la
  letra se muestra entera para leerla.
- **Quitar voz** (`motor.js`, `quitarVoz`): la voz suele ir al centro (igual en los dos canales);
  restando el canal derecho del izquierdo desaparece. Como eso también se lleva el bajo y el bombo,
  lo que está bajo 150 Hz pasa intacto. Funciona mejor o peor según la mezcla de cada disco (los
  ecos de la voz suelen quedar). Solo actúa con el karaoke abierto; la elección se recuerda.
- **Desfase**: − / + mueven la letra de a 0,1 s (si se adelanta o atrasa); clic en el número vuelve
  a 0. Se guarda por canción (`localStorage karaoke.desfase.<id>`). Útil también con parlantes de la
  red, que suenan con retraso.

## Letra a mano, datos del disco y sugerencias (0.6.4)

Pedidos de Martin para la página de Metadatos:

- **Letra**: cada canción tiene un botón de letra (en «Revisar» al final de la fila; en «Más
  campos» junto al título de la canción). Abre una ventana para escribirla o pegarla; con tiempos
  `[mm:ss.xx]` queda sincronizada. Se guarda al tiro dentro del archivo (`GuardarLetra`), aparte
  del botón Guardar. «Quitar letra» la borra. El botón se ve en mostaza si la canción ya tiene.
- **Datos del disco para todas las canciones**: artista del disco, año, género, sello, total de
  discos y portada son del disco. Si unas canciones los tienen y otras no, las vacías toman el
  valor de las otras (solo cuando hay uno solo; lo que ya tienen no se toca):
  - al abrir el editor (`completarDisco` en `coleccion/metadatos.js`, se ve como cambio por guardar);
  - y solo, en segundo plano, con las canciones que llegan después (`biblioteca/completar.go`,
    tras cada vuelta del arreglo automático; recuerda hasta cuándo revisó en el ajuste
    `completar.desde`).
- **Sugerencias al escribir** (`coleccion/sugerencias.js`): Género, Artista, Artista del disco,
  Sello, Compositor y Tono ofrecen lo ya usado (al escribir «R» aparecen Rock, Rap, R&B…). Géneros
  y artistas salen de la colección; además se recuerda lo que se guarda en el editor
  (`localStorage metadatos.usados`).

## Quitar la voz con IA (0.6.5)

El «Quitar voz» del karaoke (restar canales) solo sirve si la voz está grabada justo al centro.
Por eso ahora, al activarlo, **suena al tiro con ese método y en paralelo la IA separa la
canción**; cuando termina, se cambia sola a la pista de la IA (pedido de Martin: «mezclar lo
actual más esto»).

- **Modelo**: HTDemucs (Meta), exportado a ONNX por el proyecto libre
  [demucs-web](https://github.com/timcsy/demucs-web) (MIT). Corre **dentro de la interfaz** con
  ONNX Runtime Web usando la tarjeta de video (WebGPU de WebView2), en un Web Worker
  (`separar-voz-trabajo.js`) para que la pantalla no se trabe. Sin tarjeta de video usa el
  procesador (WASM): funciona, pero tarda varios minutos por canción.
- **Descarga** (`internal/sinvoz`): la primera vez, Go baja ONNX Runtime Web 1.31.1 desde el
  registro de npm (~35 MB, se sacan 3 archivos) y el modelo desde Hugging Face fijado a una
  versión (~180 MB). Ambos se comprueban con SHA-256. Quedan en `herramientas/demucs/` y la
  interfaz los pide por `/medios/ia/<archivo>` (solo esos nombres).
- **Cálculo**: se decodifica la canción a 44,1 kHz, el modelo calcula la **voz** y se resta del
  original (así queda todo lo demás tal cual). La copia de demucs-web está recortada para calcular
  solo la voz (ahorra ~250 MB de memoria).
- **Guardado**: la pista sin voz va por `POST /medios/sinvoz/<id>` y Go la guarda como FLAC en
  `<datos>/karaoke/<id>.flac`. La próxima vez está al tiro. Si el archivo de la canción cambia,
  se vuelve a calcular.
- **Cómo suena** (`motor.js`, `ponerPistaSinVoz`): un tercer `<audio>` toca la pista sin voz
  sincronizada con el original (si se separan más de 60 ms, se corrige); el original sigue
  sonando en silencio, así la barra, el tiempo y la cola funcionan igual.
- Al lado del botón se ve en qué va: descargando la IA, separando (con %), «Voz quitada con IA».
  Va una canción a la vez; la última pedida va primero.
- **Espacio** (pedido de Martin): cada pista ocupa ~20–30 MB, así que se **borra sola a las 24
  horas** de la última vez que se usó (`DuracionSinVoz`; al usarla se renueva su fecha; se revisa
  al abrir la app y cada hora). En Ajustes se ve cuánto ocupan, con «Liberar espacio» (borra todas)
  y «Quitar la IA» (borra los ~215 MB descargados; se vuelve a bajar si se usa).

### Modo fiesta (0.6.6)

Pedido de Martin: dejar canciones listas sin voz de antemano y que lo que se agrega a la cola
también se vaya preparando.

- **Modo fiesta** (botón en el karaoke, se recuerda en `localStorage karaoke.fiesta`): enciende
  «Quitar voz» y pone en la fila de la IA **todo lo que viene en la cola**, en orden. Cada vez que
  la cola cambia (se agrega algo, se salta), lo nuevo entra a la fila. Al lado se ve cuántas
  canciones quedan en preparación.
- **Preparar para karaoke** (clic derecho en canciones, discos, listas, la cola y el inicio):
  separa de antemano en segundo plano (`prepararParaKaraoke` en `separar-voz.js`).
- La fila va de a una canción; lo que se canta ahora siempre pasa adelante. Las pistas preparadas
  siguen la regla de las 24 horas.


## Fluidez y memoria (0.6.7)

La app se ponía lenta y llegaba a ocupar ~2 GB. Causas y arreglos:

- **La IA del karaoke quedaba cargada.** El trabajador (`separar-voz-trabajo.js`) guarda el modelo
  y su cálculo en memoria (en la prueba: ~3,1 GB del navegador con la IA cargada, ~0,6 GB sin ella).
  Ahora `separar-voz.js` lo cierra 20 s (`ESPERA_CIERRE`) después de vaciarse la fila; si llega
  otra canción antes, se reutiliza.
- **Avisos «la colección cambió» en ráfaga.** El arreglo automático y las portadas avisan un disco
  tras otro y cada aviso redibujaba la página. `avisarCambio` (Go) ahora manda el primero al tiro
  y junta los que llegan dentro de 2 s (`EsperaAviso`) en uno solo. Además, Inicio no se
  redibuja si los datos son los mismos.
- **Trabajo pesado en segundo plano con menos prioridad.** fpcalc y el agrandador de portadas
  corren en Windows con prioridad baja (`IDLE_PRIORITY_CLASS`, en `ventana_windows.go`); el
  agrandador usa trozos chicos (`-t 96 -j 1:1:1`) y descansa 4 s entre portadas para dejar la
  tarjeta de video libre; medir el volumen usa un cuarto de los núcleos (antes la mitad).
- **Desplazamiento.** El resplandor de «Toda la app» usaba `background-attachment: local`, que
  repinta toda la página en cada paso; ahora es un `::before` que se desplaza con ella.

## v0.7 cerrada (0.7.0)

Letras, portadas mejoradas, karaoke con letra, edición de letras, quitar la voz con IA, modo
fiesta y fluidez. Whisper (letras sincronizadas con IA para canciones sin LRC) quedó para más
adelante: se revisa cerca de cerrar la v1.0 si hace falta.

## Descubridor (v0.8)

### Tus gustos (0.7.1)

`biblioteca/gustos.go` → `Descubrir(ahora, semilla)`; la página es `frontend/js/paginas/descubridor.js`.

- **Perfil**: cada escucha suma 1 y pierde la mitad de su peso cada 90 días; las estrellas
  suman como escuchas extra (5★ +3, 4★ +1,5, 2★ −1, 1★ −2). Se suma por artista y por género
  del disco y se normaliza (el favorito vale 1). «Artista desconocido» no cuenta.
- **Afinidad** de un disco = 55 % artista + 45 % género (+8 si tiene 4★ o más de promedio).
- **Redescubre** (3): discos que no sonaron el último mes y se parecen a lo que escuchas
  (afinidad ≥ 30 %, o artista/género fuerte). **Para arriesgarse** (3): los de afinidad baja.
  Se elige al azar entre los mejores 9, sin repetir artista.
- **Favoritas olvidadas** (8): canciones con 3 o más escuchas y ninguna en 90 días.
- La semilla es el día: la elección no cambia en todo el día; «Actualizar» suma una vuelta
  (`localStorage descubridor.vuelta`, se reinicia al cambiar el día).
- La ⓘ de cada tarjeta (componente `.info`, norma: arriba a la derecha) dice «Segura/Arriesgada · N % afinidad».

### Música nueva (0.7.2)

Artistas que **no** tienes, parecidos a tus favoritos. Paquete `internal/descubrir` (sin Wails):

- **Tus artistas → MBID**: `metadatos.BuscarArtista` (MusicBrainz), guardado en la tabla `artistas_mb`.
- **Parecidos**: ListenBrainz «labs» (`similar-artists`, sin clave). El pozo se arma por turnos entre
  tus artistas (sus 5 mejores cada uno) para que no lo copen los famosos que se parecen a todos.
  Puesto < 20 en la lista = **segura** (afinidad 70–97 %); desde el 20 = **arriesgada** (40–65 %).
- **Canciones y discos de cada artista**: popularidad de ListenBrainz; si pide clave (desde 2025 lo
  hace con consultas que no tiene en caché), se usa Apple (iTunes Search), que además trae la
  **muestra de 30 s**, la portada y el enlace a Apple Music.
- **Cada día** 4 canciones (3 seguras + 1 arriesgada) y **cada semana** 3 discos (2 + 1), en la
  tabla `descubrimientos` (migración 9). Un artista recomendado no se repite en 60 días; «No me
  interesa» lo quita para siempre. «Guardar» lo deja en «Guardados para conseguir».
- `musica/descubrir.go`: `MusicaNueva()` lee la base y, si falta lo de hoy o de la semana, busca en
  segundo plano y avisa con `musica:descubridor`. `AbrirEnlace` solo abre YouTube, YouTube Music, Apple Music,
  Bandcamp, MusicBrainz y ListenBrainz en el navegador.
- La muestra suena en un `<audio>` aparte y pausa el reproductor; si este vuelve a sonar, la muestra se calla.
- Prueba en vivo (opcional): `DESCUBRIR_VIVO=1 go test ./internal/descubrir -run TestVivo -v`.

### Conseguir

En Agregar, pulsar el nombre de la recomendación abre en el navegador la **búsqueda** de YouTube con el artista y el título. Si se
pega ese enlace en vez del de un video, la app avisa que falta elegirlo.

Cada recomendación, y cada una de «Guardados para conseguir», tiene **Conseguir**: un menú con la descarga gratis que el
artista ofrece (si MusicBrainz la conoce), Bandcamp, Apple Music y **Ya la tengo**. La app no busca ni baja sola las
recomendaciones: suele ser música comercial.

- **Ya la tengo** abre `#/musica/agregar/<id>`. Lo que se agregue ahí (un archivo del PC o un enlace) lleva los datos de la
  recomendación: de una canción, todos; de un disco, artista, disco, año y portada, y cada archivo conserva su título y su número.
- **MP3 y FLAC entran sin convertir** (`esDirecto`), con sus etiquetas, y no piden las herramientas. Es una copia: el original
  queda donde estaba.
- **Ya la tienes** (`Biblioteca.MarcarConseguidos`): mismo artista y mismo nombre en la Colección, haya llegado como haya
  llegado. Se calcula al mostrar; si se borra la canción, la recomendación guardada vuelve.
- La descarga gratis puede estar en cualquier sitio, por eso `AbrirGratis` recibe el id y solo abre el enlace guardado.

### La muestra suena donde suena todo (0.7.3)

Antes la muestra de 30 s usaba un `<audio>` propio y salía siempre por el PC. Ahora pasa por el
motor (`motor.tocarMuestra` → nodo `volumen`), así que va a la salida elegida: parlantes del PC,
HomePod (AirPlay), Chromecast o radio DLNA. Web Audio no acepta sonido de otro sitio, por eso Go
la trae de Apple y la entrega en `/medios/muestra?u=…` (solo direcciones `*.apple.com` /
`*.mzstatic.com`; guarda las últimas 12 en memoria). Con un parlante: al empezar se bota lo que
quedaba de la canción (`vaciar`) y al terminar se pausa (`pausar`); al volver a la canción, `reanudar`.

### Tus mezclas (0.7.4)

Listas que se arman solas cada día con canciones de tu colección, arriba en el Descubridor
(`biblioteca/mezclas.go` → `musica.Servicio.Mezclas` → `paginas/mezclas.js`):

| Mezcla | Qué lleva |
|---|---|
| Tus favoritas | Lo que más suena y mejor calificaste (máx. 4 por artista) |
| Por descubrir | Canciones con 0–1 escuchas de artistas/géneros que te gustan (afinidad ≥ 25 %, máx. 2 por artista) |
| Mezcla de *artista* (×3) | Tus 3 artistas favoritos: hasta 8 canciones suyas + artistas de tu colección que se le parecen |
| Mezcla *género* (×2) | Tus 2 géneros favoritos |

- **Gustos:** el mismo perfil del Descubridor (`perfil()` en `gustos.go`: escuchas con vida media de
  90 días + estrellas), ahora también por canción.
- **Parecidos:** al buscar música nueva, la lista de artistas parecidos de ListenBrainz se guarda en
  la tabla `parecidos` (migración 10). Así «Mezcla de Soda Stereo» puede sumar a Virus aunque su
  género diga Pop. Si aún no hay datos, basta compartir el género principal.
- **Sorteo con peso:** lo que más te gusta sale más seguido, pero no siempre (Efraimidis–Spirakis),
  con tope por artista; luego `intercalar` evita dos canciones seguidas del mismo artista.
- Una mezcla con menos de 10 canciones no se muestra. Cambian cada día y con «Actualizar»; durante
  el día se guardan en memoria para que no se muevan mientras escuchas.
- Clic en la tarjeta abre sus canciones debajo (Reproducir, Aleatorio, a continuación, al final,
  **Guardar como lista** → lista manual «Mezcla de … · 20 dic»); ▶ la toca al tiro.

## v0.8 cerrada (0.8.0)

Descubridor completo: tus gustos (Redescubre, Para arriesgarse, Favoritas olvidadas), música nueva
(ListenBrainz + muestras de Apple que suenan en la salida elegida + YouTube Music) y tus mezclas.
Si las muestras de Apple no bastan, se evalúa la API de YouTube.

## Ensayo › Afinador (v0.9, 0.8.1)

Ensayo ahora tiene sus propias pestañas: **Afinador | Metrónomo | Acordes | Cancionero | Tablaturas**
(`frontend/js/paginas/ensayo.js`). La dirección `#/musica/ensayo/<pestaña>` abre una directo; sin
pestaña vuelve a la última usada. El micrófono solo está abierto mientras se ve el Afinador.

Las piezas, todas en `frontend/js/ensayo/` y sin nada de Go (así se pueden sacar después como
herramienta aparte):

| Archivo | Qué hace |
|---|---|
| `afinaciones.js` | Notas ↔ números MIDI ↔ frecuencias, el catálogo de afinaciones (guitarra 16, ukelele 5, bajo 8, incluidas 7 cuerdas y bajos de 5 y 6), la cuerda más cercana y la indicación («sube un poquito»). |
| `deteccion.js` | Encuentra la nota en lo que entra por el micrófono. |
| `microfono.js` | Abre el micrófono sin los filtros de voz de Windows (eco, ruido, volumen automático: deforman la nota) y lee ~25 veces por segundo. |
| `medidor.js` | El dibujo de la aguja, compartido con el Remoto (colores en `css/medidor.css`). |
| `cuerda.js` | Nota de referencia con sonido de cuerda pulsada (Karplus-Strong). También toca los acordes. |

**Cómo se detecta la nota** (`deteccion.js`), en dos pasadas:

1. *Gruesa*: se promedia la señal de a 6–8 muestras y se busca el período con el método McLeod
   (la señal comparada consigo misma corrida τ muestras; en el período se parece casi del todo).
   Se toma el primer pico que llega al 90 % del más alto, para no confundirse una octava.
2. *Fina*: con todas las muestras, alrededor de ese período, se usa la «diferencia» de YIN
   (Σ(x[i] − x[i+τ])², que vale casi 0 justo en el período) y una parábola para afinar la
   décima de cent. Los puntos de la parábola van separados 1/16, 1/32 y 1/64 de período:
   pegados, el ruido del micrófono pesaría más que la curva (sobre todo en el bajo).

La ventana que se escucha depende de la cuerda más grave (el bajo de 5 cuerdas pide ~0,17 s).
Cada lectura tarda ~1 ms. Las pruebas (`node --test`) afinan con tonos de mentira todas las
cuerdas de todas las afinaciones a 44,1 y 48 kHz, con −30, 0 y +17 cents de desvío, y exigen
menos de 1 cent de error; también comprueban que la nota de referencia de `cuerda.js` suena afinada.

**En pantalla:** la aguja va de −50 a +50 cents (verde cuando está a ±4). La cuerda que se está
afinando se pinta mostaza; cuando suma 0,4 s en tono queda marcada con ✓ y no se desmarca
al volver a tocarla, solo si suena desafinada 1,5 s seguidos (`afinadas.js`). Clic en una cuerda =
suena su nota y queda **fija** (se mide contra ella aunque esté muy lejos); otro clic la suelta.
Abajo: pausar el micrófono, elegir cuál usar y el La de referencia (415–466 Hz, de fábrica 440).

**Plantillas propias:** «+ Nueva plantilla» parte de la afinación actual; cada cuerda sube o baja
de a semitono (suena al cambiarla) y se pueden agregar o quitar cuerdas. Clic derecho en una
plantilla propia: Editar o Borrar. De las de fábrica se ven 6 y el resto va en «Más…».

Se recuerda en `localStorage`: `afinador.instrumento`, `afinador.afinacion.<instrumento>`,
`afinador.la`, `afinador.micro`, `afinador.plantillas` y `ensayo.pestana`.

### La nota de referencia suena donde suena la música (0.8.2)

En la 0.8.1 la nota de la cuerda usaba un `AudioContext` propio, que en Windows sale por la
salida de fábrica: si en la app elegiste audífonos u otro parlante, no se oía. Ahora `cuerda.js`
recibe una salida con `ponerSalida()` y `paginas/ensayo.js` la conecta a `motor.tocarSonido()`
(mismo volumen y misma salida que la música, también HomePod/Cast). Además, **cada clic** en una
cuerda hace sonar su nota (antes, el segundo clic solo la soltaba), para practicar el oído.

### Micrófono y sonido no van juntos (0.8.3 y 0.8.4)

En Windows, con el micrófono abierto, lo que suena en la app se ensucia o no se oye (Martin lo
probó con parlantes del PC: con el micrófono en pausa todo sonaba bien). La 0.8.3 intentó que
el micrófono usara el `AudioContext` del motor y fue peor: en Windows no se pudo leer y el
micrófono quedaba abierto, así que la app enmudecía incluso «en pausa». La 0.8.4 vuelve al
contexto propio (solo para analizar, sin salida) y separa micrófono y sonido:

- Clic en una cuerda: se cierra el micrófono, a los 0,25 s suena la nota y al terminar se
  vuelve a abrir solo.
- Si empieza una canción, el micrófono se pausa. Al entrar al Afinador con música sonando no
  se abre; «Escuchar» pausa la canción y lo abre.
- Si algo falla al abrir el micrófono, se cierra igual (antes podía quedar abierto).

### La nota de referencia como archivo de audio (0.8.5)

El video de Martin con la 0.8.4 mostró que la nota seguía sin oírse aunque el micrófono estuviera
en pausa. Así que la nota ya no usa Web Audio: `cuerda.js` arma un **WAV** (16 bits, mono,
44,1 kHz, función `wav()` con su prueba) y lo toca en un elemento `<audio>`, el camino más simple
que tiene el navegador, a la salida elegida en la app (`setSinkId`) y con el volumen de la música.
Solo si la música va a un parlante de red (HomePod, Cast, DLNA) la nota pasa por el motor
(`motor.tocarSonido`), porque es el único que llega ahí. `paginas/ensayo.js` le pasa esas tres
cosas con `ponerSalida({ dispositivo, volumen, porMotor })`.

### Modo manual (0.8.6)

Pedido de Martin para entrenar el oído. Abajo a la izquierda: **Automático | Manual**
(se recuerda en `afinador.modo`). En Manual el micrófono se cierra y se ocultan sus controles;
cada clic en una cuerda **solo** hace sonar su nota (no fija ni marca nada), la tarjeta se ilumina
mientras suena y el medidor muestra la nota y su frecuencia. Todo vive en `tocarManual()` y
`ponerModo()` de `paginas/ensayo.js`.

### Guitarra bajita (0.10.3)

El afinador ignoraba todo lo que llegara bajo un volumen fijo, y un micrófono de notebook (que aquí se abre sin el
volumen automático de Windows) entrega la guitarra más bajo que eso. Ahora ese límite es casi cero: el ruido de la pieza
lo descarta la claridad de la nota (`CLARIDAD_MINIMA`), que también se bajó un poco para que una cuerda que quedó
sonando no tape a la siguiente. Se probó comparar con el ruido de la pieza, pero tomaba la guitarra como ruido y
quedaba sordo después de la primera cuerda.

La rayita del botón «Escuchando» muestra cuánto entra por el micrófono: si no se mueve al tocar, el problema es el
micrófono elegido o Windows, no la detección.

**Si oye la primera cuerda y después nada**, son los filtros de voz del notebook (pasó en el de Martin, un Acer): creen
que la cuerda es ruido y la borran antes de que llegue a la app. Se apagan en Configuración › Sistema › Sonido › el
micrófono › Mejoras de audio, y en la app del fabricante si tiene reducción de ruido.
La app no puede saltárselos: WebView2 ya abre el micrófono en el modo «sin procesar» de Windows si el equipo lo acepta
(`AUDCLNT_STREAMOPTIONS_RAW` en `audio_low_latency_input_win.cc` de Chromium), pero ese modo deja puestos los filtros que
el fabricante marca como permanentes. Quedaría probar el modo exclusivo de WASAPI desde Go, que ocupa el micrófono
para la app sola.

## Mover las secciones (0.10.11)

Las secciones de la barra lateral se cambian de orden arrastrándolas, con **Alt + ↑ ↓** sobre la enfocada o con clic derecho
(Subir, Bajar, Orden original). `orden-secciones.js` guarda el orden en `localStorage secciones.orden`; una sección nueva de la app
aparece al final. **Ctrl + 1, 2, 3…** sigue el orden que se ve. Esc cancela mientras se arrastra.

## Eliminar canciones (0.10.12)

Basurero en las filas de «Ver canciones» y «Por canción», y «Eliminar de la Colección…» en el clic derecho, también en las listas
(ahí la fila no lleva basurero, porque la × ya quita de la lista). Siempre pregunta.

- **Go** (`biblioteca/eliminar.go`): manda el archivo a la Papelera y después lo saca de la base. Con solo sacarlo de la base, el
  vigilante lo volvería a agregar. Si tiene gemelo FLAC, se van los dos. Si el archivo está ocupado insiste unos 2 segundos, y si
  no se puede, la canción queda como estaba.
- **Papelera** (`papelera_windows.go`): `SHFileOperationW`. Solo los discos fijos tienen; en un USB o una carpeta de red Go responde
  `ErrSinPapelera` y la ventana avisa que se borra para siempre. En Linux usa `gio trash`.
- **Se pierde**: escuchas, estrellas, listas, acordes detectados, letra traducida y pista de karaoke. **Se queda**: su hoja del
  Cancionero y su línea en el historial de Agregar. Al recuperar el archivo, la canción vuelve como nueva.
- **Interfaz** (`coleccion/eliminar.js`): antes de borrar la saca de la cola (`reproductor.quitarCancion`); si sonaba, sigue la próxima.

## Etiquetas mal escritas (0.10.13)

Al guardar un MP3, `bogem/id3v2` vuelve a armar todos sus textos, y a los que están en UTF-16 les deja un byte de más. El lector de la
Colección (`dhowden/tag`) rechaza entonces el archivo entero, y la canción quedaba con el nombre del archivo como título y el de la
carpeta como disco. Lo provocaba la app al guardar una letra. Se corrige en los dos lados:

- **Escribir**: `guardarMP3` (`metadatos/mp3.go`) arma a mano los marcos en UTF-16. Todo lo que guarde un MP3 debe pasar por ahí, nunca por `Save`.
- **Leer**: si el lector principal falla, `leerDeRespaldo` (`biblioteca/lector.go`) usa el del editor. No hace falta reescribir los archivos.
- **Lo que ya había entrado mal** se vuelve a leer una sola vez (`repasarMalLeidas`, ajuste `lectura.repaso`).

Una canción cuyo archivo no dice el disco queda en **«Sin disco»** de su artista (`sinDisco` en `lector.go`), no en el nombre de su
carpeta. Vale también al ordenar los archivos. Los discos que se llamaban como la carpeta se renombran en su lugar,
y si la carpeta juntaba a varios artistas y su nombre dice algo («Anime»), sus canciones quedan además en una lista.

## Novedades y registro de cambios (0.10.12)

`frontend/js/novedades/versiones.js` tiene lo que cambió en cada versión publicada. Es la única fuente de:

- **La ventana de novedades** (`ventana.js`), la primera vez que se abre una versión nueva. Si se saltaron varias, muestra todas.
  Go recuerda la última vista (`internal/app/novedades.go`); en una instalación nueva no aparece.
- **Ajustes › Registro de cambios** (`registro.js`), por etapas (`ETAPAS`, en el mismo archivo).

**Cada versión nueva se agrega arriba**, con el mismo número y nombre de `version.go`, y cada cambio con ícono, título y texto. Se
escribe para Martin, sin tecnicismos. Si falta, `novedades.test.js` falla y «Publicar» se detiene. Las versiones que no se publicaron
no llevan entrada: lo suyo va en la siguiente que sí.

## Barra de reproducción: ±5 segundos, artista y disco (0.8.7)

- Los botones a los lados de ▶ retroceden o adelantan 5 segundos (`reproductor.adelantar`), sin salirse de la canción.
- El **disco** abre ese disco en la Colección con sus canciones (`#/musica/coleccion/<id>`).
- El **artista** abre la Colección filtrada por él (`#/musica/coleccion/artista:<nombre>`), donde
  «Por canción» muestra todas sus canciones juntas. Si solo aparece como invitado y no tiene discos
  propios, se busca su nombre y se muestran directamente sus canciones.

## Teclado (0.8.7)

Toda la app se maneja sin mouse. Las flechas mueven el foco (el borde mostaza) y los atajos
funcionan en cualquier página mientras no estés escribiendo.

| Moverse | |
| --- | --- |
| ← ↑ ↓ → | Ir a lo más cercano hacia ese lado. En una fila, → entra a sus botones y ← vuelve |
| Intro | Pulsar lo enfocado (en una canción: que suene) |
| O, Mayús + F10 o la tecla Menú | Menú de clic derecho de lo enfocado |
| Inicio, Fin, Re Pág, Av Pág | Primera, última, 10 arriba, 10 abajo (en el Cover Flow, 5) |
| F6, Mayús + F6 | Saltar entre barra lateral, página, cola y barra de reproducción |
| Esc | Cerrar el menú, la cola, el karaoke o la ventanita |
| Alt + ←, Alt + → | Página anterior o siguiente |
| Ctrl + 0 | Inicio del área |
| Ctrl + 1, 2, 3, 4 | Secciones del área (Colección, Descubridor, Ensayo, Agregar) |
| Alt + 1, 2, 3, 4 | Áreas (Música, Videojuegos, Biblioteca, Cartelera) |
| Ctrl + Tab | Pestaña siguiente (Discos y Listas, por ejemplo); con Mayús, la anterior |
| Ctrl + F o / | Buscar; Intro baja a los resultados |
| Ctrl + , | Ajustes |
| Alt + ↑, Alt + ↓ | En una lista: mover la canción de lugar. En la barra lateral: mover la sección |
| F11 | Pantalla completa |
| F1 | Ver esta lista en la app (`js/teclado/ayuda.js`); F1 o Esc la cierra |

| Lo que suena | |
| --- | --- |
| Espacio | Reproducir o pausar |
| Mayús + ←, Mayús + → | Retroceder o adelantar 5 segundos |
| Ctrl + ←, Ctrl + → | Canción anterior o siguiente |
| Ctrl + ↑, Ctrl + ↓ | Volumen |
| M | Silencio |
| F | Favorita la que suena (Mayús + F: la enfocada) |
| A, R | Aleatorio, repetir |
| Q, L, K, S | Cola, letra, karaoke, sonido |

| Metrónomo (solo mientras se ve) | |
| --- | --- |
| P | Iniciar o detener |
| T | Marcar el tempo (Tap) |
| +, − | Subir o bajar el tempo de a 1 (se pueden mantener apretadas) |

| Acordes (solo mientras se ven) | |
| --- | --- |
| P | Escuchar el acorde |

| Tablaturas (con el foco en la hoja) | |
| --- | --- |
| 0 a 9 | Traste; dos cifras seguidas (menos de 0,9 s) son un solo traste, hasta 24 |
| ← →, ↑ ↓, Inicio, Fin | Pulso, cuerda, principio y final del compás |
| +, − | Duración más corta o más larga |
| . (punto), T, R | Puntillo, tresillo, silencio |
| H, S, Mayús + S | Ligado, slide, entrar deslizando |
| B, Mayús + B, V | Bend (1 tono, ½, 1½, ninguno), con vuelta, vibrato |
| P, D | Palm mute, dejar sonar: en el pulso o en los compases elegidos |
| X, U | Nota apagada, seguir sonando desde el pulso anterior |
| Supr, Retroceso, Insert | Borrar la nota, borrar el pulso, insertar un pulso |
| Intro | Agregar un compás |
| C | Partes, repeticiones y tempo del compás |
| A | Acorde del diccionario |
| , (coma) | Repetir el pulso anterior y avanzar |
| Mayús + ↓ ↑ | Rasgueo; en un lugar libre, repite el acorde y avanza |
| Ctrl + Z, Ctrl + Y | Deshacer, rehacer |
| Espacio | Escuchar o detener (fuera de la hoja, P) |
| Ctrl + V | Pegar una tablatura escrita como texto, después del compás del cursor |
| Mayús + ← → | Elegir los compases que se repiten (en la hoja no adelantan la música) |
| Ctrl + A | Elegirlos todos |
| L, M, E | Repetir, metrónomo, cuenta de entrada |
| Esc | Detener, quitar el tramo o salir de la hoja, en ese orden |

Cómo está hecho (`js/teclado/`):

- **Nada se programa página por página.** `foco.js` mira qué hay en pantalla y elige lo más cercano
  hacia la flecha (`geometria.js`, pura y con pruebas). Una página nueva funciona sola; solo las filas y
  tarjetas que no son botones de verdad se declaran en `FILAS` y `TARJETAS`.
- **El foco no se pierde.** Las tablas se dibujan de nuevo cada vez que cambia la canción, y eso borra el
  elemento enfocado. `foco.js` recuerda su lugar y, con un `MutationObserver`, se lo devuelve al que
  aparece ahí. Lo mismo hace entrar el foco a los menús y volver al cerrarlos.
- Con el mouse nada de esto actúa: se enciende con la primera tecla y se apaga con el primer clic.
- **Espacio siempre es reproducir/pausar**, aunque haya un botón enfocado (los botones se pulsan con
  Intro). Las excepciones son los menús, las ventanitas, las casillas y la hoja de una tablatura.
- ← → mueven el Cover Flow solo si el foco está en él o en ninguna parte.

## Ensayo › Metrónomo (v0.9, 0.8.8)

| Archivo | Qué hace |
|---|---|
| `js/ensayo/metronomo.js` | Los compases, el tempo a golpes, el dibujo del sonido y la clase `Metronomo` que lo toca. Sin Go ni pantalla, para reutilizarlo en el Remoto. |
| `js/ensayo/metronomo-ajustes.js` | Lo que comparten la pantalla de la app y la del Remoto: qué se recuerda y el dibujo de las subdivisiones. |
| `js/paginas/metronomo.js` | La pantalla: botones, luces y lo que se recuerda (`localStorage`, clave `metronomo`). |

**Por qué no se atrasa.** Lo fácil sería lanzar cada golpe con un temporizador, pero esos se atrasan
varios milisegundos cuando la app está ocupada. Aquí se arma un audio con cada golpe ya puesto en su
muestra exacta y se deja correr: el tiempo lo lleva la tarjeta de sonido. Grabado en el navegador a
120 BPM, todos los golpes salieron a 500,00 ms.

**Por qué es un WAV de una hora.** Como la nota del Afinador, suena en un elemento `<audio>` (Web Audio
no se oía ahí en el Windows de Martin). Repetir un WAV corto deja un hueco en cada vuelta; por eso el
archivo dura una hora. No ocupa esa memoria: es un `Blob` hecho con la misma vuelta de unos 8 segundos
repetida cientos de veces, y el navegador guarda la vuelta una sola vez.

**Al cambiar algo mientras suena** se arma otro WAV y entra en el mismo punto del compás en que iba el
anterior; el golpe del cambio puede correrse unos 20 ms y los siguientes ya van exactos.

**Las luces** leen el reloj del audio (`posicion`), no uno aparte. Con un parlante de red (HomePod, Cast,
DLNA) el sonido va por el motor (`motor.tocarSonido`) y llega con el retraso del parlante: ahí las
luces van adelantadas.

- El tempo (30 a 300) cuenta los pulsos que se ven: en 6/8 y los otros «/8» son corcheas.
- Clic en un pulso: acento → normal → silencio. Cada compás recuerda los suyos.
- El volumen propio se multiplica por el de la música, para equilibrarlo al tocar sobre una canción.
- Se calla al salir de la pestaña.
- Para agregar un compás o un sonido basta una línea en `COMPASES`, o en `SONIDOS` y `muestrasGolpe()`.

## Ensayo › Acordes (v0.9, 0.8.10)

El diccionario no es una lista guardada: **cada acorde se calcula** con las notas de la afinación
elegida. Por eso funciona igual en guitarra, ukelele y bajo, en las 29 afinaciones de fábrica y en las
plantillas propias del Afinador.

| Archivo | Qué hace |
|---|---|
| `js/ensayo/acordes.js` | Los tipos de acorde, los nombres, las posiciones y reconocer lo que se pisa. Sin Go ni pantalla: lo reutilizará el Cancionero. |
| `js/ensayo/diagrama.js` | El dibujo (SVG) de una posición. |
| `js/ensayo/cuerda.js` | `tocarAcorde()`: todas las cuerdas en un solo WAV, cada una un poco después de la otra. Suena por el mismo camino que la nota del Afinador. |
| `js/paginas/acordes.js` | La pantalla: filtros, buscador, tarjetas, panel del acorde y editor. |

**Cómo se eligen las posiciones** (`posiciones()`):

1. Un tipo es una lista de grados (`TIPOS`): m7 es 1, ♭3, 5, ♭7. Con la raíz salen sus notas.
2. Se recorre el mástil. En cada lugar, cada cuerda puede ir muda, al aire o pisada en alguno de los
   4 trastes que alcanza la mano, siempre que la nota sea del acorde.
3. Se bota lo que no tiene las notas necesarias (la quinta se puede omitir en los acordes de 4 o más
   notas) y lo que pide más de 4 dedos, contando la cejilla como uno (`digitar()`).
4. A lo que queda se le pone un **costo**: sube con el traste, los dedos, la cejilla, estirar la mano y
   las cuerdas mudas entremedio. Si la nota más grave no es la raíz, solo se usa cuando no hay otra.
5. Las formas que todos conocen (`CLASICAS`: las de E, A, Cadd9…) tienen rebaja, para que F sea 133211 y
   no una equivalente rara.

Se muestran las 8 mejores. Si una posición sale en mal lugar, se cambian los pesos de `evaluar()` o se
agrega su forma a `CLASICAS`; las pruebas (`acordes.test.js`) cuidan que las conocidas no se muevan.

- En el ukelele, con 5 notas y 4 cuerdas, se omite la raíz (C9 es 0201), como en los cancioneros.
- **Buscador**: entiende cifrado y español (`F#m7/C#`, `Solm`, `La7`). El bajo cambiado va con `/`.
- **Nombres**: cada tipo usa la escritura más simple (D♭ mayor, pero C♯m); la otra se ve al lado.
- **Agregar acorde** parte de la posición que se está viendo. El nombre se reconoce solo hasta que se
  escribe otro. Un acorde propio vale para la afinación en que se creó y sale junto a los demás de su nota.
- Con «Todas» y «Todos» son 336 acordes: primero salen los nombres y los dibujos se calculan de a poco
  (8 ms por cuadro), para no trabar la app.
- Tecla **P**: escuchar. Se usa el mismo La de referencia del Afinador.
- Para agregar un tipo basta una línea en `TIPOS`.

Se recuerda en `localStorage`: `acordes` (instrumento, afinación de cada uno, nota y tipo),
`acordes.favoritos` y `acordes.propios`.

## v0.9 cerrada (0.9.0)

Ensayo completo para esta versión: Afinador (0.8.1 a 0.8.6), Metrónomo (0.8.8) y Acordes (0.8.10). También
entraron Favoritas y el control por teclado (0.8.7) y el Remoto al día, con el Afinador con micrófono en su
propia página (0.8.9). Sigue la v0.10, el Cancionero, que usa `js/ensayo/acordes.js` y `diagrama.js`.

## Cancionero (v0.10)

### Arreglo previo: FLAC que quedaban abiertos (0.9.1)

Al medir el volumen de un FLAC (`biblioteca/sonoridad.go`), el archivo quedaba abierto un rato: el `Close()` de
`mewkiz/flac` no lo cierra. Mientras tanto, Windows no dejaba guardar sus metadatos («está abierto en otro
programa»). Ahora la app abre y cierra el archivo ella misma y le pasa a la biblioteca solo la lectura
(`os.Open` + `flac.New`). **No uses `flac.ParseFile` ni `flac.Open` de mewkiz.** Lo cuida `TestMedirCierraElArchivo`.

### Canción con acordes (0.9.2)

La pantalla es `js/paginas/cancionero.js`: a la izquierda la lista (se oculta con ‹) y a la derecha la canción.

- **Una «hoja»** es una canción del Cancionero: letra, acordes, tono, cejilla y velocidad (`biblioteca/cancionero.go`,
  migración 12). Puede venir de la Colección (parte con su letra) o ser propia, sin archivo. Si el archivo de música
  se borra, la hoja queda; si vuelve, se reúnen por título y artista.
- **El texto va en ChordPro**: `[Am]La lluvia pinta el [F]patio`; una línea `[Coro]` es un título. Todo lo que lee,
  escribe o transpone está en `js/ensayo/cancion.js`, sin pantalla y con pruebas.
- **Se guarda como suena.** Lo que se ve es `guardado + tono − cejilla`, y al editar se deshace esa cuenta. Por eso
  mover la cejilla cambia las posturas, pero no la canción.
- **Editar** (`js/ensayo/editor-hoja.js`, desde la 0.10.5): la letra se escribe ahí mismo, como en cualquier texto. Los
  acordes van en el renglón de arriba: un clic pone uno, otro clic lo cambia y se arrastran. El menú ofrece los de la
  canción y los del tono. Al cambiar la letra, cada acorde sigue a su palabra (`cambios-linea.js`). «[Coro]» o el
  botón «Parte» agregan un título. Con el teclado: Ctrl + K, Supr y Alt + ← → (F1). «Editar como
  texto…» sirve para pegar: los acordes en su propio renglón se convierten solos (`pegar.js`).
- **Deslizar** (`js/ensayo/deslizador.js`, tecla D): aparece solo si la canción no cabe. Parte con la velocidad que
  alcanza para lo que dura la canción; si Martin la cambia, se recuerda en esa hoja.
- Si suena la canción y su letra tiene tiempos, se marca la línea que va (`guion.js`).

### Buscador y cancioneros (0.9.3)

`js/ensayo/filtros-cancionero.js` filtra por texto, artista, género, tono y acordes. Los acordes se comparan como
**posturas** (con la cejilla puesta): «Solo estos» con `Am F C G` muestra lo que se toca con esos cuatro. Los
cancioneros propios se eligen, crean, renombran y borran en el mismo botón; borrar uno no borra sus canciones.

### Acordes desde el audio (0.9.4)

`internal/acordes` escucha la canción y devuelve tramos `{t, a}` («desde el segundo 12,4 suena Am») y el tono. Desde la
0.10.2 lo hace con un modelo: ver «Detector con modelo (0.10.2)».

- **En segundo plano** (`musica/acordes.go`): una canción a la vez, primero la que suena o la recién agregada al
  Cancionero, y después las más escuchadas. Se apaga en Ajustes › «Detectar acordes solos».
- **Se guarda en `acordes_detectados`** (migración 13), una vez por canción. Si el detector mejora, sube
  `versionDetector` (`biblioteca/acordes_detectados.go`) y todas se escuchan de nuevo.
- **Es un borrador.** Al agregar una canción al Cancionero, `borradorDetectado` (`cancion.js`) pone cada acorde sobre la
  palabra que se canta, si la letra tiene tiempos. Nunca reemplaza solo algo que Martin escribió; «Detectar acordes»
  (menú ⋯) lo hace si se pide, y pregunta antes.
- **Al reproducir** (`js/ensayo/acorde-actual.js`) se marca el diagrama del acorde que suena. En la barra de abajo, la
  púa abre la canción en el Cancionero (hasta la 0.10.4 mostraba el acorde).
- MP3 y FLAC se decodifican en un solo lugar para esto y para el volumen: `recorrerAudio` (`biblioteca/sonoridad.go`).

### Modo escenario (0.9.5)

`js/ensayo/escenario.js`, botón «Escenario» o tecla E: pantalla completa, sin barra lateral, fondo oscuro y letra
grande. Si suena la canción y su letra tiene tiempos, sigue la línea; si no los tiene, se desliza mientras suene; sin
música, se desliza con el botón o la tecla D. Espacio parte o detiene, + y − cambian el tamaño, Re Pág y Av Pág pasan
de página (sirven con un pedal) y Esc cierra. Los controles se esconden a los 3 segundos.

## v0.10 cerrada (0.10.0)

Cancionero completo para esta versión: canción con acordes (0.9.2), buscador y cancioneros (0.9.3), detección desde el
audio (0.9.4) y modo escenario (0.9.5). Sigue la v0.11, Tablaturas.

## Tiempo de ensayo (0.10.1)

El inicio de Música muestra el ensayo de la semana, la racha y «Las más ensayadas».

- **Medir** (`js/ensayo/tiempo.js`): la clase `Cuenta` lleva la cuenta sin pantalla ni relojes, y `TiempoEnsayo` la une
  a la app. `paginas/ensayo.js` le avisa qué herramienta se ve; la lista `CUENTAN` dice cuáles suman (el Afinador no). El Cancionero le dice además qué canción está abierta.
- **Pausa** tras 10 minutos sin mouse ni teclado. Esos minutos ya se habían guardado, así que se mandan en negativo.
  Cada herramienta puede evitarla con `tiempoEnsayo.mientras`: el metrónomo sonando, la letra avanzando, o sonando la
  canción que está abierta (otra música no, porque «Seguir sonando» inflaría el tiempo).
- **Guardar** (`biblioteca/ensayo.go`, tabla `ensayo`, migración 14): una fila por día, herramienta y canción. Se guarda
  cada 30 segundos y al salir. Si se borra la canción, su tiempo sigue en la semana y la racha.
- **Mostrar** (`ensayoDelInicio`): la semana son hoy y los 6 días anteriores, completos, igual que la escucha. La racha
  pide 10 minutos por día; si hoy faltan, llega hasta ayer. Lo que no tiene datos no se muestra.
- **Costo**: fuera de Ensayo, minimizada o en pausa no hay ningún reloj. En Ensayo hay uno, y el mouse solo anota la
  hora (menos de 0,1 µs). Con un año de ensayo diario, el inicio pasó de 6 a 8,5 ms. Lo cuidan las pruebas de `tiempo.test.js`.
- **Portada de una canción propia**: menú ⋯ › «Cargar portada…». Quedan solo las dos miniaturas de siempre.

## Detector con modelo (0.10.2)

Reconoce 14 tipos de acorde: mayor, menor, 7, maj7, m7, m(maj7), 6, m6, sus2, sus4, dim, dim7, m7♭5 y aumentado. No
dice el bajo: un G/B sale como G. Sigue siendo un borrador.

- **El modelo es BTC** ([Park y otros, 2019](https://github.com/jayg996/BTC-ISMIR19), licencia MIT en
  `LICENCIA-BTC.txt`): mira 10 segundos a la vez, y ese contexto es lo que le permite acertar. Va dentro del .exe
  (`btc.bin`, 6 MB) y corre en Go puro, sin tarjeta de video, descargas ni ONNX.
- **Dónde está cada cosa** (`internal/acordes`): `espectro.go` pasa el audio a una escala musical, `modelo.go` hace las
  cuentas de la red y `secuencia.go` elige los acordes y el tono. `sumar4_amd64.s` es la única operación en
  ensamblador; `sumar4.go` es la misma en Go, para entenderla.
- **La perilla** es `empuje` (`secuencia.go`): más alto encuentra más acordes complejos, pero inventa más.
- **Costo**: unos 4,5 s por canción en un núcleo, contando leer el MP3. Escuchar 2.342 canciones toma unas 3 horas, una vez.

**Por qué este y no otro.** Se comparó con 15 canciones de la Colección que tienen acordes anotados por músicos
([McGill Billboard](https://github.com/boomerr1/The-McGill-Billboard-Project)), casi todas rock y pop en inglés:

| | Mayor o menor bien | Complejos con su nombre exacto |
|---|---|---|
| Detector anterior (cálculo propio) | 63 % | 0 % |
| **Solo el modelo** | **77 %** | **36 %** |
| Los dos combinados | 77 % | 32 % |

También se probó quitar la voz antes con la IA del karaoke: no cambia el resultado y toma 2 minutos por canción.
**Cuidado al comparar detectores**: un examen con los tiempos puestos por uno de ellos lo favorece a él. Hay que usar
acordes y tiempos anotados por personas.

## Buscar acordes (0.10.4)

En el Cancionero, ⋯ › «Buscar acordes en internet…» (o el botón al editar). La app abre el navegador con la búsqueda y una
ventana para pegar; Martin elige la página, copia y pega. **No los baja sola a propósito**: los sitios de acordes no lo
permiten.

1. **Entender lo pegado** (`js/ensayo/pegar.js`): los acordes en el renglón de arriba pasan a ChordPro, se sacan las
   tablaturas y los datos sueltos («Capo: 2»), y se traducen las formas de escribir de cada sitio: A7(4) es A7sus4.
2. **Ponerlos en el tono de la grabación** (`acordes.Escuchada.Tono`): se prueban los 12 tonos y se elige el que mejor
   calza. Se ven siempre las posturas que traía la página: si la canción suena más arriba, se pone la cejilla sola; si
   suena más abajo (guitarra en Mi♭), se corre el tono. Una canción propia usa la cejilla que anote la página.
3. **Ubicarlos en el tiempo** (`acordes/ubicar.go`): el modelo decide cuándo se pasa de un acorde al siguiente. Puede
   saltarse uno que no suena y esperar en partes que la hoja no trae. Se hace la primera vez que la canción suena, toma
   unos segundos y se guarda (`hojas.ubicacion`, migración 15); si cambian los acordes, se repite.
4. **El guion** (`js/ensayo/guion.js`): junta eso con la letra sincronizada, que se compara palabra por palabra porque
   cada página corta las líneas a su manera. «[Coro]» sin nada debajo repite el coro. Con el guion, la hoja y el modo
   escenario marcan la línea y el acorde que suena.

**Qué tan bien anda**, con 15 canciones anotadas por músicos y los acordes correctos: ubica el 87 % a menos de 1 segundo si
hay letra con tiempos, y el 70 % sin ella. El tono salió bien en las 15, y en 14 con hojas a las que se les
quitó un trozo y se les cambió 1 de cada 10 acordes. Si una hoja no calza, avisa (`CALZA` en `cancionero.js`), pero
reconoce solo unas 3 de cada 4 hojas equivocadas.

## Letra traducida (0.10.5)

En el panel de la letra, «Traducir» muestra cada línea en español debajo, entre paréntesis. Se recuerda si está puesto, y
entonces se traduce sola la canción que suene con el panel abierto.

- **Traduce DeepL** (`internal/traducir`), con la clave que Martin pega en Ajustes. El plan gratis da 500.000 caracteres al
  mes. La letra se manda a DeepL; nada más de la Colección. Idea tomada de su traductor de libros (Proyecto EPUB).
- **Cada letra se traduce una vez** y queda en `traducciones` (migración 16), junto a una huella de la letra: si cambia, se
  traduce de nuevo.
- **Para no gastar**: las líneas repetidas se mandan una sola vez, y una letra que ya parece estar en español no se
  manda (`YaEnEspanol`). La letra completa va como contexto, que DeepL no cobra.
- **La clave** se prueba al guardarla, queda en la base local y nunca vuelve a la interfaz. Ajustes muestra el uso del mes.

## Tablaturas (v0.11)

### Escribir y escuchar (0.10.9)

Ensayo › Tablaturas: a la izquierda la lista (se oculta con ‹) y a la derecha la hoja, igual que el Cancionero. Es un
editor propio, sin bibliotecas: alphaTab muestra y toca, pero no edita, y se usará solo para abrir archivos de Guitar Pro.

| Archivo | Qué hace |
| --- | --- |
| `js/ensayo/tablatura.js` | La tablatura y la clase `Editor`: cursor, escribir, borrar, deshacer. También `guionDe()`, en qué segundo va cada pulso. Sin pantalla ni sonido. |
| `js/ensayo/tablatura-dibujo.js` | `disponer()` reparte los compases en filas y `svgFila()` dibuja una. |
| `js/ensayo/tablatura-sonido.js` | `mezclar()` arma el audio y la clase `Toque` lo toca. |
| `js/paginas/tablaturas.js` | La pantalla: une lo anterior con el teclado, los botones y la base. |
| `biblioteca/tablaturas.go` | Guardar, leer y borrar (tabla `tablaturas`, migración 19). |

- **Cómo se guarda.** Una tablatura es una lista de compases; un compás, una lista de pulsos; un pulso, lo que se toca de
  una vez: `{ d: 8, n: [[1, 3]] }` es una corchea con el traste 3 en la cuerda 1. La cuerda 0 es la más grave, como en
  las afinaciones. `n` vacío es un silencio, `p` puntillo y `t` tresillo. Va como JSON en la columna `contenido`.
- **Duraciones en «partes».** Una negra son 960, y así un tresillo o un puntillo dan números enteros.
- **El cursor** puede estar sobre un pulso o en el lugar libre después del último; ahí, escribir crea un pulso con la
  duración elegida o, si no cabe, con la más larga que quepa. → al final del último compás agrega otro.
- **Compases mal contados**: si le falta, su número va en mostaza y al tocar se completa con silencio; si le sobra, en
  rojo y dura lo que tenga.
- **Deshacer** guarda la tablatura completa antes de cada cambio (hasta 200). El tempo no entra.
- **Cambiar la afinación** conserva los trastes. Con otra cantidad de cuerdas se calza desde la 1ª, y avisa si alguna
  nota quedó sin cuerda.
- **Dibujar solo lo que cambia.** Cada fila es un SVG y se reemplaza únicamente si su texto cambió; el cursor y la línea
  de lo que suena van encima. Con 200 compases, una nota toma unos 11 ms, y 40 si se corren todas las filas.
- **Sonido.** Como el Metrónomo, se arma un WAV con cada nota en su muestra exacta (sonido de `cuerda.js`) y la línea
  sigue el reloj de ese audio. Cada nota se apaga al terminar su duración. Parte desde el cursor.
- **Tiempo de ensayo**: cuenta como `tablaturas`, y mientras suena no se pausa.
- `js/ensayo/llenar-pantalla.js` es el ajuste de alto que ya tenía el Cancionero, ahora compartido. De paso se corrigió
  un aviso de tamaño («ResizeObserver loop») que quedaba en `errores.log`.

### Practicar (0.10.10)

- **Velocidad**, de 25 a 150 % del tempo, sin cambiar el tono: el audio se arma de nuevo con otros tiempos, no se estira.
- **Tramo**: compases enteros. Se elige arrastrando, con Mayús + clic o con Mayús + ← →, y queda repitiendo. Con un tramo,
  siempre se parte de su principio; un clic fuera o Esc lo quitan. «Repetir» sin tramo repite todo.
- **Metrónomo**: usa los acentos, el sonido y el volumen que estén puestos en Ensayo › Metrónomo. **Entrada** cuenta un
  compás antes de partir, con los acentos de fábrica, y no se repite en cada vuelta.
- **Cómo suena** (`tablatura-sonido.js`): un solo audio con tres partes pegadas: la entrada, la tablatura desde donde se
  parte y la vuelta repetida hasta una hora (el mismo truco del Metrónomo, que no ocupa esa memoria). Por eso no hay
  hueco entre vueltas, y el metrónomo va dentro del mismo audio. `lugarDelAudio()` traduce el reloj a un punto de la tablatura.
- **Cambiar algo mientras suena** no lo detiene (solo editar lo hace): lo anterior sigue hasta que lo nuevo está listo, y
  `mismoLugar()` dice por dónde seguir.
- **Qué se recuerda**: metrónomo y entrada. La velocidad y el tramo parten de cero al abrir otra tablatura.

### Pegar una tablatura (0.10.14)

«Nueva tablatura» › «Pegar tablatura…»: a la izquierda se pega el texto y a la derecha se ve cómo queda. También con
Ctrl + V en la hoja, que agrega los compases después del actual. Lo entiende `js/ensayo/tablatura-pegar.js`:

1. **Encontrar los renglones**: los que son casi puros guiones, números y barras. Letra, acordes y títulos se saltan. Se
   juntan de a 4, 5, 6 o 7 cuerdas, según lo que más se repita.
2. **Afinación**: por las letras del comienzo (D A D G B e es Drop D) o por «Tuning: …». Sin letras, la estándar de esa
   cantidad de cuerdas. Si la cuerda grave viene arriba, se da vuelta.
3. **Notas**: lo que va en la misma columna suena junto. 5h7 y 5p3 son ligados; 5/7, 7\5 y 5s7, slides. En 7b9 el 9 no se
   pulsa: dice cuánto se estira. 7b9r7 vuelve, 7~ es vibrato, x es
   una apagada y (7) es la misma nota que sigue sonando. «P.M.---» y «let ring---» se leen del renglón de arriba. Las técnicas que el editor aún no tiene se saltan, y la ventana dice cuáles.
4. **Ritmo**: el texto no lo trae. `cuadricula()` busca, en cada compás, qué figura calza con el espacio entre los números.
   Con tablaturas parejas acierta; con las escritas a ojo es una aproximación, y se corrige con + y −. El compás se
   elige en la ventana, o se toma del texto si dice «Time: 3/4».
5. **Estructura**: |: :|, x4 al final del renglón, [Coro] antes del sistema, «Tempo: 120» y los acordes del
   renglón de arriba, que quedan en el pulso más cercano.

### A la par de la letra (0.10.14)

- **El enlace** es la columna `hoja_id` de `tablaturas` (migración 20). Una canción del Cancionero puede tener varias; si se
  borra la canción, sus tablaturas quedan. Se enlaza desde cualquiera de los dos lados.
- **En el Cancionero**, el botón «Tablatura» (T) la muestra al lado de la letra, o abajo si no hay ancho. Es
  `js/paginas/visor-tablatura.js`: se escucha (P, o un clic en un compás) y se practica igual que en el editor: velocidad,
  tramo, metrónomo y entrada. Con el foco en ella valen Espacio, ← →, Mayús + ← →, L, M y E. Para editarla se abre en Tablaturas.
- **La práctica es una sola** (`js/paginas/practica-tablatura.js`): la clase `Practica` lleva el sonido, el tramo, los
  controles y el mouse, y la usan el editor y el visor. Se crea una por cada tablatura que se abre.
- **Cejilla**: los números se cuentan desde la cejilla de la canción, como las posturas. Por eso no cambian, pero suena más
  agudo (`subeLaCejilla()`); el bajo no la usa. El tono de la canción no cambia la tablatura.
- Si se elige una tablatura que ya es de otra canción, se pregunta antes de pasarla.
- **Tiempo de ensayo**: practicar una tablatura enlazada cuenta para esa canción en «Las más ensayadas».
- `js/ensayo/tablatura-hoja.js` (la tablatura puesta en la página) y `js/ensayo/salida-musica.js` (por dónde suena) los
  comparten el editor, el visor y la ventana de pegar.

### Ligados y slides (0.10.14)

- **Cómo se guarda**: la técnica va en la nota de donde sale, `[cuerda, traste, "h"]`. `h` = ligado a la nota que sigue en esa
  cuerda (hammer-on si sube, pull-off si baja), `s` = slide a la que sigue o, si no hay, que cae, y `e` = entra deslizando.
  Se puede poner antes de escribir la nota de llegada. `destinoDe()` dice cuál es: la del pulso siguiente, aunque sea otro compás.
- **Voces**: `guionDe()` entrega además `voces`, lo que hace cada cuerda: las notas unidas se pulsan una sola vez.
- **Sonido** (`tablatura-sonido.js`): en un ligado la cuerda sigue vibrando y solo cambia de altura: la nota nueva
  parte con el ataque ya pasado, más el golpe del dedo, y se apaga más lento. En un slide, la misma
  cuerda se lee más rápido o más lento, como una cinta, y sube casi por escalones porque pasa por los trastes (`alturaEn()`).
  Los valores para ajustarlo a oído están arriba: `LIGADO`, `POR_TRASTE` y `CAIDA`. Una prueba mide que la nota de llegada quede afinada.
- **Dibujo**: arco con H o P, y una raya entre los números. Si la nota de llegada está en otra fila, llegan hasta el borde.

### Bends y vibrato (0.10.14)

- **Cómo se guarda**: en la misma técnica de la nota, `b1`, `b2` o `b3` (½, 1 o 1½ tonos), con `r` si vuelve, y `v` si vibra. Se
  juntan: `b2rh` es un bend de un tono con vuelta, ligado a la nota que sigue. `leerTecnica()` y `escribirTecnica()` traducen.
- **Sonido**: `estiraEn()` dice cuánto está estirada la cuerda en cada momento, y se suma a la altura del slide. El bend sube
  parejo, sin escalones, porque el dedo no cambia de traste. El vibrato va de la nota hacia arriba y vuelve, como en la guitarra;
  sobre un bend, hacia abajo. Se ajustan en `BEND` y `VIBRATO`, y una prueba mide que el bend llegue afinado.
- **Dibujo**: una flecha con los tonos, y una ola. Si además hay ligado, su arco va por abajo.
- Un bend y un slide no van en la misma nota.

### Mano derecha (0.10.15)

- **Cómo se guarda**: en la técnica de cada nota, `m` palm mute, `d` dejar sonar, `x` apagada y `l` unida a la que sigue. Palm
  mute y dejar sonar no van juntos, y se ponen de a pulsos o en todo el tramo elegido (`alternarMarca()`).
- **Ligadura de duración** (`l`): la nota que sigue es la misma, no se pulsa y se ve entre paréntesis. U la crea desde el
  pulso nuevo, copiando las notas del anterior (`unirConAnterior()`). No es el ligado de la H, que cambia de nota.
- **Dejar sonar**: `dejarSonar()` alarga la voz hasta que su cuerda se pulsa de nuevo, 4 segundos como mucho. Al repetir, puede
  seguir en la vuelta siguiente; sin repetir, la última pasa hasta 2 segundos del final.
- **Sonido**: palm mute y apagadas usan una cuerda más opaca que se apaga rápido. Se ajustan en `PALMA` y `APAGADA`.
- **Dibujo**: el palm mute y el dejar sonar van en un renglón bajo el ritmo, que solo aparece si la tablatura los usa.
- **P en la hoja** es palm mute; para escuchar está Espacio.

### Estructura (0.10.18)

Todo está en `js/ensayo/tablatura-estructura.js`, sin pantalla y con pruebas.

- **Cómo se guarda**: en el mismo compás, junto a sus pulsos: `parte`, `compas` y `bpm` (rigen desde ahí hasta el próximo
  cambio), `abre` y `cierra: 3` (se toca 3 veces en total), y `casilla: [1]` (solo en esa vuelta). El compás y el tempo de la
  tablatura son los del principio.
- **En qué orden se toca**: `ordenDe()` despliega las repeticiones, y `guionDe()` arma los tiempos con ese orden. Un ligado
  suena solo si la nota de llegada es la que sigue al tocar. Dentro de un tramo elegido no se despliegan: van uno tras otro.
- **Compás**: el botón de arriba muestra el que rige donde está el cursor, y lo cambia desde ahí. En el primero, es el de toda
  la tablatura.
- **Tempo**: el de abajo es el del principio; los cambios se ponen en el menú de la C. La velocidad vale para todos.
- **Al borrar un compás**, lo que regía desde él pasa al siguiente (`heredar()`).
- **Al cambiar algo mientras suena**, `mismoLugar()` busca la misma nota en la misma vuelta.
- **Dibujo**: las partes, casillas y tempos van en un renglón arriba que solo aparece si se usan (`extrasDe()`).

### Acordes y rasgueo (0.10.19)

- **Cómo se guarda**: en el pulso, `a: "Am7"` es el nombre que va arriba y `r` el rasgueo, `"b"` hacia abajo (de la cuerda
  grave a la aguda) o `"s"` hacia arriba. Las notas son las de siempre: un acorde insertado se puede corregir nota por nota.
- **La ventana** (`elegirPostura()` en `js/paginas/tablaturas-ventanas.js`) usa el diccionario de la v0.9 tal cual: las posturas
  salen de `posiciones()` con la afinación de la tablatura, y también están los acordes propios. Si el pulso ya tiene notas,
  propone su nombre (`reconocer()`) y permite poner solo el nombre. Ofrece los ya usados y los de la canción enlazada, con su
  tono y su cejilla.
- **Repetir**: la coma copia el pulso anterior, sin el nombre. Mayús + ↓ ↑ en un lugar libre hace lo mismo con ese rasgueo.
- **Sonido**: en `guionDe()` cada cuerda entra `RASGUEO.separa` segundos después de la otra; en un pulso corto se aprieta.
- **Dibujo**: la flecha va bajo el ritmo y dice para dónde va la mano, no hacia qué lado de la tablatura.

### Abrir Guitar Pro (0.10.20)

«Nueva tablatura» › «Abrir Guitar Pro…», o el menú de la tablatura en el Cancionero. Lee .gp3, .gp4, .gp5, .gpx y .gp.

- **alphaTab** (`js/vendor/alphatab/alphatab.js`, 1,2 MB) solo lee el archivo, y se carga recién al abrir uno. Es el
  `alphaTab.core.min.mjs` de npm sin cambios, con otro nombre porque el servidor de la app sirve los `.js`. Su licencia, MPL-2.0,
  permite incluirlo; si algún día se modifica, ese archivo hay que publicarlo. Pide además mostrar su crédito en las partituras
  que dibuje: aquí no dibuja nada, pero igual aparece en la ⓘ de la ventana.
- **Convertir** (`js/ensayo/tablatura-guitarpro.js`): `pistasDe()` dice cuáles sirven y `convertirPista()` pasa una a la
  tablatura de la app, con técnicas, acordes, rasgueo, partes, repeticiones y cambios de compás y tempo.
- **Lo que queda fuera** se cuenta y la ventana lo dice: segunda voz, notas de adorno, trastes que no existen y figuras que el
  editor no tiene, que pasan a la más parecida. Los armónicos quedan como nota normal. No se abren batería ni teclados.
- **Cejilla del archivo**: va sumada a las cuerdas y en el nombre de la afinación («Estándar, cejilla 2»). Por eso no se le suma
  la de la canción enlazada.
- **Compases raros** (1/4, 13/16…) se leen y suenan, aunque no estén en el menú.
- **Pruebas**: los archivos se fabrican en la misma prueba con alphaTab. Además se probó con 25 archivos reales de Martin:
  abrieron todos, y de las 51.796 notas de sus 113 pistas de cuerda, el 99,93 % quedó con la misma altura y en el mismo momento.

## v0.11 cerrada (0.11.0)

Tablaturas completa para esta versión: escribir y escuchar (0.10.9), practicar (0.10.10), pegar, enlazar con el Cancionero,
ligados, slides, bends y vibrato (0.10.14), mano derecha (0.10.15), estructura (0.10.18), acordes (0.10.19) y Guitar Pro
(0.10.20). Sigue la v1.0.

El cierre se probó en la app de verdad con una carpeta de datos aparte: crear, escribir, pegar, abrir los cinco formatos de
Guitar Pro, escuchar, enlazar, recargar y borrar. De ahí salieron dos arreglos:

- `aLaVista()` (`js/ensayo/tablatura-hoja.js`) desplaza solo la hoja. Con `scrollIntoView`, en una ventana baja se movía la
  página entera mientras sonaba.
- Después de elegir en un menú con el mouse, el foco vuelve a la hoja.

**Para manejar la app desde un script**: se compila una copia con `--remote-debugging-port` en
`application.WindowsOptions{AdditionalBrowserArgs}`, usando `go build -overlay` para no tocar `main.go`, y se abre con `APPDATA`
apuntando a otra carpeta. La variable de entorno de WebView2 no sirve: Wails pone las suyas.

## Revisión general (v1.0, 0.11.2)

Se recorrió toda la sección Música en la app de verdad, manejada desde un script (ver «v0.11 cerrada»), con 108 canciones
inventadas: en claro y oscuro, a 960 × 600, 1280 × 800 y maximizada, con mouse y con teclado. Lo que conviene saber al programar:

- **Las listas de Go nunca van en `nil`**: a JavaScript le llegan como `null` y la página falla. Se parte con
  `lista := []Disco{}`. Sin carpetas de música, la Colección y Ajustes no se dibujaban (`TestColeccionVacia`).
- **Salir rápido de una página**: `raiz` es siempre `#pagina`, así que `raiz.isConnected` no dice si se cambió de sección. Lo que
  espera a Go mira una variable (`salio` o `vivo`) que cambia la función de salida.
- **Buscar** compara sin mayúsculas ni tildes: `plano()` en `js/formato.js` y `paraBuscar()` en `biblioteca/consultas.go`. El
  `LIKE` de SQLite solo iguala las letras sin tilde.
- **Tablas angostas**: `.tabla-canciones` se ajusta a su propio ancho (`@container` en `app.css`), no al de la ventana. Con menos
  de 860 px los botones van encima de las últimas columnas; con menos de 580 se ocultan Letra, Acordes y, en las listas, Disco.
- **Modo claro y oscuro**: `paleta.css` pone `color-scheme`, que oscurece lo que dibuja el navegador (barras de desplazamiento,
  menús de los `select`). Las variables cuelgan de `:root`, porque `data-modo` también lo usan botones.
- **Volver a dibujar mientras se escribe** saca el cursor del campo: Metadatos lo devuelve a su lugar (`dondeEscribe()`).
- **`scrollIntoView` mueve también la página**: lo que se corre solo, sin que Martin lo pida, desplaza únicamente su caja
  (`aLaVista()`, `diagramaALaVista()`).
- El registro de errores ya no anota el aviso de WebView2 al abrir, que no es un error.

### Lo que decidió Martin en la revisión

- **Salir de una página con cambios sin guardar**: `app.js` atrapa el cambio de dirección antes que nadie. Si la función de
  salida de la página trae `antes`, devuelve la dirección anterior y pregunta. Hoy la usa Metadatos.
- **Quitar una carpeta** pregunta y dice qué se pierde (`paginas/carpetas.js`).
- **Ver canciones**: la página baja sola hasta la tabla si no cabe (`bajarHastaDetalle()`), también al llegar desde el Inicio;
  al pasar de un disco a otro no se mueve.
- **Tablaturas** en una ventana muy baja: la hoja tiene un alto mínimo y se desplaza la página.
- **Artista desde el nombre del archivo** (`biblioteca/nombres.go` y `metadatos/nombre.go`): parte del arreglo automático, sin
  internet. Solo si la etiqueta de artista está vacía y el título es el nombre del archivo. No adivina «03 - Título» ni
  «Título - Artista» (si lo de la derecha ya es un artista de la Colección). Queda un arreglo por artista, con las etiquetas de
  antes, y lo que se deshace no se vuelve a hacer. Corre aparte de MusicBrainz y reintenta si el archivo está ocupado.
- **El archivo dice otro artista**: `MarcarOtroArtista()` deja el disco en «Para revisar», una sola vez, y `FichaDisco` trae
  `delNombre` en cada canción. La página lo muestra en la misma nota que MusicBrainz (`propuestaDelNombre()`), y primero.
- **Botones de la barra de tareas** (`internal/barratareas`): Windows avisa con `TaskbarButtonCreated` y ahí se agregan
  (`ITaskbarList3`). Los mensajes llegan por `WndProcInterceptor`, en `main.go`. Al pulsar uno, Go emite `app:barra`; la interfaz
  cuenta si suena algo con `EstadoBarra`. Los íconos se dibujan en Go, negros o blancos según el modo de Windows.

No se probó lo que pide internet o aparatos: descargas de YouTube, la IA del karaoke, DeepL, los parlantes de la red y el teléfono.

## Géneros mal escritos (0.11.6)

- **`js/generos.js`** interpreta un género sin cambiar lo guardado: quita tildes y mayúsculas, y una palabra que se parece mucho a una
  conocida (`PALABRAS`) se toma por ella, sin contar letras dobles. Así «reguetón» y «reggueton» son reggaeton. Hasta 4 letras no
  adivina. Lo usan los bailes (`baileDe`) y el ecualizador. Si un género no se reconoce, se agrega su palabra ahí.
- **Géneros como número** («17» es Rock, el código de los MP3 antiguos): `LimpiarGenero` al leer el archivo, y `nombrarGeneros` arregla
  los que ya estaban en la base.
- **Canciones sin género**: `mascota/sin-genero.js` usa una marca con baile («Anime») o el más repetido entre los otros discos de su artista.
  Desde la 0.11.15 vale también para lo que se cuenta: Go entrega las escuchas con su artista y sus marcas, y `conGenero` les pone el que falta.
- **Bailes de las crías**: `filaDe` lleva cada baile a su familia (`DE_CRIA`, `animaciones.js`). Las dibuja `bailes_de_cria()`, en `sprites.py`.
- **Carátula de la barra**: `#/musica/coleccion/<disco>/<canción>` abre el disco con esa canción al centro (`verCancion()`).
- **Flecha de volver** junto al logo: hace lo mismo que Alt + ←, así que Metadatos pregunta si hay cambios sin guardar.
- **Buscar en Google** (`BuscarEnGoogle`): abre el navegador con la búsqueda escrita; la app no baja nada.

## Mascota (0.11.3)

Maqui vive en la barra lateral. Es la primera etapa; las que siguen están en [hoja-de-ruta.md](hoja-de-ruta.md).
Todo está en `frontend/js/mascota/`, sin cambios en Go ni en la base de datos:

- **`mascota.js`**: la une con la app. `barra-lateral.js` la monta una sola vez, en su propia caja, porque el resto de la
  barra se vuelve a dibujar en cada página y la animación saltaría.
- **`animaciones.js`**: la fila de cada animación en la hoja `img/mascota/chucao.png` y qué baile le toca a cada género
  (`baileDe`; lo que no calza baila cumbia). Un gesto corto manda sobre la música, y la música sobre el sueño. La hoja la
  dibuja `maquetas/mascota/sprites.py`: si se agrega una fila, se copia la hoja y se agrega aquí (lo cuida la prueba).
- **`avisos.js`**: las reglas. Un aviso cada media hora como mucho; cada tipo descansa sus días (`DESCANSO`), y el doble
  por cada vez que se ignora, hasta 16 veces. Ignorar es cerrarlo o dejarlo pasar estando en el PC.
- **`fuentes.js`**: de dónde sale cada aviso y qué hace su botón. Se pregunta de a una, y solo por las que podrían hablar
  ahora. «Ensayo largo» y «Carpeta de entrada» no están aquí: se dicen cuando pasan (`contar`).
- **`menu.js`**: las tres opciones al tocarla, distintas en un disco, en Ensayo y en el resto. La cuarta, su libreta, la agrega `mascota.js`.
- **No habla** en Karaoke, en el modo escenario, con una ventana abierta ni silenciada; ahí la carpeta de entrada usa el aviso corto de siempre.
- **Se guarda** en `localStorage mascota`: si está callada, cuándo se dijo e ignoró cada tipo, y cuánto quiere Martin de cada uno.
- **Costo**: un solo reloj cambia el cuadro (de 2 a 11 veces por segundo) y se apaga con la ventana minimizada. No es una
  animación de CSS porque esa trabaja en cada cuadro de la pantalla. Medido: unos 3 ms de trabajo por segundo.

### El rincón, el huevo y los cuidados (0.11.4)

Se abre con la casita que está junto a la mascota (`#/mascota`, `paginas/mascota.js`). Mientras se ve ahí, no se ve en la barra.

- **`reglas.js`**: su vida entera, sin pantalla ni Go. Cada función recibe el estado y devuelve el nuevo y lo que pasó
  (`sucesos`). **Todos los números están juntos en `REGLAS`**: para que el huevo pida 8 canciones o la vida dure 30 días,
  se cambian ahí.
- **`vida.js`**: guarda el estado y lo une con la app. Escucha eventos de la ventana: `escucha` (sonó más de la mitad de una
  canción, también en el teléfono), `ensayo`, `favoritas` y `calificada`, más las tareas que avisa Go.
- **`dibujo.js`**: la dibuja y la anima, en la barra y en su rincón, y muestra las escenas de nacer, crecer e irse.
- **`catalogo.js`**: nombres, comida y bailes. **`pixeles.js`**: los dibujos chicos (comida, arbustos, estrella).

| Regla | Cómo quedó |
| --- | --- |
| Huevo | 5 canciones; 10 minutos de ensayo valen una. No cuenta como día. |
| Vida | 21 días en que se abre la app: cría 4, joven 5, adulta 12. Dejarla abierta sin nadie en el PC no cuenta. |
| Quién nace | Al azar, sin repetir la última; pesa más la que lleva más vidas sin salir. La primera es al azar entre las tres. |
| Barras | Por día bajan barriga 2, ánimo 1 y limpieza 1. Comer +1 barriga; jugar +2 ánimo y -1 limpieza; baño, limpieza llena; mimos +1 ánimo. |
| Día bien cuidado | Las tres barras en 3 de 5 o más. 7 días dan el baile Regaloneo; 14, la estrella. No tienen que ser seguidos. |
| Comida, sin tope | 3 canciones; 10 minutos de ensayo. |
| Comida, con tope por día | Abrir la app (1), arbustos (3), favorita o nota (2), muestras del Descubridor (3), hacerle caso a un aviso (2), tarea terminada (3). |
| Ausencia | A los 6 meses sin abrir la app se va al bosque y deja una nota y un huevo. Sus vidas anteriores quedan. |

- **Dónde se guarda**: en la tabla `ajustes`, clave `mascota`, como un texto JSON (`internal/biblioteca/mascota.go`). No tiene
  tabla propia porque es un solo dato que se lee y se escribe entero; así tampoco hizo falta una migración.
- **Si no se puede leer**, se ve un huevo pero no se guarda nada: un fallo no borra lo que había.
- **Nunca castiga**: con las barras en cero no pasa nada, y los días sin abrir la app no las bajan.
- El tope de las tareas no estaba en las reglas de Martin: se puso porque una lista larga de «Agregar» daría una ración por canción.

### Logros (0.11.7)

- **La lista** está en `LOGROS` (`catalogo.js`): grupo, nombre, hasta tres metas y `va(metas)`, que dice cuánto llevas. Una meta puede ser
  una función («todas» depende de cuántas canciones haya). Lo que se cuenta sale de `Metas`, en Go (`contarLogros`).
- **`revisarLogros`** (`reglas.js`) guarda en `medallas[id]` la fecha de cada nivel, da las raciones (`REGLAS.premios`) y avisa una sola vez
  con el suceso `medallas`, aunque se ganen varios. Lo ganado no se pierde si después el número baja.
- **Animes**: `oidasDeAnime` (`animes.js`) cuenta por el título del disco (`ArtistaOido.Album`); el logro «Opening tras opening», por la marca «Anime» (`Metas.Anime`).
- **Cuándo se miran**: al abrir, al escuchar, ensayar, puntuar, marcar una favorita o arreglar datos.
- **Se ven** en su rincón, pestaña «Logros» (`paginas/mascota.js`); las medallas doradas, además, bajo su nombre.
- **Filtros** (0.11.9, `filtros.js`): Accesorios por estado y por `tema` (cada accesorio nuevo lleva el suyo: `porBanda`, `porGenero` y `porAnime` ya lo
  ponen); Logros por estado. Lo elegido queda en `localStorage`, «mascota.filtros».
- **Una marca dice el género** si la canción no lo trae y la marca tiene baile («Anime»): `generoSegun` (`sin-genero.js`).

### La libreta (0.11.22)

Notas libres, para ir anotando cosas de la app. Se abre tocando a la mascota, en una hoja al costado de la página (`#libreta`, en `index.html`).

- **`libreta.js`**: la hoja. No se cierra al hacer clic fuera ni al cambiar de página, porque sirve para anotar sobre lo que se está viendo: se
  cierra con su botón, con Esc o desde el mismo menú. Lo escrito a medias se conserva mientras la app está abierta. En una ventana angosta
  (1180 px o menos) va encima de la página.
- **`notas.js`**: la fecha corta y el texto que se copia, con pruebas.
- **Teclado**: Intro anota, Mayús + Intro baja de línea y F6 pasa por ella (`ZONAS`, en `teclado/foco.js`).
- **Se guarda** en la tabla `libreta` (migración 22, `internal/biblioteca/libreta.go`). Tachar una guarda cuándo se resolvió; borrar pregunta antes.
- Al anotar avisa con el evento `nota`, y la mascota lo celebra. No da comida.

### Adornos del rincón (0.11.17)

- **`adornos.js`**: la lista (sitio, medidas y cuadros) y su HTML. Los dibuja `maquetas/mascota/adornos.py`, que deja una hoja por adorno en
  `img/adornos/` con los cuadros uno debajo del otro. **Para sumar uno**: su función en Python, su hoja y su línea en `ADORNOS`; una prueba
  compara las medidas.
- **Reglas** (`reglas.js`): `canjear` lo paga con la comida que más hay (`REGLAS.precios`, por sitio) y lo deja puesto; `ponerAdorno` lo pone o
  lo saca, y los del suelo pasan por izquierda, derecha y afuera. Quedan en `adornos` y `puestos`, fuera de `vida`: no se pierden al cambiar de mascota.
- **En pantalla**: lo del ambiente va delante de ella y el resto detrás. Un solo reloj cambia el cuadro de todos (`--k`), y solo anda si alguno
  se mueve, con la ventana a la vista y sin «reducir movimiento».

### Formas, álbum, accesorios, Juanito y tareas (0.11.5)

- **Su forma adulta** sale de lo que hiciste **más que de costumbre** en su infancia, no de lo que más haces. Go cuenta géneros,
  noche, artistas nuevos y ensayo (`Habitos`, `internal/biblioteca/mascota.go`) en esa vida y en los 90 días anteriores;
  `compararHabitos` los compara (0,5 es lo de siempre) y gana el que llegue más arriba de 0,6. Si ninguno llega, es la clásica.
  La Dorada sale cuando ya están las otras siete de esa mascota.
  Desde la 0.11.15 se elige **entre las que le faltan** (`elegirForma`): la que más subió; si ninguna llega a 0,6, la clásica; y si ya la
  tiene, la que más se acerque. Así cada vida suma al álbum, y Rockero sale aunque siempre se escuche rock. Con las ocho, manda lo que haces.
- **Los arreglos hechos a mano** (letras, carátulas, datos) Go no los cuenta: avisan con el evento `arreglo-a-mano` y se guardan por
  día en el estado de la mascota.
- **Accesorios** (`ACCESORIOS` en `catalogo.js`): cada uno dice su sitio, su meta y cómo se cuenta con `Metas` (Go). Se revisan al
  abrir la app, al escuchar una canción y al ensayar, y vale todo lo escuchado antes. **Para sumar otra banda** basta una línea con
  `porBanda("Nombre", "sitio", "Banda")` y su hoja de dibujos. Si la banda aparece con varios nombres, `van: deBanda("Uno", "Otro")` los suma (Digimon y Wada Kouji).
  El candelabro y el violín se sostienen con la mano (`MANO_DE`, `sprites.py`) y se sueltan al bajar la cabeza para comer.
- **Reconocer a un artista** (`esArtista`, `animaciones.js`): sin tildes ni guiones, con invitados y en compilados. Con eso el artista
  gana al género en los bailes: los que tienen uno propio están en `BAILE_DE_ARTISTA`.
- **Juanito** está en `SECRETAS`. A las 300 canciones de Chancho en Piedra queda en `logros`, y `sortear` lo saca seguro mientras no
  haya vivido nunca; después entra al azar como las otras. Si al ganarlo había un huevo, ese ya lo trae.
- **Qué hojas se ponen encima** lo decide `hojas.js`. Lo que se toma con las manos o la boca tiene una hoja por mascota (`propia`).
  Juanito tiene también las suyas para la cabeza y la cara, porque su cabeza baja menos, y su gorro verde es una capa aparte para
  sacárselo cuando lleva otra cosa.
- **Tareas** (`trabajos.js` tiene los datos y las reglas; `tareas.js` escucha a Go): cada tarea de fondo tiene su animación, sus
  frases y su avance debajo de ella. Con música se turnan: 10 segundos trabaja y 30 baila. Al terminar celebra y cuenta qué
  encontró, o duda si hubo un problema. Lo que dice se apaga en Avisos, «Tareas terminadas».
- **Arreglado de paso**: el botón de un aviso ejecutaba su acción dos veces y no daba la ración por hacerle caso.

## Videojuegos (0.11.10)

Trece consolas, con el catálogo, las portadas y el botón Jugar. Dos paquetes, igual que en Música:

| Archivo | Qué hace |
| --- | --- |
| `internal/juegos/juegos.go` | La base `juegos.db`: carpetas, juegos y sesiones (cada vez que se jugó). No depende de Wails |
| `internal/juegos/consolas.go` | Qué extensiones son de cada consola y qué núcleos de RetroArch la abren. **Una consola nueva se agrega aquí**, y su nombre y la forma de su caja en `js/videojuegos/catalogo.js` |
| `internal/juegos/huellas.go` | Mirar dentro de un archivo: de qué consola es un `.iso`, su CRC32 y el código del fabricante |
| `internal/juegos/rdb.go` | Leer las bases de RetroArch (`.rdb`) |
| `internal/juegos/reconocer.go` | Decidir qué juego es, juntar sus datos, elegir su portada y traducir el género |
| `internal/juegos/completar.go` | Bajar portadas y bases, y elegir a mano |
| `internal/juegos/carpetas.go` | Leer las carpetas. Nunca escribe, mueve ni renombra un archivo |
| `internal/juegos/nombres.go` | De `Legend of Zelda, The - A Link to the Past (U) [!].smc` saca título, región, versión e idioma |
| `internal/juegos/retroarch.go` | Encontrar RetroArch y el núcleo, y armar el comando |
| `internal/videojuegos/servicio.go` | Lo que llama la interfaz, y el reloj del tiempo jugado |
| `js/paginas/catalogo.js`, `css/videojuegos.css` | La página: estante, filtros y ficha |
| `js/videojuegos/elegir-juego.js` | La ventanita «¿Qué juego es?» |
| `js/paginas/ajustes-juegos.js` | El panel de Ajustes |

**Base aparte.** Los juegos no comparten nada con las canciones, así que `juegos.db` tiene sus propias
migraciones (en `juegos.go`, con la misma regla: agregar al final). Se abre la primera vez que se usa: no pesa
al arrancar y, si fallara, Música sigue andando.

**Lo jugado no se pierde.** Un juego que desaparece se marca ausente en vez de borrarse, y una carpeta quitada
queda guardada. Si el archivo aparece en otra carpeta con el mismo nombre y tamaño, es el mismo juego. Con la
carpeta desconectada, las cajas se ven apagadas y no se puede jugar.

**El título no se guarda**: se saca cada vez del nombre oficial o, si no se reconoció el juego, del archivo. Si se mejora `nombres.go`, todos los
juegos lo muestran sin volver a leer nada.

**Jugar** ejecuta `retroarch -f -L <núcleo> <juego>`. RetroArch es la pantalla y los controles; el **núcleo** es
la parte que imita a cada consola, y se baja desde su menú. La app busca RetroArch donde suelen dejarlo su
instalador y Steam, o donde diga Martin en Ajustes. Mira de nuevo cada vez que se vuelve a la ventana: al
instalarlo, el botón Jugar aparece solo.

**El tiempo** se cuenta mientras RetroArch está abierto y se guarda cada minuto. Si el PC se suspende, ese tramo
suma a lo más un minuto. Si RetroArch se cierra con error antes de 5 segundos, no cuenta como jugado y se avisa.
Al cerrar la app con un juego abierto, el juego sigue, pero se deja de contar.

Un juego sin portada lleva el título sobre un color de la identidad, siempre el mismo.

### Portadas y datos (0.11.13)

Al leer las carpetas, los juegos nuevos se revisan en segundo plano, de a cuatro (`Completar`):

1. **¿Qué juego es?** Cada consola tiene una base de juegos conocidos, la misma de RetroArch: se lee de su
   carpeta `database/rdb` o, si no está, se baja una vez. Se busca, en este orden:
   - por la **huella** del archivo (CRC32): dos archivos iguales dan el mismo número. No se usa en discos ni 3DS, que pesan mucho;
   - por el **código del fabricante** que va dentro del juego (`SLES-00527`);
   - por el **título** del archivo, para traducciones y versiones retocadas, cuya huella no está en ninguna base.
     Si al título le sobra o le falta el final, también calza, pero nunca si la diferencia lleva un número.
2. **Sus datos.** Si la edición no dice el año o el género, se toman de otra del mismo título. Los géneros vienen
   en inglés y escritos de muchas formas: la tabla `generos` los junta en unos veinte.
3. **Su portada**, de `thumbnails.libretro.com`: primero la de su región y, si no hay, la de otra. Se guarda en JPEG
   de hasta 640 px en `juegos/portadas`, y la app la pide como `/juegos/portada/<huella>`.

A internet solo se piden listas y portadas por su nombre. Si no hay conexión, lo que falta queda pendiente
(`revisado = 0`) y se intenta la próxima vez que se entra al Catálogo. Lo que elige Martin en «¿Qué juego es?»
(`a_mano = 1`) no lo cambia la búsqueda automática.

Las bases casi no traen género para DS, 3DS, GameCube y Wii, ni año para DS y 3DS: ahí la ficha muestra lo que hay.

**Archivos que comparten varias consolas.** Un `.iso` puede ser de GameCube, Wii, PSP o PlayStation, y un `.md` puede ser
de Mega Drive o un documento: se decide por el comienzo del archivo. Un `.iso` de PlayStation 2 se ignora. Los
comprimidos (`.7z`, `.rar`, `.zip`) no se leen.

**Filtros.** Están en `FILTROS` (`js/videojuegos/catalogo.js`): agregar uno es sumar una línea. A diferencia de la Colección,
se combinan, y cada valor dice cuántos juegos quedarían con los demás filtros puestos.

### Vitrina, terminados y juegos físicos (0.11.19)

| Archivo | Qué hace |
| --- | --- |
| `internal/juegos/fisicos.go` | Los juegos físicos y su bitácora (tablas `fisicos` y `notas`), y sus portadas |
| `internal/juegos/lomos.go` | El lomo real de un juego físico: enderezarlo, o sacarlo de la carátula completa |
| `internal/juegos/vitrina.go` | Marcar un juego como terminado, y juntar lo de cada consola |
| `js/videojuegos/vitrina.js` | Las 20 consolas con sus datos, cuántos juegos piden (`META`) y el reloj que mueve los dibujos |
| `js/videojuegos/fisicos.js`, `fechas.js` | Lo que se calcula sin pantalla: orden de la repisa, medidas y letra de los lomos, los muebles, fechas a medias |
| `js/videojuegos/sagas.js` | Los colores del lomo dibujado, por saga |
| `js/videojuegos/elegir-lomo.js` | La ventanita para pegar, arrastrar o elegir el lomo real |
| `js/videojuegos/premio.js` | Avisar cuando una consola entra a la Vitrina |
| `js/paginas/vitrina.js`, `js/paginas/fisicos.js` | Las dos páginas |
| `maquetas/videojuegos/consolas.py` | Los dibujos: escribe las hojas de `frontend/img/consolas` |

**Terminado es una fecha**, no un sí o no: `2026`, `2026-12` o `2026-12-31`, porque de un juego antiguo a veces solo
se recuerda el año. Vacía, no está terminado.

**Una consola se gana** con tres juegos terminados, del Catálogo o físicos. No se guarda que se ganó: se cuenta cada
vez, así corregir un error corrige la Vitrina. El mismo juego en dos ediciones, o en archivo y en físico, es uno solo, y
quitar una carpeta no resta lo ya jugado. Mega Drive está en el Catálogo pero no en la Vitrina.

**Decoraciones** (`js/videojuegos/vitrina.js`): con 5 terminados una consola suma su accesorio (`ACCESORIOS`) y con 10 cambia a su
edición especial; el botón de su ficha vuelve a los colores originales (`localStorage`, `vitrina.originales`). Los `ADORNOS` se ganan con
el total de terminados. Los dibujos salen de `maquetas/videojuegos/decoraciones.py` a `frontend/img/vitrina`. Uno nuevo es su función ahí y su
línea en `vitrina.js`; una edición especial es solo una tabla de colores que se cambian. `conPremio` compara antes y después de terminar un
juego, y los avisos salen de a uno.

**Una vitrina a la vez** (0.11.23): cada grupo de `VITRINA` es una vitrina con dos repisas (`repisasDe`), y `VITRINAS` dice en qué orden se pasan, con
las flechas o sus pestañas (también Ctrl + Tab). La última que se miró queda en `localStorage`, `vitrina.cual`. El tamaño de los dibujos es `--p`, de 2 a
6 px por punto según el ancho de la vitrina y el alto de la ventana: siempre entero, para no deformar el píxel. Cada adorno dice su `vitrina` y su `repisa`.

**Retro y Modernos** (0.11.21, `js/videojuegos/epocas.js`): es retro la consola que salió hasta 2005, sin mirar el año del juego. Ahí se
decide, y de ahí salen el filtro «Época» del Catálogo, los de Físicos (solo si hay juegos de las dos), los `ADORNOS_EPOCA` y los logros «Vieja
escuela», «Nueva generación» y «Dos épocas» de la mascota (`LOGROS`, con lo que junta `metas()` en `vida.js`). Estos adornos van en una repisa
vitrina propia, la última; por ganar se ven tenues, con cuánto falta. Una consola moderna nueva se suma a
`MODERNAS`: una prueba la compara con su año de salida.

**Las consolas que no se emulan** (Switch, PlayStation 2 a 5, Vita, Wii U) están en `SoloFisicas`, dentro de
`consolas.go`. Si algún día se emulan, pasan a `Consolas`.

**Una consola nueva en la Vitrina**: su función en `consolas.py`, su línea en `VITRINA`, su accesorio y su edición
especial, su caja en `CAJAS` (`fisicos.js`) y, si no se emula, en `SoloFisicas`. Una prueba revisa que no falte nada.

**Portadas de los físicos**: salen del mismo servidor que las del Catálogo. De Switch, Switch 2 y PlayStation 5 ahí no hay:
se escribe el título y se puede elegir una imagen, que se copia. Agregar un juego no espera a internet; la portada llega después.

**El mueble** (0.11.24): se ve uno por grupo de `VITRINA`, y el último queda en `localStorage`, `fisicos.mueble`. Al buscar se mira en todos.
Cada consola es una `.mueble-fila`, con un fondo que se repite con el alto de sus cajas (`--hueco`). Los lomos son elementos en fila que pasan a la
repisa de abajo cuando no caben, sin calcular nada en JavaScript.

**Los lomos** (0.11.24): `CAJAS` tiene el alto y el grosor de cada caja en milímetros, y `PX_MM` los pasa a pantalla, todos a la misma escala.
- **Real**: la columna `lomo` guarda la huella de una imagen, que queda con las portadas y solo en el PC. `sacarLomo` acepta el lomo derecho, acostado (lo
  gira) o la carátula completa, de la que corta la franja del medio. Un frente lo rechaza.
- **Dibujado**, si no hay: la franja de la consola y, debajo, el color de su saga (`SAGAS`, manda la primera que calza), un corte de su portada o un
  color que sale del nombre. `letraLomo` elige la letra más grande que cabe, en una o dos líneas.

La app no baja lomos sola. LaunchBox los tiene, pero su `robots.txt` no permite que un programa use su buscador ni baje su base. ScreenScraper tiene una
API con lomos (`box-2D-side`), y pide credenciales de desarrollador.

### Logros de RetroAchievements (0.11.20)

| Archivo | Qué hace |
| --- | --- |
| `internal/juegos/logros.go` | La cuenta, qué juego es allá, lo ganado y las insignias |
| `internal/videojuegos/servicio.go` (`logros`) | Cuándo se mira: al entrar al Catálogo (a lo más cada 10 minutos), al cerrar un juego y al poner la cuenta |
| `js/videojuegos/logros-juego.js` | La ventanita con los logros |
| `js/videojuegos/premio.js` (`llegaronTerminados`) | Avisar lo que se marcó solo y lo que se ganó en la Vitrina |

**Quién hace qué.** Los logros los da RetroArch mientras se juega, con la sesión iniciada ahí. La app solo los lee por la
[API web](https://api-docs.retroachievements.org/), con el usuario y la clave web que Martin escribe en Ajustes. La clave se prueba antes de guardarla,
queda en `juegos.db` y no vuelve a la interfaz. Va en la dirección de cada consulta, así que `pedirLogros` le quita la dirección a los errores.

**Qué juego es** (`enlazar`): se pide la lista de juegos con logros de cada consola (`Logros` en `consolas.go` es su número allá), que se guarda un mes.
- Los cartuchos se reconocen por su **MD5**, calculado como lo hace RetroArch. Las pruebas comparan con su propia biblioteca, rcheevos.
- Si la huella no está pero el título sí, es una versión sin logros (una traducción, por ejemplo): `ra_version = versionOtra`, y la ficha lo dice.
- Los discos (PlayStation, PSP, GameCube, Wii) van solo por el título, así que ahí no se sabe si ese archivo sirve. 3DS no tiene logros.

**Terminado solo** (`aplicarTerminados`): si allá figura como terminado o completado, se marca aquí con esa fecha. Se hace una sola vez por juego
(`aplicado`): si Martin lo desmarca, queda desmarcado, y una fecha puesta por él no se cambia. Si llegan más de tres juegos de una vez, se dice cuántos y no se celebra uno por uno.

Las insignias se bajan al verlas y quedan en `juegos/insignias`. Su servidor rechaza (403) a quien no dice qué programa es: por eso `bajar`
manda siempre `programa` como `User-Agent` (hasta la 0.11.20 no lo hacía, y los logros salían sin ícono). Sin conexión se muestran los logros de la última vez.

**Traducir** (`TraducirLogros`) usa DeepL con la misma clave de las letras, solo al pulsar el botón. Van las descripciones; los títulos quedan
como los muestra RetroArch. Cada texto se guarda en `traducciones`, así que no se paga dos veces. `internal/videojuegos` no conoce la clave:
`main.go` le pasa `TraducirLineas` de Música.

**El aviso del mes** es la fuente `traducir` de la mascota (`fuentes.js`). DeepL no dice cuándo se renuevan los caracteres: cada 6 horas como
mucho se mira lo usado, y si bajó, es un mes nuevo (`cupoDeepL`). Se dice una vez, y solo si hay juegos jugados con logros en inglés; su botón abre el
Catálogo con el filtro «Logros por traducir». El logro «Con subtítulos» cuenta los juegos traducidos (1, 10 y 30).
