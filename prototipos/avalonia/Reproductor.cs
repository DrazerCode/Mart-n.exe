// Reproductor.cs: reproduce una cola de canciones con NAudio.
// Precarga la siguiente canción para que el cambio sea inmediato.
using System;
using System.Collections.Generic;
using NAudio.Wave;

namespace PruebaAvalonia;

public sealed class Reproductor : IDisposable
{
    WaveOut? salida;
    AudioFileReader? lector, siguiente;
    List<Cancion> cola = new();
    float volumen = 0.8f;
    bool deteniendoAMano;

    public int Posicion { get; private set; } = -1;
    public Cancion? Actual => Posicion >= 0 && Posicion < cola.Count ? cola[Posicion] : null;
    public bool Sonando => salida?.PlaybackState == PlaybackState.Playing;
    public TimeSpan Tiempo => lector?.CurrentTime ?? TimeSpan.Zero;
    public TimeSpan Duracion => lector?.TotalTime ?? TimeSpan.Zero;
    public event Action? Cambio;

    public void ReproducirCola(List<Cancion> canciones, int desde)
    {
        cola = canciones;
        siguiente?.Dispose(); siguiente = null;
        Abrir(desde, new AudioFileReader(cola[desde].Ruta));
    }

    void Abrir(int posicion, AudioFileReader nuevo)
    {
        deteniendoAMano = true;
        salida?.Stop(); salida?.Dispose();
        lector?.Dispose();
        deteniendoAMano = false;

        Posicion = posicion;
        lector = nuevo;
        lector.Volume = volumen;
        salida = new WaveOut();
        salida.PlaybackStopped += AlTerminar;
        salida.Init(lector);
        salida.Play();
        Precargar();
        Cambio?.Invoke();
    }

    void Precargar()
    {
        siguiente?.Dispose(); siguiente = null;
        if (Posicion + 1 < cola.Count)
            try { siguiente = new AudioFileReader(cola[Posicion + 1].Ruta); } catch { }
    }

    void AlTerminar(object? s, StoppedEventArgs e)
    {
        if (deteniendoAMano) return;
        Avalonia.Threading.Dispatcher.UIThread.Post(() => Saltar(1));
    }

    public void Saltar(int delta)
    {
        int nueva = Posicion + delta;
        if (nueva < 0 || nueva >= cola.Count) return;
        if (delta == 1 && siguiente != null) { var s = siguiente; siguiente = null; Abrir(nueva, s); }
        else Abrir(nueva, new AudioFileReader(cola[nueva].Ruta));
    }

    public void Anterior()
    {
        if (lector != null && lector.CurrentTime.TotalSeconds > 3) lector.CurrentTime = TimeSpan.Zero;
        else Saltar(-1);
    }

    public void PlayPausa()
    {
        if (salida == null) return;
        if (Sonando) salida.Pause(); else salida.Play();
        Cambio?.Invoke();
    }

    public void Buscar(double fraccion)
    {
        if (lector != null) lector.CurrentTime = TimeSpan.FromSeconds(fraccion * lector.TotalTime.TotalSeconds);
    }

    public void Volumen(float v)
    {
        volumen = v;
        if (lector != null) lector.Volume = v;
    }

    public void Dispose()
    {
        deteniendoAMano = true;
        salida?.Dispose(); lector?.Dispose(); siguiente?.Dispose();
    }
}
