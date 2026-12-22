# Usar Claude Code en el PC

Guía para trabajar en Martín.exe con Claude Code en Windows. Claude Code lee solo el archivo
[`CLAUDE.md`](../CLAUDE.md) de la raíz, con las normas del proyecto.

## Preparar el PC (una vez)

1. Instala [Git para Windows](https://git-scm.com/downloads/win), [Go](https://go.dev/dl/) 1.26 o más nuevo y [Node](https://nodejs.org) 22 o más nuevo.
2. Instala Claude Code, de una de estas dos formas ([documentación](https://code.claude.com/docs/en/setup)):
   - la [app de escritorio](https://code.claude.com/docs/en/desktop-quickstart), pestaña **Code**, sin usar la terminal;
   - o en PowerShell: `irm https://claude.ai/install.ps1 | iex`
3. Descarga el proyecto, en PowerShell:
   ```powershell
   git clone https://github.com/DrazerCode/Mart-n.exe.git
   cd Mart-n.exe
   go build -ldflags "-H windowsgui" -o Martin.exe .
   ```
   La primera compilación tarda más porque baja las dependencias.
4. Abre la carpeta `Mart-n.exe` en la app (entorno **Local**), o escribe `claude` dentro de ella.

Claude Code requiere un plan de pago de Claude o una cuenta de Console.

## Probar sin tocar tus datos

El `Martin.exe` que compilas usa la misma base de datos que la app instalada (`%AppData%\Martin.exe`).
Cierra la app instalada antes de abrirlo: las dos usan también el mismo puerto para el Remoto.

Para probar algo delicado con una base vacía, en PowerShell:

```powershell
$env:APPDATA = "$PWD\.prueba"
.\Martin.exe
```

Vale solo para esa ventana de PowerShell, y git ignora la carpeta `.prueba`. Agrega ahí una carpeta
con **copias** de canciones: Metadatos y la carpeta de entrada cambian los archivos de verdad.

## Trabajar en el PC y en la nube

GitHub mantiene los dos lados al día, con tres reglas:

- No trabajar la misma etapa en ambos lados a la vez.
- Empezar siempre desde `main` actualizado: `git switch main`, `git pull` y una rama nueva.
- Subir la rama al terminar; lo que no está en GitHub no existe para el otro lado.

La memoria del proyecto en la nube no pasa al PC. Las decisiones que importan para programar se anotan en
[`normas.md`](normas.md) y [`hoja-de-ruta.md`](hoja-de-ruta.md).

## Para empezar una sesión

> Lee docs/hoja-de-ruta.md y sigue con la próxima etapa. Antes de programar, cuéntame el plan.
