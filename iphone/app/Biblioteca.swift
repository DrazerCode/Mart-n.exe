// Biblioteca.swift: la música que ya está en el iPhone o iPad (la de la app Música, pasada con iTunes o
// Finder). Solo se lee: iOS no deja cambiarla ni borrarla desde otra app. No se copia: se toca desde donde está.
//
// Las canciones de Apple Music por suscripción no traen archivo y quedan fuera.
import AVFoundation
import MediaPlayer
import UIKit

@MainActor
final class Biblioteca {
    /// Cambió lo que hay (o el permiso).
    var alCambiar: (() -> Void)?

    private(set) var cruce = Cruce()
    var total: Int { pistas.count }
    private let caratulas = Caratulas()
    private var listas = Listas()
    private var pistas: [Pista] = []
    private var leidaEn: Date?

    func estado() -> [String: Any] {
        let permiso: String
        switch MPMediaLibrary.authorizationStatus() {
        case .authorized: permiso = "si"
        case .notDetermined: permiso = "falta"
        default: permiso = "no"
        }
        return ["permiso": permiso, "total": total, "iguales": Array(cruce.iguales.keys)]
    }

    // ---------- Permiso ----------

    /// Al abrir: pide el permiso la primera vez. Si la app se cerró justo al pedirlo (BloomBox podría no
    /// tenerlo), no insiste sola: queda el botón de «En este iPad».
    func abrir() async {
        guard MPMediaLibrary.authorizationStatus() == .notDetermined else { return await leer() }
        if !UserDefaults.standard.bool(forKey: "biblioteca.pidiendo") { await pedirPermiso() }
    }

    func pedirPermiso() async {
        if MPMediaLibrary.authorizationStatus() == .denied, let ajustes = URL(string: UIApplication.openSettingsURLString) {
            await UIApplication.shared.open(ajustes) // iOS pregunta una sola vez: después se cambia en Ajustes
            return
        }
        UserDefaults.standard.set(true, forKey: "biblioteca.pidiendo")
        _ = await Self.preguntar()
        UserDefaults.standard.removeObject(forKey: "biblioteca.pidiendo")
        await leer()
    }

    // Fuera del hilo principal: iOS responde desde otro.
    private nonisolated static func preguntar() async -> MPMediaLibraryAuthorizationStatus {
        await withCheckedContinuation { r in MPMediaLibrary.requestAuthorization { r.resume(returning: $0) } }
    }

    // ---------- Leer ----------

    /// Lee todo de nuevo solo si la biblioteca cambió.
    func leer() async {
        guard MPMediaLibrary.authorizationStatus() == .authorized else { alCambiar?(); return }
        let fecha = MPMediaLibrary.default().lastModifiedDate
        guard fecha != leidaEn else { return }
        leidaEn = fecha
        (pistas, caratulas.fuentes) = await Self.leerTodo()
        await cruzar(avisar: false)
        alCambiar?()
    }

    // En un hilo aparte: leer miles de canciones demora, y en los de Swift frenaría lo demás.
    private nonisolated static func leerTodo() async -> ([Pista], [Int: Caratulas.Fuente]) {
        await withCheckedContinuation { r in
            DispatchQueue.global(qos: .userInitiated).async { r.resume(returning: leerSeguido()) }
        }
    }

    private nonisolated static func leerSeguido() -> ([Pista], [Int: Caratulas.Fuente]) {
        var pistas: [Pista] = []
        var fuentes: [Int: Caratulas.Fuente] = [:]
        for c in MPMediaQuery.songs().items ?? [] {
            guard let archivo = c.assetURL else { continue } // en la nube o con protección
            // iOS inventa un disco para cada canción que no lo dice: aquí van todas juntas.
            let nombre = c.albumTitle ?? "", suelta = nombre.isEmpty
            let disco = suelta ? Cruce.sueltas : corto(c.albumPersistentID)
            let artista = c.artist ?? ""
            pistas.append(Pista(
                id: corto(c.persistentID), disco: disco, titulo: c.title ?? "", artista: artista, nombreDisco: suelta ? "Sin disco" : nombre,
                artistaDisco: suelta ? "" : c.albumArtist ?? artista, genero: suelta ? "" : c.genre ?? "", pista: suelta ? 0 : c.albumTrackNumber,
                numDisco: max(1, c.discNumber), anio: suelta ? 0 : c.releaseDate.map { Calendar.current.component(.year, from: $0) } ?? 0,
                escuchas: c.playCount, agregado: suelta ? 0 : Int(c.dateAdded.timeIntervalSince1970), segundos: c.playbackDuration, archivo: archivo))
            if fuentes[disco] == nil, !suelta { fuentes[disco] = Caratulas.Fuente(cancion: c, archivo: archivo) }
        }
        return (pistas, fuentes)
    }

    /// El número de iOS no cabe exacto en JavaScript: se usan 52 bits, en negativo.
    private nonisolated static func corto(_ id: MPMediaEntityPersistentID) -> Int { -Int(id & 0xF_FFFF_FFFF_FFFF) - 2 }

    /// Compara con la última lista que se leyó del PC.
    func cruzar(avisar: Bool = true) async {
        guard !pistas.isEmpty else { return }
        let (nuevo, listo) = await Self.calcular(pistas)
        let cambio = nuevo.iguales != cruce.iguales || nuevo.propias.count != cruce.propias.count
        (cruce, listas) = (nuevo, listo)
        if avisar, cambio { alCambiar?() }
    }

    /// Lo que piden las pantallas, ya armado: así responder es inmediato.
    private struct Listas {
        var discos: [[String: Any]] = [], canciones: [[String: Any]] = []
        var porDisco: [Int: [[String: Any]]] = [:]
        var archivos: [Int: URL] = [:]
    }
    private nonisolated static func calcular(_ pistas: [Pista]) async -> (Cruce, Listas) {
        let copia = try? Data(contentsOf: Servidor.lectura("leer/canciones"))
        let delPC = copia.flatMap { try? JSONSerialization.jsonObject(with: $0) as? [[String: Any]] } ?? []
        let cruce = Cruce(pistas, conPC: delPC)
        var listas = Listas()
        listas.discos = cruce.discos()
        listas.canciones = cruce.canciones()
        listas.porDisco = Dictionary(grouping: listas.canciones) { $0["discoId"] as? Int ?? 0 }
        listas.archivos = cruce.iguales
        for p in cruce.propias { listas.archivos[p.id] = p.archivo }
        return (cruce, listas)
    }

    // ---------- Lo que piden las pantallas y el reproductor ----------

    func archivo(_ id: Int) -> URL? { listas.archivos[id] }

    /// Las canciones o discos que solo están aquí, para sumarlos a los del PC. nil si la ruta no es de esas.
    func propio(_ ruta: String) -> [[String: Any]]? {
        switch ruta {
        case "discos": return listas.discos
        case "leer/canciones": return listas.canciones
        default:
            guard ruta.hasPrefix("disco/-"), let id = Int(ruta.dropFirst("disco/".count)) else { return nil }
            return listas.porDisco[id] ?? []
        }
    }

    func letra(_ id: Int) async -> String {
        guard let archivo = archivo(id) else { return "" }
        return (try? await AVURLAsset(url: archivo).load(.lyrics)) ?? ""
    }

    func portada(_ huella: String, _ lado: Int) async -> Data? {
        guard huella.hasPrefix("ipad"), let n = Int(huella.dropFirst(4)) else { return nil }
        return await caratulas.portada(-n, lado)
    }
}
