// Cruce.swift: compara la música que ya tiene el aparato con la del PC, para no mostrar dos veces la misma
// canción. No sabe de iOS ni de pantallas: se prueba sola (iphone/pruebas/pruebas.swift).
import Foundation

/// Una canción de la app Música del iPhone o iPad.
struct Pista: Sendable {
    let id: Int      // negativo, para no chocar con los del PC
    let disco: Int   // también negativo
    let titulo: String, artista: String, nombreDisco: String, artistaDisco: String, genero: String
    let pista: Int, numDisco: Int, anio: Int, escuchas: Int, agregado: Int
    let segundos: Double
    let archivo: URL
}

struct Cruce: Sendable {
    /// id del PC → la misma canción en el aparato.
    var iguales: [Int: URL] = [:]
    /// Las que solo están en el aparato.
    var propias: [Pista] = []

    /// La misma canción: igual título, igual artista o disco, y casi la misma duración.
    init(_ pistas: [Pista], conPC delPC: [[String: Any]]) {
        var porTitulo: [String: [[String: Any]]] = [:]
        for c in delPC { porTitulo[Self.simple(c["titulo"]), default: []].append(c) }
        for p in pistas {
            let artista = Self.simple(p.artista), disco = Self.simple(p.nombreDisco)
            let parecidas = (porTitulo[Self.simple(p.titulo)] ?? []).filter { c in
                let segundos = (c["duracionMs"] as? Double ?? 0) / 1000
                return abs(segundos - p.segundos) < 4 && (Self.simple(c["artista"]) == artista || Self.simple(c["disco"]) == disco)
            }
            // La del mismo disco, si está; si no, otra versión de la misma canción sirve igual.
            let mejor = parecidas.first { Self.simple($0["disco"]) == disco } ?? parecidas.first
            if let id = mejor?["id"] as? Int { iguales[id] = p.archivo } else { propias.append(p) }
        }
    }
    init() {}

    /// El «disco» de las canciones que no dicen de cuál son.
    static let sueltas = -1

    /// Sin mayúsculas, acentos ni signos: «¡Qué Día!» y «que dia» son lo mismo.
    static func simple(_ t: Any?) -> String {
        String((t as? String ?? "").folding(options: [.diacriticInsensitive, .caseInsensitive], locale: nil)
            .unicodeScalars.filter(CharacterSet.alphanumerics.contains).map(Character.init))
    }

    // ---------- Con la forma que esperan las pantallas (la de internal/biblioteca/consultas.go) ----------

    func canciones() -> [[String: Any]] {
        propias.sorted { ($0.disco, $0.numDisco, $0.pista, $0.titulo) < ($1.disco, $1.numDisco, $1.pista, $1.titulo) }.map { p -> [String: Any] in
            ["id": p.id, "titulo": p.titulo, "artista": p.artista, "pista": p.pista, "numDisco": p.numDisco,
             "duracionMs": Int(p.segundos * 1000), "escuchas": p.escuchas, "calificacion": 0, "tieneLetra": false, "tieneAcordes": false,
             "discoId": p.disco, "disco": p.nombreDisco, "portada": Self.huella(p.disco), "color": "", "genero": p.genero]
        }
    }

    func discos() -> [[String: Any]] {
        Dictionary(grouping: propias, by: \.disco).map { (id, ps) -> [String: Any] in
            let p = ps[0]
            return ["id": id, "titulo": p.nombreDisco, "artista": p.artistaDisco, "artistaOrden": p.artistaDisco, "anio": p.anio, "genero": p.genero,
                    "portada": Self.huella(id), "color": "", "canciones": ps.count, "escuchas": ps.map(\.escuchas).reduce(0, +),
                    "agregado": ps.map(\.agregado).max() ?? 0, "calificacion": 0, "duracionMs": Int(ps.map(\.segundos).reduce(0, +) * 1000)]
        }.sorted { ($0["id"] as? Int ?? 0) < ($1["id"] as? Int ?? 0) }
    }

    /// El nombre de la portada: «ipad» y el número del disco. Las sueltas no llevan.
    static func huella(_ disco: Int) -> String { disco == sueltas ? "" : "ipad\(-disco)" }
}
