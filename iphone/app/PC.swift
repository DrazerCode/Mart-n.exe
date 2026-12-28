// PC.swift: habla con el Remoto de Martín.exe en el PC (internal/remoto).
// La dirección es la misma del código QR: http://<ip>:47810/<clave>/
//
// Con la app abierta pregunta el estado cada poco (/ahora): así sabe si el PC está y qué suena allá.
import Foundation

@MainActor
final class PC {
    /// Cambió la conexión (true = el PC responde).
    var alCambiar: ((Bool) -> Void)?
    /// Llegó el estado del PC, como texto JSON.
    var alLlegar: ((String) -> Void)?

    private(set) var direccion = UserDefaults.standard.string(forKey: "direccion")
    private(set) var conectado = false
    /// Por qué no se llega al PC, tal como lo dice iOS (vacío si responde).
    private(set) var problema = ""
    private var ronda: Task<Void, Never>?

    /// Dos filas de pedidos. iOS abre pocas conexiones a la vez con cada equipo: con la Colección abierta,
    /// cientos de portadas las ocupaban todas, la pregunta de estado se quedaba esperando y la app creía que
    /// el PC no estaba.
    private let rapidos = PC.sesion(conexiones: 4)            // estado, lecturas y órdenes
    private let pesados = PC.sesion(conexiones: 4, espera: 60) // portadas y canciones
    private static func sesion(conexiones: Int, espera: Double = 10) -> URLSession {
        let c = URLSessionConfiguration.default
        c.httpMaximumConnectionsPerHost = conexiones
        c.timeoutIntervalForRequest = espera
        c.urlCache = nil // lo guardado lo maneja Servidor.swift
        return URLSession(configuration: c)
    }

    /// Prueba la dirección y, si responde Martín.exe, la recuerda.
    func conectar(_ texto: String) async throws {
        var limpia = texto.trimmingCharacters(in: .whitespacesAndNewlines)
        if !limpia.hasSuffix("/") { limpia += "/" }
        guard let url = URL(string: limpia), url.scheme == "http", url.host != nil, url.pathComponents.count == 2 else {
            throw Falla("Esa no es la dirección del Remoto")
        }
        let anterior = direccion
        direccion = limpia
        do {
            _ = try JSONSerialization.jsonObject(with: try await traer("ahora", espera: 6), options: .fragmentsAllowed)
        } catch {
            direccion = anterior
            throw error
        }
        UserDefaults.standard.set(limpia, forKey: "direccion")
        vigilar()
    }

    // ---------- Estado ----------

    func vigilar() {
        ronda?.cancel()
        guard direccion != nil else { return }
        ronda = Task { [weak self] in
            var fallos = 0
            while !Task.isCancelled, let self {
                do {
                    let datos = try await self.traer("ahora", espera: 4)
                    if Task.isCancelled { return }
                    fallos = 0
                    self.problema = ""
                    self.poner(true)
                    self.alLlegar?(String(decoding: datos, as: UTF8.self))
                } catch {
                    if Task.isCancelled { return }
                    fallos += 1
                    self.problema = error.localizedDescription
                    if fallos > 2 || !self.conectado { self.poner(false) } // uno o dos tropiezos no cuentan
                }
                try? await Task.sleep(nanoseconds: self.conectado ? 1_500_000_000 : 4_000_000_000)
            }
        }
    }

    func dejarDeVigilar() { ronda?.cancel() }

    private func poner(_ si: Bool) {
        guard si != conectado else { return }
        conectado = si
        if si { Task { await mandarPendientes() } }
        alCambiar?(si)
    }

    // ---------- Pedidos ----------

    func url(_ ruta: String) throws -> URL {
        guard let direccion, let url = URL(string: direccion + ruta) else { throw Falla("Falta conectar el PC") }
        return url
    }

    func traer(_ ruta: String, espera: Double = 10) async throws -> Data {
        let portada = ruta.hasPrefix("portada/")
        return try await pedir(URLRequest(url: try url(ruta), timeoutInterval: portada ? 60 : espera), por: portada ? pesados : rapidos)
    }

    func mandar(_ ruta: String, _ cuerpo: String) async throws -> Data {
        var p = URLRequest(url: try url(ruta), timeoutInterval: 8)
        p.httpMethod = "POST"
        p.httpBody = Data(cuerpo.utf8)
        return try await pedir(p, por: rapidos)
    }

    /// Baja un archivo a una ubicación temporal (sin cargarlo entero en memoria).
    func bajar(_ ruta: String) async throws -> URL {
        let (archivo, respuesta) = try await pesados.download(from: try url(ruta))
        try revisar(respuesta)
        return archivo
    }

    private func pedir(_ p: URLRequest, por sesion: URLSession) async throws -> Data {
        let (datos, respuesta) = try await sesion.data(for: p)
        try revisar(respuesta)
        return datos
    }

    private func revisar(_ respuesta: URLResponse) throws {
        let codigo = (respuesta as? HTTPURLResponse)?.statusCode ?? 0
        guard (200..<300).contains(codigo) else { throw Falla("El PC respondió \(codigo)") }
    }

    // ---------- Órdenes ----------

    /// Lo que no se puede perder si el PC está apagado: se guarda y se manda al volver a conectarse.
    private static let importantes: Set<String> = ["escucha", "favorita", "calificar"]
    private var pendientes: [String] {
        get { UserDefaults.standard.stringArray(forKey: "pendientes") ?? [] }
        set { UserDefaults.standard.set(Array(newValue.suffix(500)), forKey: "pendientes") }
    }

    /// Manda una orden ({ accion, valor } en JSON).
    func orden(_ cuerpo: String) async throws {
        do { _ = try await mandar("orden", cuerpo) } catch {
            let accion = (try? JSONSerialization.jsonObject(with: Data(cuerpo.utf8)) as? [String: Any])?["accion"] as? String
            guard let accion, Self.importantes.contains(accion) else { throw error }
            pendientes.append(cuerpo)
        }
    }

    private func mandarPendientes() async {
        while let primera = pendientes.first {
            guard (try? await mandar("orden", primera)) != nil else { return }
            if !pendientes.isEmpty { pendientes.removeFirst() }
        }
    }
}
