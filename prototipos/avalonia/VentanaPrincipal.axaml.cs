// VentanaPrincipal.axaml.cs: lógica de la ventana. El diseño está en VentanaPrincipal.axaml.
using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Threading.Tasks;
using Avalonia;
using Avalonia.Controls;
using Avalonia.Input;
using Avalonia.Media;
using Avalonia.Media.Imaging;
using Avalonia.Platform.Storage;
using Avalonia.Threading;

namespace PruebaAvalonia;

public partial class VentanaPrincipal : Window
{
    const int Visibles = 12;   // portadas dibujadas a cada lado
    const double Lado = 210;   // tamaño de cada portada

    List<Disco> discos = new();
    int actual;                // disco al centro
    double posicion;           // posición animada (se acerca a "actual" cuadro a cuadro)
    readonly Dictionary<int, Control> nodos = new();
    readonly Dictionary<int, Bitmap?> imagenes = new();
    readonly Reproductor reproductor = new();
    Disco? discoSonando;

    public VentanaPrincipal()
    {
        InitializeComponent();
        Elegir.Click += async (_, _) => await ElegirCarpeta();
        Escenario.PointerWheelChanged += (_, e) => { IrA(actual + (e.Delta.Y < 0 ? 1 : -1)); e.Handled = true; };
        Escenario.KeyDown += (_, e) =>
        {
            if (e.Key == Key.Right) IrA(actual + 1);
            if (e.Key == Key.Left) IrA(actual - 1);
            if (e.Key == Key.Enter && discos.Count > 0) ReproducirDisco(discos[actual], 0);
        };
        Escenario.SizeChanged += (_, _) => Dibujar();
        Lista.DoubleTapped += (_, _) => { if (Lista.SelectedIndex >= 0) ReproducirDisco(discos[actual], Lista.SelectedIndex); };
        Lista.Tapped += (_, _) => { if (Lista.SelectedIndex >= 0) ReproducirDisco(discos[actual], Lista.SelectedIndex); };

        Reproducir.Click += (_, _) => reproductor.PlayPausa();
        Siguiente.Click += (_, _) => reproductor.Saltar(1);
        Anterior.Click += (_, _) => reproductor.Anterior();
        Volumen.ValueChanged += (_, e) => reproductor.Volumen((float)(e.NewValue / 100));
        Progreso.AddHandler(PointerReleasedEvent, (_, _) => reproductor.Buscar(Progreso.Value / 1000), handledEventsToo: true);
        reproductor.Cambio += ActualizarSonando;

        // Cada 250 ms se actualiza la barra de tiempo.
        DispatcherTimer.Run(() =>
        {
            if (reproductor.Duracion.TotalSeconds > 0)
            {
                Progreso.Value = reproductor.Tiempo.TotalSeconds / reproductor.Duracion.TotalSeconds * 1000;
                Tiempo.Text = Mmss(reproductor.Tiempo); Duracion.Text = Mmss(reproductor.Duracion);
            }
            return true;
        }, TimeSpan.FromMilliseconds(250));
        Closed += (_, _) => reproductor.Dispose();

        // Solo para pruebas automáticas: si existe PRUEBA_CARPETA, se escanea al abrir.
        var carpetaPrueba = Environment.GetEnvironmentVariable("PRUEBA_CARPETA");
        if (carpetaPrueba != null) Opened += async (_, _) => await Escanear(carpetaPrueba);
    }

    // ---------- Escanear ----------
    async Task ElegirCarpeta()
    {
        var elegidas = await StorageProvider.OpenFolderPickerAsync(new FolderPickerOpenOptions { Title = "Elige tu carpeta de música" });
        var carpeta = elegidas.FirstOrDefault()?.TryGetLocalPath();
        if (carpeta != null) await Escanear(carpeta);
    }

    async Task Escanear(string carpeta)
    {
        Estado.Text = $"Leyendo {carpeta}…";
        var r = await Task.Run(() => Biblioteca.Escanear(carpeta));
        discos = r.Discos;
        var tiempo = r.Segundos < 1 ? $"{Math.Round(r.Segundos * 1000)} ms" : $"{r.Segundos:0.0} s";
        Estado.Text = $"{r.Canciones:N0} canciones · {discos.Count} discos · leídas en {tiempo}";
        Carrusel.Children.Clear(); nodos.Clear(); imagenes.Clear();
        actual = 0; posicion = 0; Dibujar(); Escenario.Focus();
    }

    // ---------- Cover Flow ----------
    Bitmap? Imagen(Disco d)
    {
        if (imagenes.TryGetValue(d.Id, out var b)) return b;
        try { b = d.Portada == null ? null : Bitmap.DecodeToWidth(new MemoryStream(d.Portada), (int)Lado * 2); }
        catch { b = null; }
        return imagenes[d.Id] = b;
    }

