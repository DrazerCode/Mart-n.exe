// Guardadas.swift: la música guardada en el teléfono y la fila de descargas.
//
//   Application Support/musica/<id>.<mp3|flac|m4a>   las canciones
//   Application Support/portadas/<huella>-<lado>.jpg  sus portadas
//   Application Support/lecturas/…json                lo último que se leyó del PC (ver Servidor.swift)
//
// Qué guardar (favoritas, lo más escuchado, discos elegidos…) lo decide la página (web/guardado.js).
import UIKit

@MainActor
final class Guardadas {
    var alCambiar: (([String: Any]) -> Void)?

    private let pc: PC
    private(set) var pesos: [Int: Int] = [:] // id → bytes
    private var nombres: [Int: String] = [:] // id → nombre del archivo
    private var fila: [Cancion] = []
    private var total = 0
    private var trabajando = false

    nonisolated static let base: URL = {
        var c = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0]
        try? FileManager.default.createDirectory(at: c, withIntermediateDirectories: true)
        // Todo se puede volver a bajar del PC: que no ocupe espacio en la copia de iCloud.
        var valores = URLResourceValues()
        valores.isExcludedFromBackup = true
        try? c.setResourceValues(valores)
        return c
    }()
    nonisolated static func carpeta(_ nombre: String) -> URL {
        let c = base.appendingPathComponent(nombre, isDirectory: true)
        try? FileManager.default.createDirectory(at: c, withIntermediateDirectories: true)
        return c
    }
    private let musica = Guardadas.carpeta("musica")

    init(pc: PC) {
        self.pc = pc
        let archivos = (try? FileManager.default.contentsOfDirectory(at: musica, includingPropertiesForKeys: [.fileSizeKey])) ?? []
        for a in archivos {
            guard ["mp3", "flac", "m4a"].contains(a.pathExtension), let id = Int(a.deletingPathExtension().lastPathComponent) else {
                try? FileManager.default.removeItem(at: a) // portadas de la app de prueba (0.0.1)
                continue
            }
            anotar(id, a)
        }
    }

    func archivo(_ id: Int) -> URL? { nombres[id].map { musica.appendingPathComponent($0) } }

    func estado() -> [String: Any] {
        ["pesos": Dictionary(uniqueKeysWithValues: pesos.map { (String($0), $1) }),
         "fila": fila.map(\.id), "total": total, "trabajando": trabajando]
    }

    private func anotar(_ id: Int, _ archivo: URL) {
        nombres[id] = archivo.lastPathComponent
        pesos[id] = (try? archivo.resourceValues(forKeys: [.fileSizeKey]))?.fileSize ?? 0
    }

    // ---------- Guardar ----------

    func guardar(_ canciones: [Cancion]) {
        let enFila = Set(fila.map(\.id))
        var vistas = Set<Int>()
        let nuevas = canciones.filter { nombres[$0.id] == nil && !enFila.contains($0.id) && vistas.insert($0.id).inserted }
        if fila.isEmpty { total = 0 }
        fila += nuevas
        total += nuevas.count
        seguir()
    }

    /// Sigue con la fila (también al volver a conectarse con el PC).
    func seguir() {
        alCambiar?(estado())
        guard !trabajando, !fila.isEmpty else { return }
        trabajando = true
        // Si se sale de la app, iOS da unos segundos más; el resto sigue al volver.
        var permiso = UIBackgroundTaskIdentifier.invalid
        permiso = UIApplication.shared.beginBackgroundTask { UIApplication.shared.endBackgroundTask(permiso); permiso = .invalid }
        Task {
            var fallos = 0
            while let c = fila.first, fallos < 2 {
                do {
                    try await bajar(c)
                    fallos = 0
                    sacar(c.id)
                } catch is Falla { // el PC respondió que no: se salta esa canción
                    sacar(c.id)
                } catch {
                    fallos += 1
                }
                alCambiar?(estado())
            }
            trabajando = false
            alCambiar?(estado())
            if permiso != .invalid { UIApplication.shared.endBackgroundTask(permiso) }
        }
    }

    private func sacar(_ id: Int) { fila.removeAll { $0.id == id } }

    private func bajar(_ c: Cancion) async throws {
        let temporal = try await pc.bajar("audio/\(c.id)")
        defer { try? FileManager.default.removeItem(at: temporal) }
        guard fila.contains(where: { $0.id == c.id }) else { return } // se quitó mientras bajaba
        let destino = musica.appendingPathComponent("\(c.id).\(try Self.extensionDe(temporal))")
        try? FileManager.default.removeItem(at: destino)
        try FileManager.default.moveItem(at: temporal, to: destino)
        anotar(c.id, destino)
        // La portada y la letra también quedan, para verlas sin PC.
        let huella = c.texto("portada")
        for lado in [300, 600] where !huella.isEmpty {
            let archivo = Self.portada(huella, lado)
            if !FileManager.default.fileExists(atPath: archivo.path), let d = try? await pc.traer("portada/\(huella)/\(lado)") {
                try? d.write(to: archivo)
            }
        }
        if let letra = try? await pc.traer("leer/letra/\(c.id)") { try? letra.write(to: Servidor.lectura("leer/letra/\(c.id)")) }
    }

    nonisolated static func portada(_ huella: String, _ lado: Int) -> URL {
        carpeta("portadas").appendingPathComponent("\(huella.filter(\.isHexDigit))-\(lado).jpg")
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

    // ---------- Quitar ----------

    func quitar(_ ids: [Int]) {
        for id in ids {
            if fila.contains(where: { $0.id == id }) { sacar(id); total -= 1 }
            if let a = archivo(id) { try? FileManager.default.removeItem(at: a) }
            nombres[id] = nil
            pesos[id] = nil
        }
        alCambiar?(estado())
    }
}
