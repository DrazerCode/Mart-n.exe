// PC.swift: habla con el Remoto de Martín.exe en el PC (internal/remoto).
// La dirección es la misma del código QR: http://<ip>:47810/<clave>/
import Foundation

@MainActor
final class PC {
    private(set) var direccion = UserDefaults.standard.string(forKey: "direccion")

    /// Prueba la dirección y, si responde Martín.exe, la recuerda.
    func conectar(_ texto: String) async throws {
        var limpia = texto.trimmingCharacters(in: .whitespacesAndNewlines)
        if !limpia.hasSuffix("/") { limpia += "/" }
        // Solo direcciones del Remoto: http, con el puerto y la clave.
        guard let url = URL(string: limpia), url.scheme == "http", url.host != nil, url.pathComponents.count == 2 else {
            throw Falla("Esa no es la dirección del Remoto")
        }
        let anterior = direccion
        direccion = limpia
        do {
            let (datos, _) = try await traer("ahora")
            _ = try JSONSerialization.jsonObject(with: datos, options: .fragmentsAllowed)
        } catch {
            direccion = anterior
            throw error
        }
        UserDefaults.standard.set(limpia, forKey: "direccion")
    }

    private func url(_ ruta: String) throws -> URL {
        guard let direccion, let url = URL(string: direccion + ruta) else { throw Falla("Falta conectar el PC") }
        return url
    }

    func traer(_ ruta: String) async throws -> (Data, URLResponse) {
        var pedido = URLRequest(url: try url(ruta))
        pedido.timeoutInterval = 10
        let r = try await URLSession.shared.data(for: pedido)
        try revisar(r.1)
        return r
    }

    /// Baja un archivo a una ubicación temporal (sin cargarlo entero en memoria).
    func bajar(_ ruta: String) async throws -> URL {
        let (archivo, respuesta) = try await URLSession.shared.download(from: try url(ruta))
        try revisar(respuesta)
        return archivo
    }

    private func revisar(_ respuesta: URLResponse) throws {
        let codigo = (respuesta as? HTTPURLResponse)?.statusCode ?? 0
        guard codigo == 200 else { throw Falla("El PC respondió \(codigo)") }
    }
}
