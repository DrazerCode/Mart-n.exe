// Pruebas de la cola y del cruce con la música del aparato. compilar.sh las corre en el Mac antes de armar la app.
import Foundation

@main
struct Pruebas {
    static func main() {
        func canciones(_ ids: ClosedRange<Int>) -> [Cancion] { ids.map { Cancion(["id": $0])! } }
        func es(_ que: Bool, _ nombre: String) {
            guard que else { print("FALLA: \(nombre)"); exit(1) }
        }
        func ids(_ c: Cola) -> [Int] { c.orden.map(\.cancion.id) }

        var c = Cola()
        c.reemplazar(canciones(1...4), inicio: 1)
        es(c.actual?.id == 2, "parte en la pista pedida")
        es(c.siguiente()?.id == 3, "avanza")
        c.anterior()
        es(c.actual?.id == 2, "retrocede")

        c.repetir = "una"
        es(c.verSiguiente?.id == 2 && c.siguiente(automatico: true)?.id == 2, "repetir una, si termina sola")
        es(c.siguiente()?.id == 3, "repetir una, con el botón sí avanza")

        c.repetir = "no"
        c.irA(3)
        es(c.verSiguiente == nil && c.siguiente() == nil && c.actual?.id == 4, "se acaba sin moverse")
        c.repetir = "todas"
        es(c.siguiente()?.id == 1, "repetir todas da la vuelta")

        c.aContinuacion(canciones(9...9))
        es(ids(c) == [1, 9, 2, 3, 4], "a continuación")
        c.agregarAlFinal(canciones(10...10))
        es(ids(c).last == 10, "al final")

        c.irA(2)
        c.ponerAleatorio(true)
        es(c.actual?.id == 2 && c.pos == 0 && ids(c).sorted() == [1, 2, 3, 4, 9, 10], "aleatorio no corta ni pierde canciones")
        c.ponerAleatorio(false)
        es(c.actual?.id == 2 && ids(c) == [1, 9, 2, 3, 4, 10], "al apagarlo vuelve el orden")

        c.reemplazar([])
        es(c.vacia && c.actual == nil && c.siguiente() == nil && c.verSiguiente == nil, "cola vacía")
        c.agregarAlFinal(canciones(5...6))
        es(c.actual?.id == 5, "agregar a una cola vacía")
        print("Cola: todo bien")

        // ---------- Cruce ----------
        func pista(_ id: Int, _ titulo: String, _ artista: String, _ disco: String, _ segundos: Double) -> Pista {
            Pista(id: id, disco: -9, titulo: titulo, artista: artista, nombreDisco: disco, artistaDisco: artista, genero: "", pista: -id, numDisco: 1,
                  anio: 0, escuchas: 1, agregado: 5, segundos: segundos, archivo: URL(string: "ipod-library://\(-id)")!)
        }
        let delPC: [[String: Any]] = [
            ["id": 1, "titulo": "¡Qué Día!", "artista": "Los Tal", "disco": "Uno", "duracionMs": 200000.0],
            ["id": 2, "titulo": "Que dia", "artista": "Los Tal", "disco": "En vivo", "duracionMs": 201000.0],
        ]
        let x = Cruce([pista(-1, "que día", "LOS TAL", "En Vivo", 201), pista(-2, "Qué día", "Los Tal", "Uno", 300), pista(-3, "Otra", "Los Tal", "Uno", 200)], conPC: delPC)
        es(x.iguales.keys.sorted() == [2], "reconoce la misma canción, la del mismo disco")
        es(x.propias.map(\.id) == [-2, -3], "otra duración u otro título es otra canción")
        let d = x.discos(portadas: [-9])
        es(d.count == 1 && d[0]["canciones"] as? Int == 2 && d[0]["portada"] as? String == "ipad9", "arma el disco del aparato")
        es(x.canciones(portadas: []).map { $0["id"] as? Int } == [-2, -3], "canciones en orden de pista")
        print("Cruce: todo bien")
    }
}
