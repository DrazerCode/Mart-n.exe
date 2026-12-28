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
    private(set) var total = 0
    private var pistas: [Pista] = []
    private var representantes: [Int: MPMediaEntityPersistentID] = [:] // disco → una canción suya que tiene portada
    private var portadas: Set<Int> { Set(representantes.keys) }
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
        (pistas, representantes) = await Self.leerTodo()
        total = pistas.count
        await cruzar(avisar: false)
        alCambiar?()
    }

    private nonisolated static func leerTodo() async -> ([Pista], [Int: MPMediaEntityPersistentID]) {
        var pistas: [Pista] = []
        var conPortada: [Int: MPMediaEntityPersistentID] = [:]
        var revisados = Set<Int>()
        for c in MPMediaQuery.songs().items ?? [] {
            guard let archivo = c.assetURL else { continue } // en la nube o con protección
            let disco = corto(c.albumPersistentID)
            let artista = c.artist ?? "", titulo = c.title ?? ""
            pistas.append(Pista(
                id: corto(c.persistentID), disco: disco, titulo: titulo, artista: artista, nombreDisco: c.albumTitle ?? "",
                artistaDisco: c.albumArtist ?? artista, genero: c.genre ?? "", pista: c.albumTrackNumber, numDisco: max(1, c.discNumber),
                anio: c.releaseDate.map { Calendar.current.component(.year, from: $0) } ?? 0, escuchas: c.playCount,
                agregado: Int(c.dateAdded.timeIntervalSince1970), segundos: c.playbackDuration, archivo: archivo))
            if revisados.insert(disco).inserted, c.artwork != nil { conPortada[disco] = c.persistentID }
        }
        return (pistas, conPortada)
    }

    /// El número de iOS no cabe exacto en JavaScript: se usan 52 bits, en negativo.
    private nonisolated static func corto(_ id: MPMediaEntityPersistentID) -> Int { -Int(id & 0xF_FFFF_FFFF_FFFF) - 1 }

    /// Compara con la última lista que se leyó del PC.
    func cruzar(avisar: Bool = true) async {
        guard !pistas.isEmpty else { return }
        let nuevo = await Self.calcular(pistas)
        let cambio = nuevo.iguales != cruce.iguales || nuevo.propias.count != cruce.propias.count
        cruce = nuevo
        if avisar, cambio { alCambiar?() }
    }
    private nonisolated static func calcular(_ pistas: [Pista]) async -> Cruce {
        let copia = try? Data(contentsOf: Servidor.lectura("leer/canciones"))
        let delPC = copia.flatMap { try? JSONSerialization.jsonObject(with: $0) as? [[String: Any]] } ?? []
        return Cruce(pistas, conPC: delPC)
    }

    // ---------- Lo que piden las pantallas y el reproductor ----------

    func archivo(_ id: Int) -> URL? { cruce.iguales[id] ?? cruce.propias.first { $0.id == id }?.archivo }

    /// Las canciones o discos que solo están aquí, para sumarlos a los del PC. nil si la ruta no es de esas.
    func propio(_ ruta: String) -> [[String: Any]]? {
        switch ruta {
        case "discos": return cruce.discos(portadas: portadas)
        case "leer/canciones": return cruce.canciones(portadas: portadas)
        default:
            guard ruta.hasPrefix("disco/-"), let id = Int(ruta.dropFirst("disco/".count)) else { return nil }
            return cruce.canciones(portadas: portadas).filter { $0["discoId"] as? Int == id }
        }
    }

    func letra(_ id: Int) async -> String { // el número corto no sirve para buscarla: se busca por su archivo
        guard let archivo = archivo(id) else { return "" }
        return (try? await AVURLAsset(url: archivo).load(.lyrics)) ?? ""
    }

    func portada(_ huella: String, _ lado: Int) async -> Data? {
        guard huella.hasPrefix("ipad"), let n = Int(huella.dropFirst(4)), let id = representantes[-n] else { return nil }
        return await Self.dibujar(id, lado)
    }
    private nonisolated static func dibujar(_ id: MPMediaEntityPersistentID, _ lado: Int) async -> Data? {
        let busqueda = MPMediaQuery(filterPredicates: [MPMediaPropertyPredicate(value: id, forProperty: MPMediaItemPropertyPersistentID)])
        return busqueda.items?.first?.artwork?.image(at: CGSize(width: lado, height: lado))?.jpegData(compressionQuality: 0.85)
    }
}
