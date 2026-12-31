// Martín.exe: app personal que reúne herramientas para música, videojuegos,
// libros/cómics y series/películas.
//
// Este archivo solo arranca la app: crea la ventana, carga la interfaz
// (carpeta frontend/) y registra los servicios de Go que la interfaz puede llamar.
package main

import (
	"embed"
	"io/fs"
	"log"
	"os"
	"path/filepath"

	"github.com/DrazerCode/Mart-n.exe/internal/app"
	"github.com/DrazerCode/Mart-n.exe/internal/barratareas"
	"github.com/DrazerCode/Mart-n.exe/internal/musica"
	"github.com/DrazerCode/Mart-n.exe/internal/videojuegos"
	"github.com/wailsapp/wails/v3/pkg/application"
)

// La interfaz (HTML, CSS, JS, fuentes e imágenes) va DENTRO del .exe.
//
//go:embed frontend
var archivosInterfaz embed.FS

func main() {
	interfaz, err := fs.Sub(archivosInterfaz, "frontend")
	if err != nil {
		log.Fatal(err)
	}

	// Datos de la app (base de datos, portadas): en Windows, %AppData%\Martin.exe
	carpetaDatos, err := carpetaDeDatos()
	if err != nil {
		log.Fatal(err)
	}

	// Registro de errores (errores.log en la carpeta de datos): ver internal/app/registro.go.
	registroWails := app.IniciarRegistro(carpetaDatos)
	defer app.AnotarPanico()

	// Anterior, Reproducir/Pausa y Siguiente al pasar el mouse por el ícono de la barra de tareas.
	barra := barratareas.Nueva(func(accion string) { application.Get().Event.Emit(app.EventoBarra, accion) })

	deMusica, deJuegos := musica.NuevoServicio(carpetaDatos, interfaz), videojuegos.NuevoServicio(carpetaDatos)
	deJuegos.Traducir = deMusica.TraducirLineas // los logros se traducen con la clave de DeepL de las letras

	aplicacion := application.New(application.Options{
		Name:        "Martín.exe",
		Description: "Herramientas para mis aficiones",
		Logger:      registroWails,
		Windows:     application.WindowsOptions{WndProcInterceptor: barra.Mensaje},
		Services: []application.Service{
			// Métodos de Go que JavaScript puede llamar (ver frontend/js/go.js).
			application.NewService(app.NuevoServicio(carpetaDatos, barra)),
			// Música: colección, carpetas, portadas y audio (estos dos últimos bajo /medios).
			application.NewServiceWithOptions(deMusica, application.ServiceOptions{Route: "/medios"}),
			// Videojuegos: catálogo, emulador y portadas (estas, bajo /juegos).
			application.NewServiceWithOptions(deJuegos, application.ServiceOptions{Route: "/juegos"}),
		},
		Assets: application.AssetOptions{
			Handler: application.BundledAssetFileServer(interfaz),
		},
	})

	aplicacion.Window.NewWithOptions(application.WebviewWindowOptions{
		Title:            "Martín.exe",
		Width:            1280,
		Height:           800,
		MinWidth:         960,
		MinHeight:        600,
		BackgroundColour: application.NewRGB(0x18, 0x17, 0x12), // fondo oscuro de la paleta, evita un destello blanco al abrir
		URL:              "/",
		// Martin la quiere siempre grande: abre maximizada (con la barra de Windows visible).
		StartState: application.WindowStateMaximised,
		// F11 = pantalla completa de verdad (y F11 otra vez para volver).
		KeyBindings: map[string]func(application.Window){
			"F11": func(w application.Window) { w.ToggleFullscreen() },
		},
		// Sonido › Salida de audio: el navegador solo entrega los NOMBRES de las salidas
		// (parlantes, audífonos…) si la app tiene permiso de micrófono. Se concede sin
		// preguntar; la app abre el micrófono un instante para leer los nombres y lo suelta
		// (no graba nada). Al poner esta lista, el resto de permisos vuelve a preguntar.
		Permissions: map[application.PermissionType]application.Permission{
			application.PermissionMicrophone: application.PermissionAllow,
		},
	})

	if err := aplicacion.Run(); err != nil {
		log.Fatal(err)
	}
}

// carpetaDeDatos devuelve (y crea) la carpeta donde se guardan los datos de la app.
func carpetaDeDatos() (string, error) {
	base, err := os.UserConfigDir()
	if err != nil {
		return "", err
	}
	carpeta := filepath.Join(base, "Martin.exe")
	return carpeta, os.MkdirAll(carpeta, 0o755)
}
