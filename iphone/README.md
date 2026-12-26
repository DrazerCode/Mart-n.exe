# Martín.exe para iPhone

App propia de iPhone, aparte de la página del Remoto. Lo que suma: **micrófono directo** y **música guardada en el teléfono**.
Diseño: [lienzo de pantallas](https://claude.ai/artifact/BUViAy2RZZvicuk4PetjYr) (privado, de Martin).

## La idea en una frase

Igual que en el escritorio: la interfaz es una página en JavaScript y, por debajo, un programa chico hace lo que la página
no puede. En el PC ese programa es Go (con Wails); en el iPhone es Swift, el lenguaje de Apple.

```
iphone/
  app/Principal.swift    arranque: crea la ventana y pone la página dentro
  app/Puente.swift       la conversación página ↔ Swift; una acción nueva es un «case» en atender()
  app/PC.swift           habla con el Remoto del PC (las mismas direcciones de internal/remoto)
  app/Musica.swift       guarda canciones y las toca, también con la pantalla bloqueada
  app/Microfono.swift    abre el micrófono y manda el sonido a la página
  app/LectorQR.swift     lee el código QR con la cámara
  web/                   la página (puente.js es el otro lado de Puente.swift)
  Info.plist             nombre, versión, permisos y «puede sonar en segundo plano»
  armar_web.py           junta web/ con lo que reutiliza de frontend/ (colores, letras, detección de notas)
  compilar.sh            compila y arma el .ipa (solo en un Mac)
```

## Por qué así

- **Página + Swift, y no todo en Swift**: se reutilizan los colores, las tipografías y el código del Afinador, y las
  pantallas se pueden mirar y cambiar en el PC, sin Mac.
- **El micrófono lo abre Swift**: una página solo recibe el micrófono por https. Swift manda el sonido y la nota la
  busca `frontend/js/ensayo/deteccion.js`, el mismo del escritorio.
- **La música la toca Swift**: así sigue con la pantalla bloqueada y aparecen la portada y los botones.
- **Sin proyecto de Xcode**: `compilar.sh` llama directo al compilador. Son pocos archivos y se entiende cada paso.

## Compilar

Subir los cambios a GitHub. La acción «App de iPhone» usa un Mac de GitHub (gratis en un repositorio público) y deja el
artefacto `Martin-iphone`, que trae `Martin.ipa`. Corre solo cuando cambia algo de `iphone/`; si cambia algo que se reutiliza
de `frontend/`, se lanza a mano (Run workflow).

El .ipa va **sin firma de Apple**: la pone BloomBox (o SideStore) al importarlo.

Para ver la página en el PC: `python3 iphone/armar_web.py` y `python3 -m http.server -d salida/iphone-web`. Ahí se ve la
pantalla; la música y el micrófono necesitan el iPhone.

## Etapas

1. **Prueba** (0.0.1): una sola pantalla que marca con ✓ o ✕ si, dentro de BloomBox, funcionan la conexión con el PC,
   guardar y tocar música, la pantalla bloqueada y el micrófono. «Copiar resultado» deja un resumen para pegar.
2. Las pantallas del diseño, si la prueba sale bien.
