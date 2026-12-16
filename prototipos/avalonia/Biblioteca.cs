// Biblioteca.cs: lee una carpeta de música y agrupa las canciones en discos.
// Hace lo mismo que biblioteca.go de la prueba Wails, para comparar.
using System;
using System.Collections.Concurrent;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.Linq;
using System.Threading.Tasks;

namespace PruebaAvalonia;

public record Cancion(int Id, string Titulo, int Pista, int NumDisco, string Ruta);

public class Disco
{
    public int Id { get; set; }
    public string Titulo { get; init; } = "";
    public string Artista { get; init; } = "";
    public int Anio { get; set; }
    public string Genero { get; set; } = "";
    public byte[]? Portada { get; set; }
    public List<Cancion> Canciones { get; } = new();
}

public record Resultado(List<Disco> Discos, int Canciones, double Segundos);

public static class Biblioteca
{
    static readonly HashSet<string> Extensiones = new(StringComparer.OrdinalIgnoreCase) { ".mp3", ".flac", ".m4a", ".ogg" };

    record Leida(string Ruta, string Titulo, string Album, string Artista, string Genero, int Anio, int Pista, int NumDisco, byte[]? Imagen);

    public static Resultado Escanear(string carpeta)
    {
        var reloj = Stopwatch.StartNew();

        // 1. Buscar los archivos de audio (sin detenerse en carpetas sin permiso).
        var opciones = new EnumerationOptions { RecurseSubdirectories = true, IgnoreInaccessible = true };
        var archivos = Directory.EnumerateFiles(carpeta, "*", opciones)
            .Where(r => Extensiones.Contains(Path.GetExtension(r))).ToArray();

        // 2. Leer etiquetas en paralelo (un hilo por núcleo).
        var leidas = new Leida[archivos.Length];
        Parallel.For(0, archivos.Length, i => leidas[i] = LeerArchivo(archivos[i]));

        // 3. Agrupar en discos (mismo artista + mismo álbum = mismo disco).
        var indice = new Dictionary<string, Disco>();
        for (int i = 0; i < leidas.Length; i++)
        {
            var l = leidas[i];
            var clave = (l.Artista + "\0" + l.Album).ToLowerInvariant();
            if (!indice.TryGetValue(clave, out var d))
                indice[clave] = d = new Disco { Titulo = l.Album, Artista = l.Artista, Anio = l.Anio, Genero = l.Genero };
            if (d.Anio == 0) d.Anio = l.Anio;
            if (d.Genero == "") d.Genero = l.Genero;
            if (d.Portada == null && l.Imagen != null) d.Portada = l.Imagen;
            d.Canciones.Add(new Cancion(i, l.Titulo, l.Pista, l.NumDisco, l.Ruta));
        }

        // 4. Ordenar discos por artista y año, y canciones por número de pista.
        var discos = indice.Values
            .OrderBy(d => d.Artista, StringComparer.CurrentCultureIgnoreCase).ThenBy(d => d.Anio).ToList();
        for (int i = 0; i < discos.Count; i++)
        {
            discos[i].Id = i;
            var orden = discos[i].Canciones.OrderBy(c => c.NumDisco).ThenBy(c => c.Pista).ToList();
            discos[i].Canciones.Clear();
            discos[i].Canciones.AddRange(orden);
        }
        return new Resultado(discos, archivos.Length, reloj.Elapsed.TotalSeconds);
    }

    // Lee las etiquetas de un archivo. Sin etiquetas, usa el nombre del archivo y de la carpeta.
    static Leida LeerArchivo(string ruta)
    {
        string titulo = Path.GetFileNameWithoutExtension(ruta);
        string album = Path.GetFileName(Path.GetDirectoryName(ruta)) ?? "";
        string artista = "Artista desconocido", genero = "";
        int anio = 0, pista = 0, disco = 0;
        byte[]? imagen = null;
        try
        {
            using var f = TagLib.File.Create(ruta);
            var t = f.Tag;
            if (!string.IsNullOrWhiteSpace(t.Title)) titulo = t.Title.Trim();
            if (!string.IsNullOrWhiteSpace(t.Album)) album = t.Album.Trim();
            // "Artista del álbum" manda; si no está, el artista de la canción.
            if (!string.IsNullOrWhiteSpace(t.FirstAlbumArtist)) artista = t.FirstAlbumArtist.Trim();
            else if (!string.IsNullOrWhiteSpace(t.FirstPerformer)) artista = t.FirstPerformer.Trim();
            genero = t.FirstGenre?.Trim() ?? "";
            anio = (int)t.Year; pista = (int)t.Track; disco = (int)t.Disc;
            if (t.Pictures.Length > 0) imagen = t.Pictures[0].Data.Data;
        }
        catch { /* archivo dañado o sin etiquetas: se usan los nombres */ }
        return new Leida(ruta, titulo, album, artista, genero, anio, pista, disco, imagen);
    }
}
