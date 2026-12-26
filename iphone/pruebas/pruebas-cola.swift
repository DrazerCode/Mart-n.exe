// Pruebas de la cola. compilar.sh las corre en el Mac antes de armar la app.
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
    }
}
