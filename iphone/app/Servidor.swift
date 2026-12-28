// Servidor.swift: lo que la página pide en martin://app/…
//
// Las pantallas son las del Remoto (frontend/remoto), que piden todo con rutas cortas: «discos»,
// «leer/listas», «portada/…». En el PC las responde internal/remoto; aquí, este archivo:
//   1. los archivos de la propia página (carpeta web/ de la app)
//   2. los discos y canciones que solo están en el aparato (Biblioteca.swift), sumados a los del PC
//   3. las lecturas y portadas: se piden al PC y se guarda una copia; sin PC, se responde con la copia
import WebKit

@MainActor
final class Servidor: NSObject, WKURLSchemeHandler {
    private let pc: PC
    private let biblioteca: Biblioteca
    private var enCurso = Set<ObjectIdentifier>()

    init(pc: PC, biblioteca: Biblioteca) { (self.pc, self.biblioteca) = (pc, biblioteca) }

    func webView(_ webView: WKWebView, start tarea: WKURLSchemeTask) {
        let clave = ObjectIdentifier(tarea)
        enCurso.insert(clave)
        Task {
            let ruta = String((tarea.request.url?.path ?? "").drop { $0 == "/" })
            let (codigo, tipo, datos) = await responder(ruta)
            // Si la página ya no lo quiere, responder haría caer la app.
            guard enCurso.remove(clave) != nil, let url = tarea.request.url else { return }
            tarea.didReceive(HTTPURLResponse(url: url, statusCode: codigo, httpVersion: "HTTP/1.1", headerFields: [
                "Content-Type": tipo, "Content-Length": String(datos.count), "Access-Control-Allow-Origin": "*",
            ])!)
            tarea.didReceive(datos)
            tarea.didFinish()
        }
    }

    func webView(_ webView: WKWebView, stop tarea: WKURLSchemeTask) { enCurso.remove(ObjectIdentifier(tarea)) }

    private typealias Respuesta = (Int, String, Data)
    private static let noEsta: Respuesta = (404, "text/plain", Data())
    // La nota musical de siempre, para los discos del aparato que no traen portada.
    private static let sinPortada: Respuesta = (200, "image/svg+xml", Data("""
        <svg xmlns="http://www.w3.org/2000/svg" width="300" height="300" viewBox="-24 -24 72 72" fill="none" stroke="#86816F" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">\
        <rect x="-24" y="-24" width="72" height="72" fill="#39372E" stroke="none"/><path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/></svg>
        """.utf8))

    private func responder(_ ruta: String) async -> Respuesta {
        if let r = await Self.archivoPropio(ruta) { return r }
        if ruta.hasPrefix("medios/portada/") { return await portada(String(ruta.dropFirst("medios/".count))) } // Cover Flow
        if ruta.hasPrefix("portada/") { return await portada(ruta) }
        if ruta == "ahora" || ruta == "discos" || ruta.hasPrefix("disco/") || ruta.hasPrefix("leer/") { return await leerJunto(ruta) }
        return Self.noEsta
    }

    // ---------- Archivos de la página ----------

    private nonisolated static let tipos = ["html": "text/html; charset=utf-8", "js": "text/javascript; charset=utf-8",
        "css": "text/css; charset=utf-8", "svg": "image/svg+xml", "png": "image/png", "woff2": "font/woff2"]

    private nonisolated static func archivoPropio(_ ruta: String) async -> Respuesta? {
        guard let raiz = Bundle.main.resourceURL?.appendingPathComponent("web").standardizedFileURL else { return nil }
        let archivo = raiz.appendingPathComponent(ruta).standardizedFileURL
        guard archivo.path.hasPrefix(raiz.path + "/"), let tipo = tipos[archivo.pathExtension], let datos = try? Data(contentsOf: archivo) else { return nil }
        return (200, tipo, datos)
    }

    // ---------- Portadas ----------

    private nonisolated static func leerArchivo(_ a: URL) async -> Data? { try? Data(contentsOf: a) }

