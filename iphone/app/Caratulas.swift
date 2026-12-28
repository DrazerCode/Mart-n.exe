// Caratulas.swift: las portadas de la música que ya estaba en el iPhone o iPad.
//
// Se piden cientos de una vez y leer cada una demora, así que van de a tres, primero la última pedida (la que se
// está mirando), y quedan guardadas para la próxima. Cada una tiene un tiempo máximo: en la 0.1.2 se pedían todas
// juntas, ocupaban los hilos de Swift y la app dejaba de responder a todo lo demás.
import AVFoundation
import MediaPlayer
import UIKit

@MainActor
final class Caratulas {
    struct Fuente {
        let cancion: MPMediaItem
        let archivo: URL
    }
    var fuentes: [Int: Fuente] = [:] // disco → una canción suya

    private var libres = 3
    private var esperando: [CheckedContinuation<Void, Never>] = []
    private var trabada = false // iOS no entregó una portada a tiempo: desde ahí se sacan del archivo
    private var sinPortada = Set<Int>()

    func portada(_ disco: Int, _ lado: Int) async -> Data? {
        guard let f = fuentes[disco], !sinPortada.contains(disco) else { return nil }
        let copia = FileManager.default.urls(for: .cachesDirectory, in: .userDomainMask)[0].appendingPathComponent("ipad\(-disco)-\(lado).jpg")
        if let d = try? Data(contentsOf: copia) { return d }

        await tomarTurno()
        defer { soltarTurno() }
        if let d = try? Data(contentsOf: copia) { return d } // la pidieron dos veces
        var imagen: UIImage?
        if !trabada {
            let r = await Self.conLimite(4) { listo in
                DispatchQueue.global(qos: .userInitiated).async { listo(f.cancion.artwork?.image(at: CGSize(width: lado, height: lado))) }
            }
            trabada = !r.aTiempo
            imagen = r.imagen
        }
        if imagen == nil {
            imagen = await Self.conLimite(6) { listo in Task.detached { listo(await Self.incrustada(f.archivo)) } }.imagen
        }
        guard let imagen, let datos = Self.achicar(imagen, lado) else { sinPortada.insert(disco); return nil }
        try? datos.write(to: copia)
        return datos
    }

    /// La portada que viene dentro del propio archivo de música.
    private nonisolated static func incrustada(_ archivo: URL) async -> UIImage? {
        guard let datos = try? await AVURLAsset(url: archivo).load(.commonMetadata) else { return nil }
        for m in AVMetadataItem.metadataItems(from: datos, filteredByIdentifier: .commonIdentifierArtwork) {
            if let d = try? await m.load(.dataValue), let i = UIImage(data: d) { return i }
        }
        return nil
    }

    private static func achicar(_ imagen: UIImage, _ lado: Int) -> Data? {
        let mayor = max(imagen.size.width * imagen.scale, imagen.size.height * imagen.scale)
        guard mayor > 0 else { return nil }
        let k = min(1, CGFloat(lado) / mayor) * imagen.scale
        let chica = imagen.preparingThumbnail(of: CGSize(width: imagen.size.width * k, height: imagen.size.height * k))
        return (chica ?? imagen).jpegData(compressionQuality: 0.85)
    }

    // ---------- De a tres y con tiempo máximo ----------

    private func tomarTurno() async {
        if libres > 0 { libres -= 1; return }
        await withCheckedContinuation { esperando.append($0) }
    }
    private func soltarTurno() {
        if let otro = esperando.popLast() { otro.resume() } else { libres += 1 }
    }

    private struct Resultado { let imagen: UIImage?; let aTiempo: Bool }

    /// Responde una sola vez: con la imagen o, si se pasa del tiempo, sin ella.
    private final class Respuesta: @unchecked Sendable {
        private let candado = NSLock()
        private var seguir: CheckedContinuation<Resultado, Never>?
        init(_ c: CheckedContinuation<Resultado, Never>) { seguir = c }
        func dar(_ r: Resultado) {
            candado.lock()
            let c = seguir
            seguir = nil
            candado.unlock()
            c?.resume(returning: r)
        }
    }
    private nonisolated static func conLimite(_ segundos: Double, _ trabajo: @escaping (@escaping @Sendable (UIImage?) -> Void) -> Void) async -> Resultado {
        await withCheckedContinuation { c in
            let respuesta = Respuesta(c)
            DispatchQueue.global().asyncAfter(deadline: .now() + segundos) { respuesta.dar(Resultado(imagen: nil, aTiempo: false)) }
            trabajo { respuesta.dar(Resultado(imagen: $0, aTiempo: true)) }
        }
    }
}
