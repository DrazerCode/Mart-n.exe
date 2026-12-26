// Musica.swift: guarda canciones en el teléfono y las toca, también con la pantalla bloqueada.
// Los archivos quedan en Library/Application Support/musica/<id>.<mp3|flac|m4a> y su portada en <id>.jpg.
import AVFoundation
import MediaPlayer
import UIKit

struct Cancion {
    let id: Int
    let titulo, artista, disco, portada: String
}

@MainActor
final class Musica: NSObject, AVAudioPlayerDelegate {
    var alCambiar: (([String: Any]) -> Void)?

    private var reproductor: AVAudioPlayer?
    private var actual: Cancion?
    private var alBloquear: TimeInterval?

    private let carpeta: URL = {
        let base = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0]
        var c = base.appendingPathComponent("musica", isDirectory: true)
        try? FileManager.default.createDirectory(at: c, withIntermediateDirectories: true)
        // Se puede volver a bajar del PC: que no ocupe espacio en la copia de iCloud.
        var valores = URLResourceValues()
        valores.isExcludedFromBackup = true
        try? c.setResourceValues(valores)
        return c
    }()

    override init() {
        super.init()
        // Botones de la pantalla bloqueada y del Centro de control.
        let mandos = MPRemoteCommandCenter.shared()
        mandos.playCommand.addTarget { [weak self] _ in self?.desdeMandos { $0.seguir() } ?? .commandFailed }
        mandos.pauseCommand.addTarget { [weak self] _ in self?.desdeMandos { $0.pausar() } ?? .commandFailed }
        mandos.togglePlayPauseCommand.addTarget { [weak self] _ in self?.desdeMandos { $0.alternar() } ?? .commandFailed }

        // Para saber si siguió sonando: se compara el segundo al salir de la app con el de la vuelta.
        let avisos = NotificationCenter.default
        avisos.addObserver(self, selector: #selector(salio), name: UIApplication.didEnterBackgroundNotification, object: nil)
        avisos.addObserver(self, selector: #selector(volvio), name: UIApplication.willEnterForegroundNotification, object: nil)
    }

    // ---------- Guardar ----------

    func guardar(_ c: Cancion, desde pc: PC) async throws -> [String: Any] {
        let temporal = try await pc.bajar("audio/\(c.id)")
        defer { try? FileManager.default.removeItem(at: temporal) }
        let destino = carpeta.appendingPathComponent("\(c.id).\(try Self.extensionDe(temporal))")
        try? FileManager.default.removeItem(at: destino)
        try FileManager.default.moveItem(at: temporal, to: destino)
        if !c.portada.isEmpty, let (imagen, _) = try? await pc.traer("portada/\(c.portada)/600") {
            try? imagen.write(to: carpeta.appendingPathComponent("\(c.id).jpg"))
        }
        let bytes = try FileManager.default.attributesOfItem(atPath: destino.path)[.size] as? Int ?? 0
        return ["bytes": bytes]
    }

    /// Qué formato es, por sus primeros bytes (el nombre no viaja desde el PC).
    private static func extensionDe(_ archivo: URL) throws -> String {
        let lector = try FileHandle(forReadingFrom: archivo)
        defer { try? lector.close() }
        let inicio = try lector.read(upToCount: 12) ?? Data()
        if inicio.starts(with: Data("fLaC".utf8)) { return "flac" }
        if inicio.dropFirst(4).starts(with: Data("ftyp".utf8)) { return "m4a" }
        return "mp3"
    }

    private func archivo(_ id: Int) -> URL? {
        ["mp3", "flac", "m4a"].map { carpeta.appendingPathComponent("\(id).\($0)") }
            .first { FileManager.default.fileExists(atPath: $0.path) }
    }

    // ---------- Tocar ----------

    func tocar(_ c: Cancion) throws {
        guard let archivo = archivo(c.id) else { throw Falla("Esa canción no está guardada") }
        // .playback: suena aunque el teléfono esté en silencio y sigue con la pantalla bloqueada.
        let sesion = AVAudioSession.sharedInstance()
        try sesion.setCategory(.playback, mode: .default)
        try sesion.setActive(true)
        let nuevo = try AVAudioPlayer(contentsOf: archivo)
        nuevo.delegate = self
        guard nuevo.play() else { throw Falla("El iPhone no pudo tocar el archivo") }
        reproductor = nuevo
        actual = c
        publicar()
    }

    func alternar() { reproductor?.isPlaying == true ? pausar() : seguir() }

    func pausar() {
        guard let r = reproductor, r.isPlaying else { return }
        r.pause()
        publicar()
    }

    func seguir() {
        guard let r = reproductor else { return }
        try? AVAudioSession.sharedInstance().setCategory(.playback, mode: .default)
        try? AVAudioSession.sharedInstance().setActive(true)
        r.play()
        publicar()
    }

    nonisolated func audioPlayerDidFinishPlaying(_ player: AVAudioPlayer, successfully flag: Bool) {
        Task { @MainActor in
            self.alBloquear = nil // terminó sola: al volver no se confunde con un corte
            self.publicar()
        }
    }

    /// Cuenta cómo va a la pantalla bloqueada y a la página.
    private func publicar(_ extra: [String: Any] = [:]) {
        guard let r = reproductor, let c = actual else { return }
        var ficha: [String: Any] = [
            MPMediaItemPropertyTitle: c.titulo, MPMediaItemPropertyArtist: c.artista,
            MPMediaItemPropertyAlbumTitle: c.disco, MPMediaItemPropertyPlaybackDuration: r.duration,
            MPNowPlayingInfoPropertyElapsedPlaybackTime: r.currentTime,
            MPNowPlayingInfoPropertyPlaybackRate: r.isPlaying ? 1.0 : 0.0,
        ]
        if let imagen = UIImage(contentsOfFile: carpeta.appendingPathComponent("\(c.id).jpg").path) {
            ficha[MPMediaItemPropertyArtwork] = Self.caratula(imagen)
        }
        MPNowPlayingInfoCenter.default().nowPlayingInfo = ficha
        alCambiar?(["sonando": r.isPlaying].merging(extra) { $1 })
    }

    // Fuera del hilo principal: iOS pide la imagen desde otro.
    private nonisolated static func caratula(_ imagen: UIImage) -> MPMediaItemArtwork {
        MPMediaItemArtwork(boundsSize: imagen.size) { _ in imagen }
    }

    // ---------- Pantalla bloqueada ----------

    private func desdeMandos(_ hacer: (Musica) -> Void) -> MPRemoteCommandHandlerStatus {
        guard reproductor != nil else { return .noActionableNowPlayingItem }
        hacer(self)
        publicar(["mandos": true])
        return .success
    }

    @objc private func salio() { alBloquear = reproductor?.isPlaying == true ? reproductor?.currentTime : nil }

    @objc private func volvio() {
        guard let antes = alBloquear, let r = reproductor else { return }
        alBloquear = nil
        publicar(["segundosFuera": max(0, r.currentTime - antes)])
    }
}