    private func portada(_ ruta: String) async -> Respuesta {
        let partes = ruta.split(separator: "/").map(String.init)
        guard partes.count == 3, let lado = Int(partes[2]), lado == 300 || lado == 600 else { return Self.noEsta }
        if partes[1].hasPrefix("ipad") { return await biblioteca.portada(partes[1], lado).map { (200, "image/jpeg", $0) } ?? Self.sinPortada }
        // Primero las guardadas; después las vistas hace poco (Caches: iOS las borra si falta espacio).
        let guardada = Guardadas.portada(partes[1], lado)
        let vista = FileManager.default.urls(for: .cachesDirectory, in: .userDomainMask)[0].appendingPathComponent("portada-\(guardada.lastPathComponent)")
        for archivo in [guardada, vista] {
            if let d = await Self.leerArchivo(archivo) { return (200, "image/jpeg", d) }
        }
        guard let d = try? await pc.traer(ruta) else { return Self.noEsta }
        try? d.write(to: vista)
        return (200, "image/jpeg", d)
    }

    // ---------- Lecturas ----------

    nonisolated static func lectura(_ ruta: String) -> URL {
        Guardadas.carpeta("lecturas").appendingPathComponent(ruta.map { $0.isLetter || $0.isNumber ? String($0) : "_" }.joined() + ".json")
    }

    /// Lo del PC más lo que solo está en el aparato.
    private func leerJunto(_ ruta: String) async -> Respuesta {
        if ruta.hasPrefix("leer/letra/-"), let id = Int(ruta.dropFirst("leer/letra/".count)) {
            return Self.json(await biblioteca.letra(id))
        }
        if ruta.hasPrefix("disco/-") { return Self.json(biblioteca.propio(ruta) ?? []) }
        guard ruta == "discos" || ruta == "leer/canciones" else { return await leer(ruta) }
        // Con música en el aparato y sin PC no se espera a nadie.
        let soloAqui = !pc.conectado && biblioteca.total > 0 && !FileManager.default.fileExists(atPath: Self.lectura(ruta).path)
        let respuesta = soloAqui ? Self.noEsta : await leer(ruta)
        if ruta == "leer/canciones", respuesta.0 == 200 { await biblioteca.cruzar() }
        guard let propias = biblioteca.propio(ruta), !propias.isEmpty else {
            return soloAqui ? Self.json([[String: Any]]()) : respuesta
        }
        return await Self.sumar(respuesta.2, propias)
    }

    private nonisolated static func sumar(_ delPC: Data, _ propias: [[String: Any]]) async -> Respuesta {
        let suyas = try? JSONSerialization.jsonObject(with: delPC) as? [[String: Any]]
        return json((suyas ?? []) + propias)
    }
    private nonisolated static func json(_ valor: Any) -> Respuesta {
        (200, "application/json", (try? JSONSerialization.data(withJSONObject: valor, options: .fragmentsAllowed)) ?? Data("null".utf8))
    }

    private func leer(_ ruta: String) async -> Respuesta {
        let copia = Self.lectura(ruta)
        // Sin PC se responde al tiro con la copia. Con PC, siempre lo de ahora.
        if !pc.conectado, let d = await Self.sinPC(ruta, copia) { return (200, "application/json", d) }
        if let d = try? await pc.traer(ruta) {
            if ruta != "ahora" { try? d.write(to: copia) }
            return (200, "application/json", d)
        }
        if let d = await Self.sinPC(ruta, copia) { return (200, "application/json", d) }
        return (503, "text/plain", Data())
    }

    private nonisolated static func sinPC(_ ruta: String, _ copia: URL) async -> Data? {
        if let d = try? Data(contentsOf: copia) { return d }
        // Un disco que nunca se abrió: sus canciones se sacan de la lista completa.
        guard ruta.hasPrefix("disco/"), let id = Int(ruta.dropFirst("disco/".count)),
              let d = try? Data(contentsOf: lectura("leer/canciones")),
              let todas = try? JSONSerialization.jsonObject(with: d) as? [[String: Any]] else { return nil }
        let orden = { (c: [String: Any]) in (c["numDisco"] as? Int ?? 1) * 1000 + (c["pista"] as? Int ?? 0) }
        let suyas = todas.filter { $0["discoId"] as? Int == id }.sorted { orden($0) < orden($1) }
        return try? JSONSerialization.data(withJSONObject: suyas)
    }
}
