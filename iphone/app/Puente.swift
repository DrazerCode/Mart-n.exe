// Puente.swift: la conversación entre la página y Swift.
//
//   Página → Swift:  await pedir("buscar", { valor: 30 })   (web/puente.js)
//                    llega aquí, a atender(), y lo que devuelve es la respuesta.
//   Swift → página:  avisar("musica", …)  llama a los que se anotaron con alAvisar("musica", …).
//
// Para una acción nueva basta agregar un «case» en atender().
import UIKit
import WebKit

/// Un error con el texto que verá Martin.
struct Falla: LocalizedError {
    let errorDescription: String?
    init(_ texto: String) { errorDescription = texto }
}

@MainActor
final class Puente: NSObject, WKScriptMessageHandlerWithReply {
    weak var web: WKWebView?
    private weak var pantalla: UIViewController?
    let pc = PC()
    let biblioteca = Biblioteca()
    private let guardadas: Guardadas
    private let musica: Reproductor
    private let microfono = Microfono()

    init(pantalla: UIViewController) {
        self.pantalla = pantalla
        guardadas = Guardadas(pc: pc)
        musica = Reproductor(pc: pc, guardadas: guardadas, biblioteca: biblioteca)
        super.init()
        musica.alCambiar = { [weak self] in self?.avisar("musica", $0) }
        musica.alFallar = { [weak self] in self?.avisar("aviso", $0) }
        guardadas.alCambiar = { [weak self] in self?.avisar("guardadas", $0) }
        biblioteca.alCambiar = { [weak self] in
            guard let self else { return }
            self.avisar("biblioteca", self.biblioteca.estado())
            self.musica.hayMasMusica()
        }
        microfono.alEscuchar = { [weak self] in self?.avisar("sonido", $0) }
        pc.alLlegar = { [weak self] in self?.avisar("estado", $0) }
        pc.alCambiar = { [weak self] si in
            self?.avisar("conexion", si)
            if si { self?.guardadas.seguir(); self?.musica.hayMasMusica() }
        }
        let avisos = NotificationCenter.default
        avisos.addObserver(self, selector: #selector(aparecio), name: UIApplication.willEnterForegroundNotification, object: nil)
        avisos.addObserver(self, selector: #selector(seFue), name: UIApplication.didEnterBackgroundNotification, object: nil)
        pc.vigilar()
        Task { await biblioteca.abrir() }
    }

    // Solo se pregunta al PC con la app a la vista.
    @objc private func aparecio() {
        pc.vigilar()
        avisar("musica", musica.estado())
        Task { await biblioteca.leer() }
    }
    @objc private func seFue() { pc.dejarDeVigilar(); microfono.cerrar() }

    func userContentController(_ controlador: WKUserContentController, didReceive mensaje: WKScriptMessage,
                               replyHandler responder: @escaping (Any?, String?) -> Void) {
        guard let pedido = mensaje.body as? [String: Any], let accion = pedido["accion"] as? String else {
            return responder(nil, "pedido inválido")
        }
        Task {
            do { responder(try await atender(accion, pedido), nil) }
            catch { responder(nil, error.localizedDescription) }
        }
    }

    private func atender(_ accion: String, _ p: [String: Any]) async throws -> Any? {
        let canciones = (p["canciones"] as? [[String: Any]] ?? []).compactMap(Cancion.init)
        let valor = p["valor"] as? Double ?? 0
        switch accion {
        // El PC
        case "inicio":
            return ["direccion": pc.direccion ?? "", "conectado": pc.conectado, "guardadas": guardadas.estado(),
                    "biblioteca": biblioteca.estado(), "musica": musica.estado()]
        case "conectar":
            try await pc.conectar(p["direccion"] as? String ?? "")
            return pc.direccion
        case "problema": return pc.problema
        case "leerQR":
            guard let pantalla else { return nil }
            return try await LectorQR.leer(sobre: pantalla)
        case "mandar": // un POST del Remoto: «orden» o «hacer/…»
            let ruta = p["ruta"] as? String ?? "", cuerpo = p["cuerpo"] as? String ?? ""
            if ruta == "orden" { try await pc.orden(cuerpo); return "null" }
            guard ruta.hasPrefix("hacer/") else { throw Falla("ruta desconocida") }
            return String(decoding: try await pc.mandar(ruta, cuerpo), as: UTF8.self)

        // La música
        case "reproducir":
            musica.reproducir(canciones, inicio: p["inicio"] as? Int ?? 0, desde: p["desde"] as? Double ?? 0, alAzar: p["alAzar"] as? Bool)
        case "aContinuacion": musica.aContinuacion(canciones)
        case "alFinal": musica.alFinal(canciones)
        case "reservar": musica.reservar(canciones)
        case "vaciarReserva": musica.vaciarReserva()
        case "alternar": musica.alternar()
        case "pausar": musica.pausar()
        case "siguiente": musica.siguiente()
        case "anterior": musica.anterior()
        case "irA": musica.irA(Int(valor))
        case "buscar": musica.buscar(valor)
        case "adelantar": musica.adelantar(valor)
        case "aleatorio": musica.alternarAleatorio()
        case "repetir": musica.cambiarRepetir()
        case "airplay": if let vista = pantalla?.view { musica.elegirSalida(sobre: vista) }

        // Guardar en el teléfono
        case "guardar": guardadas.guardar(canciones)
        case "permisoBiblioteca": await biblioteca.pedirPermiso()
        case "quitar": guardadas.quitar(p["ids"] as? [Int] ?? [])

        // El micrófono
        case "abrirMicrofono":
            musica.pausar()
            return try await microfono.abrir()
        case "cerrarMicrofono": microfono.cerrar()

        default: throw Falla("La app no conoce «\(accion)»")
        }
        return nil
    }

    private func avisar(_ nombre: String, _ datos: Any) {
        web?.callAsyncJavaScript("window.recibirAviso?.(nombre, datos)", arguments: ["nombre": nombre, "datos": datos],
                                 in: nil, in: .page, completionHandler: nil)
    }
}
