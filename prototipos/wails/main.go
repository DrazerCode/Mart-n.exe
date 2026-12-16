package main

// main.go: arranca la ventana y conecta la interfaz (carpeta frontend) con Go.

import (
	"embed"
	"io/fs"
	"log"

	"github.com/wailsapp/wails/v3/pkg/application"
)

//go:embed frontend
var interfaz embed.FS

func main() {
	biblioteca := NuevaBiblioteca()

	app := application.New(application.Options{
		Name: "Prueba Wails · Martín.exe",
		Services: []application.Service{
			// Sus métodos públicos (ElegirCarpeta, Escanear) se pueden llamar desde
			// JavaScript, y además entrega portadas y audio bajo /medios/...
			application.NewServiceWithOptions(biblioteca, application.ServiceOptions{Route: "/medios"}),
		},
		Assets: application.AssetOptions{
			Handler: application.BundledAssetFileServer(mustSub(interfaz, "frontend")),
		},
	})

	app.Window.NewWithOptions(application.WebviewWindowOptions{
		Title:            "Prueba Wails · Martín.exe",
		Width:            1280,
		Height:           800,
		BackgroundColour: application.NewRGB(0, 0, 0),
		URL:              "/",
	})

	if err := app.Run(); err != nil {
		log.Fatal(err)
	}
}

func mustSub(f embed.FS, dir string) fs.FS {
	s, err := fs.Sub(f, dir)
	if err != nil {
		panic(err)
	}
	return s
}
