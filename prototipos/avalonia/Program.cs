// Program.cs: punto de entrada. Arranca Avalonia con la ventana principal.
using Avalonia;

namespace PruebaAvalonia;

internal static class Program
{
    [System.STAThread]
    public static void Main(string[] args) =>
        AppBuilder.Configure<App>()
            .UsePlatformDetect()
            .StartWithClassicDesktopLifetime(args);
}
