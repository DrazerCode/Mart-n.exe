// Puente.swift: la conversación entre la página y Swift.
//
//   Página → Swift:  await pedir("guardar", { id: 12 })   (web/puente.js)
//                    llega aquí, a atender(), y lo que devuelve es la respuesta.
//   Swift → página:  avisar("sonido", […])  llama a los que se anotaron con alAvisar("sonido", …).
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
    private let pc = PC()
    private let musica = Musica()
    private let microfono = Microfono()

    init(pantalla: UIViewController) {
        self.pantalla = pantalla
        super.init()
        musica.alCambiar = { [weak self] datos in self?.avisar("musica", datos) }
        microfono.alEscuchar = { [weak self] datos in self?.avisar("sonido", datos) }
    }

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
        switch accion {
        case "direccion":
            return pc.direccion ?? ""
        case "conectar":
            try await pc.conectar(p["direccion"] as? String ?? "")
            return pc.direccion
        case "leerQR":
            guard let pantalla else { return nil }
            return try await LectorQR.leer(sobre: pantalla)
        case "leer": // una lectura del Remoto, tal cual (texto JSON)
            return String(decoding: try await pc.traer(p["ruta"] as? String ?? "").0, as: UTF8.self)
        case "guardar":
            return try await musica.guardar(try cancion(p), desde: pc)
        case "tocar":
            try musica.tocar(try cancion(p))
            return nil
        case "alternar":
            musica.alternar()
            return nil
        case "abrirMicrofono":
            musica.pausar()
            return try await microfono.abrir()
        case "cerrarMicrofono":
            microfono.cerrar()
            return nil
        case "copiar":
            UIPasteboard.general.string = p["texto"] as? String
            return nil
        default:
            throw Falla("La app no conoce «\(accion)»")
        }
    }

    private func cancion(_ p: [String: Any]) throws -> Cancion {
        guard let id = p["id"] as? Int else { throw Falla("Falta el número de la canción") }
        return Cancion(id: id, titulo: p["titulo"] as? String ?? "", artista: p["artista"] as? String ?? "",
                       disco: p["disco"] as? String ?? "", portada: p["portada"] as? String ?? "")
    }

    private func avisar(_ nombre: String, _ datos: [String: Any]) {
        web?.callAsyncJavaScript("window.recibirAviso?.(nombre, datos)", arguments: ["nombre": nombre, "datos": datos],
                                 in: nil, in: .page, completionHandler: nil)
    }
}
