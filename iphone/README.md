# Martín.exe para iPhone

App propia de iPhone, aparte de la página del Remoto. Lo que suma: **micrófono directo** y **música guardada en el teléfono**.
Diseño: [lienzo de pantallas](https://claude.ai/artifact/BUViAy2RZZvicuk4PetjYr) (privado, de Martin).

## La idea en una frase

Igual que en el escritorio: la interfaz es una página en JavaScript y, por debajo, un programa chico hace lo que la página
no puede. En el PC ese programa es Go (con Wails); en el iPhone es Swift, el lenguaje de Apple.

```
iphone/
  app/                    lo que hace Swift
    Principal.swift       arranque: crea la ventana y pone la página dentro
    Puente.swift          la conversación página ↔ Swift; una acción nueva es un «case» en atender()
    Servidor.swift        responde lo que la página pide: sus archivos, las portadas y las lecturas del PC (con copia)
    PC.swift              habla con el Remoto del PC (internal/remoto) y sabe si está conectado
    Reproductor.swift     toca la música, también con la pantalla bloqueada
    Cola.swift            qué viene después, aleatorio y repetir (js/motor-audio/cola.js, en Swift)
    Guardadas.swift       las canciones guardadas y la fila de descargas
    Biblioteca.swift      la música que ya está en el aparato (la de la app Música, pasada con iTunes)
    Caratulas.swift       sus portadas, de a pocas y con tiempo máximo
    Cruce.swift           la compara con la del PC, para no repetir canciones
    Microfono.swift       abre el micrófono y manda el sonido a la página
    LectorQR.swift        lee el código QR con la cámara
  web/                    lo que se ve
    app.js                arranque, conexión, pestañas y a quién se le manda cada orden
    inicio.js             Inicio de Música
    guardado.js           qué canciones se guardan, sus marcas verdes y «En este iPhone»
    sonando.js            lo que suena, con letra y cola
    flujo.js              Cover Flow al girar el teléfono
    puente.js, estado.js  el otro lado de Puente.swift, y lo que saben todas las pantallas
    js/ensayo/microfono.js  reemplaza al del escritorio: aquí el sonido lo entrega Swift
  pruebas/                pruebas de la cola y del cruce, y simulador para ver la app en el PC
  Info.plist              nombre, versión, permisos y «puede sonar en segundo plano»
  armar_web.py            junta web/ con lo que reutiliza de frontend/
  compilar.sh             compila y arma el .ipa (solo en un Mac)
```

Colección, el detalle de un disco, el Descubridor, el Afinador y el Metrónomo son **los mismos archivos del Remoto**
(`frontend/remoto/`): lo que se arregla allá llega a los dos. Por eso `web/index.html` usa los mismos `id`.

## Cómo funciona sin el PC

La página pide siempre lo mismo (`discos`, `leer/listas`, `portada/…`). `Servidor.swift` lo busca en el PC y guarda una
copia; si el PC no está, responde con la copia. Así las pantallas no necesitan saber si hay conexión: solo se apaga lo que
no está guardado. Las escuchas, los corazones y las estrellas sin PC se anotan y se mandan al volver a conectarse.

Se guarda lo elegido a mano (botón de descargar de un disco o una lista) y lo automático (Favoritas, Lo más escuchado, las que
tienen acordes y las listas que se marquen). Cuando una canción sale de esas reglas se borra del teléfono, salvo que
también se haya elegido a mano. Todo está en `sincronizar()`, en `guardado.js`.

## La música que ya estaba en el iPhone o iPad

Con permiso, `Biblioteca.swift` lee la biblioteca de la app Música y la toca desde donde está, sin copiarla y sin PC. Las que
también están en el PC (mismo título, mismo artista o disco y casi la misma duración) se muestran una vez, como guardadas. Las
demás se suman a la Colección con **id negativo**: el PC no las conoce, así que no llevan corazón, estrellas ni listas.
Las de Apple Music por suscripción no entregan su archivo y no aparecen.

## Por qué así

- **Página + Swift, y no todo en Swift**: se reutilizan los colores, las tipografías y el código del Afinador, y las
  pantallas se pueden mirar y cambiar en el PC, sin Mac.
- **El micrófono lo abre Swift**: una página solo recibe el micrófono por https. Swift manda el sonido y la nota la
  busca `frontend/js/ensayo/deteccion.js`, el mismo del escritorio.
- **La música y la cola son de Swift**: con la pantalla bloqueada iOS duerme la página. Swift pasa a la siguiente solo, y la
  página le deja dos discos de reserva para «Seguir con otro disco al terminar».
- **Sin proyecto de Xcode**: `compilar.sh` llama directo al compilador. Son pocos archivos y se entiende cada paso.

## Compilar

Subir los cambios a GitHub. La acción «App de iPhone» usa un Mac de GitHub (gratis en un repositorio público) y deja el
artefacto `Martin-iphone`, que trae `Martin.ipa`. Corre solo cuando cambia algo de `iphone/`; si cambia algo que se reutiliza
de `frontend/`, se lanza a mano (Run workflow).

El .ipa va **sin firma de Apple**: la pone BloomBox (o SideStore) al importarlo.

Para ver la app en el PC: `python3 iphone/pruebas/simulador.py` y abrir http://localhost:8123. Trae una colección inventada y
hace de Swift: se ven y se tocan todas las pantallas, pero no suena.

## Etapas

1. **Prueba** (0.0.1): conexión, música guardada, pantalla bloqueada y micrófono dentro de BloomBox. Funcionó en el iPhone y en
   el iPad (26-12-2026).
2. **Pantallas** (0.1.0): Inicio, Colección con música guardada, Sonando, Cover Flow al girar el teléfono, y Descubridor, Afinador y
   Metrónomo del Remoto. Falta que Martin la pruebe. En la 0.1.2, también la música que ya está en el aparato. La 0.1.3 corrige las portadas, los discos que se abrían vacíos y el Descubridor que se quedaba cargando.
3. **Ensayo**: Acordes y Cancionero.
