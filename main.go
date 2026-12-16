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

	"github.com/DrazerCode/Mart-n.exe/internal/app"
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

	aplicacion := application.New(application.Options{
		Name:        "Martín.exe",
		Description: "Herramientas para mis aficiones",
		Services: []application.Service{
			// Métodos de Go que JavaScript puede llamar (ver frontend/js/go.js).
			application.NewService(app.NuevoServicio()),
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
	})

	if err := aplicacion.Run(); err != nil {
		log.Fatal(err)
	}
}