    Control CrearPortada(Disco d)
    {
        var img = Imagen(d);
        Control cara = img != null
            ? new Image { Source = img, Stretch = Stretch.UniformToFill, Width = Lado, Height = Lado }
            : new Border
            {
                Width = Lado, Height = Lado, Background = new SolidColorBrush(Color.Parse("#24300F")),
                Child = new TextBlock { Text = d.Titulo, TextWrapping = TextWrapping.Wrap, Margin = new Thickness(16),
                    HorizontalAlignment = Avalonia.Layout.HorizontalAlignment.Center, VerticalAlignment = Avalonia.Layout.VerticalAlignment.Center },
            };
        // Reflejo: la misma imagen dada vuelta, desvanecida hacia abajo.
        var reflejo = img != null
            ? new Image { Source = img, Stretch = Stretch.UniformToFill, Width = Lado, Height = Lado,
                RenderTransform = new ScaleTransform(1, -1), Opacity = 0.35,
                OpacityMask = new LinearGradientBrush
                {
                    StartPoint = new RelativePoint(0, 1, RelativeUnit.Relative), EndPoint = new RelativePoint(0, 0, RelativeUnit.Relative),
                    GradientStops = { new GradientStop(Colors.White, 0), new GradientStop(Colors.Transparent, 0.35) },
                } }
            : (Control)new Border { Width = Lado, Height = Lado };
        var pila = new StackPanel { Spacing = 2, Children = { cara, reflejo } };
        pila.PointerPressed += (_, _) => { if (d.Id == actual) ReproducirDisco(d, 0); else IrA(d.Id); };
        pila.Cursor = new Cursor(StandardCursorType.Hand);
        Carrusel.Children.Add(pila);
        return pila;
    }

    void IrA(int i)
    {
        i = Math.Clamp(i, 0, Math.Max(0, discos.Count - 1));
        if (i == actual) return;
        actual = i;
        MostrarCanciones(discos[actual]);
        Animar();
    }

    // Animación: cada cuadro acerca "posicion" a "actual" y redibuja. También cuenta los fps.
    bool animando; int cuadros; DateTime inicio;
    void Animar()
    {
        if (animando) return;
        animando = true; cuadros = 0; inicio = DateTime.Now;
        RequestAnimationFrame(Paso);
    }
    void Paso(TimeSpan _)
    {
        cuadros++;
        posicion += (actual - posicion) * 0.22;
        if (Math.Abs(actual - posicion) < 0.005) posicion = actual;
        Dibujar();
        if (posicion != actual) { RequestAnimationFrame(Paso); return; }
        animando = false;
        var seg = (DateTime.Now - inicio).TotalSeconds;
        if (seg > 0.05) Fps.Text = $"{Math.Round(cuadros / seg)} fps";
    }

    void Dibujar()
    {
        if (discos.Count == 0) return;
        int desde = Math.Max(0, actual - Visibles), hasta = Math.Min(discos.Count - 1, actual + Visibles);
        foreach (var id in nodos.Keys.Where(id => id < desde || id > hasta).ToList())
        { Carrusel.Children.Remove(nodos[id]); nodos.Remove(id); }

        double cx = Escenario.Bounds.Width / 2, cy = Escenario.Bounds.Height * 0.38;
        for (int i = desde; i <= hasta; i++)
        {
            if (!nodos.TryGetValue(i, out var n)) nodos[i] = n = CrearPortada(discos[i]);
            double k = i - posicion;                       // distancia al centro
            double a = Math.Clamp(k, -1, 1);               // 0 al centro, ±1 a los lados
            double x = Math.Abs(k) <= 1 ? k * 160 : Math.Sign(k) * (160 + (Math.Abs(k) - 1) * 44);
            double escala = 1 - Math.Abs(a) * 0.12;
            n.RenderTransform = new TransformGroup
            {
                Children = { new Rotate3DTransform(0, -a * 72, 0, 0, 0, 0, 900), new ScaleTransform(escala, escala) },
            };
            n.RenderTransformOrigin = new RelativePoint(0.5, 0.25, RelativeUnit.Relative);
            Canvas.SetLeft(n, cx + x - Lado / 2);
            Canvas.SetTop(n, cy - Lado / 2);
            n.ZIndex = 1000 - (int)Math.Round(Math.Abs(k) * 10);
        }
        var d = discos[actual];
        RotuloTitulo.Text = d.Titulo;
        RotuloArtista.Text = d.Anio > 0 ? $"{d.Artista} · {d.Anio}" : d.Artista;
        if (Lista.ItemCount == 0 || Lista.Tag != d) MostrarCanciones(d);
    }

    // ---------- Lista y reproductor ----------
    void MostrarCanciones(Disco d)
    {
        Lista.Tag = d;
        Lista.ItemsSource = d.Canciones.Select((c, i) => $"{(c.Pista > 0 ? c.Pista : i + 1),3}   {c.Titulo}").ToList();
    }

    void ReproducirDisco(Disco d, int i)
    {
        discoSonando = d;
        reproductor.ReproducirCola(d.Canciones, i);
    }

    void ActualizarSonando()
    {
        var c = reproductor.Actual;
        SonandoTitulo.Text = c?.Titulo ?? "—";
        SonandoArtista.Text = discoSonando?.Artista ?? "";
        MiniPortada.Source = discoSonando != null ? Imagen(discoSonando) : null;
        Reproducir.Content = reproductor.Sonando ? "⏸" : "▶";
    }

    static string Mmss(TimeSpan t) => $"{(int)t.TotalMinutes}:{t.Seconds:00}";
}
