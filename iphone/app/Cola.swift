// Cola.swift: qué suena y qué viene, con aleatorio y repetir. Es frontend/js/motor-audio/cola.js
// pasada a Swift: con la pantalla bloqueada iOS duerme la página, así que la cola tiene que vivir aquí.
// No sabe de audio ni de pantallas: se prueba sola (iphone/pruebas/pruebas-cola.swift).
import Foundation

struct Cancion {
    let id: Int
    let datos: [String: Any] // la canción tal como la conoce la página

    init?(_ datos: [String: Any]) {
        guard let id = datos["id"] as? Int else { return nil }
        self.id = id
        self.datos = datos
    }
    func texto(_ campo: String) -> String { datos[campo] as? String ?? "" }
    var segundos: Double { (datos["duracionMs"] as? Double ?? 0) / 1000 }
}

struct Cola {
    /// Envuelve la canción, para que la misma pueda estar dos veces en la cola.
    final class Entrada {
        let cancion: Cancion
        init(_ c: Cancion) { cancion = c }
    }

    private(set) var normal: [Entrada] = [] // el orden en que se pidieron
    private(set) var orden: [Entrada] = []  // el orden en que van a sonar
    private(set) var pos = -1
    private(set) var aleatorio = false
    var repetir = "no" // no, todas, una

    var vacia: Bool { orden.isEmpty }
    var actual: Cancion? { orden.indices.contains(pos) ? orden[pos].cancion : nil }

    mutating func reemplazar(_ canciones: [Cancion], inicio: Int = 0) {
        normal = canciones.map(Entrada.init)
        orden = normal
        pos = normal.indices.contains(inicio) ? inicio : (normal.isEmpty ? -1 : 0)
        if aleatorio, pos >= 0 { mezclar(primera: orden[pos]) }
    }

    /// Avanza. automatico = la canción terminó sola (ahí «repetir una» la repite).
    @discardableResult
    mutating func siguiente(automatico: Bool = false) -> Cancion? {
        guard let p = posSiguiente(automatico) else { return nil }
        if p == 0, pos == orden.count - 1, aleatorio, orden.count > 2 {
            let ultima = orden[pos]
            mezclar(primera: nil) // vuelta completa: otro orden, sin repetir la que acaba de sonar
            if orden[0] === ultima { orden.swapAt(0, orden.count - 1) }
        }
        pos = p
        return actual
    }

    /// La que sonaría si la actual termina sola (para tenerla lista).
    var verSiguiente: Cancion? { posSiguiente(true).map { orden[$0].cancion } }

    mutating func anterior() {
        if pos > 0 { pos -= 1 } else if repetir == "todas" { pos = orden.count - 1 }
    }

    mutating func irA(_ p: Int) { if orden.indices.contains(p) { pos = p } }

    mutating func agregarAlFinal(_ canciones: [Cancion]) {
        let nuevas = canciones.map(Entrada.init)
        normal += nuevas
        orden += nuevas
        if pos == -1, !nuevas.isEmpty { pos = 0 }
    }

    mutating func aContinuacion(_ canciones: [Cancion]) {
        guard !vacia else { return agregarAlFinal(canciones) }
        let nuevas = canciones.map(Entrada.init)
        let ahora = orden[pos]
        normal.insert(contentsOf: nuevas, at: (normal.firstIndex { $0 === ahora } ?? normal.count - 1) + 1)
        orden.insert(contentsOf: nuevas, at: pos + 1)
    }

    /// Al encenderlo, la que suena queda primera y el resto se mezcla; al apagarlo vuelve el orden normal.
    mutating func ponerAleatorio(_ si: Bool) {
        aleatorio = si
        guard !vacia else { return }
        let ahora = orden[pos]
        if si { return mezclar(primera: ahora) }
        orden = normal
        pos = orden.firstIndex { $0 === ahora } ?? 0
    }

    mutating func cambiarRepetir() {
        repetir = ["no": "todas", "todas": "una"][repetir] ?? "no"
    }

    private func posSiguiente(_ automatico: Bool) -> Int? {
        if vacia { return nil }
        if automatico, repetir == "una" { return pos }
        if pos < orden.count - 1 { return pos + 1 }
        return repetir == "no" ? nil : 0
    }

    private mutating func mezclar(primera: Entrada?) {
        let resto = normal.filter { $0 !== primera }.shuffled()
        orden = (primera.map { [$0] } ?? []) + resto
        pos = 0
    }
}
