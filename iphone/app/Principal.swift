// Principal.swift: arranque de la app de iPhone. Crea la ventana y pone dentro una página web
// (iphone/web/), igual que Wails en el escritorio: la interfaz es JavaScript y lo que la página
// no puede hacer sola (micrófono, música guardada, pantalla bloqueada) lo hace Swift.
import UIKit
import WebKit

@main
final class Aplicacion: UIResponder, UIApplicationDelegate {}

// @objc(Ventana): Info.plist la busca por ese nombre.
@objc(Ventana)
final class Ventana: UIResponder, UIWindowSceneDelegate {
    var window: UIWindow?

    func scene(_ scene: UIScene, willConnectTo session: UISceneSession, options: UIScene.ConnectionOptions) {
        guard let escena = scene as? UIWindowScene else { return }
        let ventana = UIWindow(windowScene: escena)
        ventana.rootViewController = Pantalla()
        ventana.makeKeyAndVisible()
        window = ventana
    }
}

final class Pantalla: UIViewController {
    private var web: WKWebView!
    private var puente: Puente!

    override var preferredStatusBarStyle: UIStatusBarStyle { .lightContent }

    override func viewDidLoad() {
        super.viewDidLoad()
        let fondo = UIColor(red: 0x18 / 255, green: 0x17 / 255, blue: 0x12 / 255, alpha: 1) // --bg oscuro
        view.backgroundColor = fondo

        puente = Puente(pantalla: self)
        let ajustes = WKWebViewConfiguration()
        ajustes.setURLSchemeHandler(Archivos(), forURLScheme: "martin")
        ajustes.userContentController.addScriptMessageHandler(puente, contentWorld: .page, name: "martin")

        web = WKWebView(frame: view.bounds, configuration: ajustes)
        web.autoresizingMask = [.flexibleWidth, .flexibleHeight]
        web.isOpaque = false
        web.backgroundColor = fondo
        // La página usa env(safe-area-inset-…) para no quedar bajo la cámara.
        web.scrollView.contentInsetAdjustmentBehavior = .never
        view.addSubview(web)
        puente.web = web
        web.load(URLRequest(url: URL(string: "martin://app/index.html")!))
    }
}

/// Entrega los archivos de la carpeta web/ de la app en martin://app/…
/// (con file:// los módulos de JavaScript no cargan).
final class Archivos: NSObject, WKURLSchemeHandler {
    private let tipos = ["html": "text/html", "js": "text/javascript", "css": "text/css",
                         "svg": "image/svg+xml", "png": "image/png", "woff2": "font/woff2"]

    func webView(_ webView: WKWebView, start tarea: WKURLSchemeTask) {
        guard let url = tarea.request.url,
              let raiz = Bundle.main.resourceURL?.appendingPathComponent("web").standardizedFileURL else { return }
        let archivo = raiz.appendingPathComponent(url.path).standardizedFileURL
        guard archivo.path.hasPrefix(raiz.path + "/"), let datos = try? Data(contentsOf: archivo) else {
            tarea.didFailWithError(URLError(.fileDoesNotExist))
            return
        }
        let tipo = tipos[archivo.pathExtension] ?? "application/octet-stream"
        tarea.didReceive(HTTPURLResponse(url: url, statusCode: 200, httpVersion: "HTTP/1.1", headerFields: [
            "Content-Type": tipo + (tipo.hasPrefix("text/") ? "; charset=utf-8" : ""),
            "Content-Length": String(datos.count),
        ])!)
        tarea.didReceive(datos)
        tarea.didFinish()
    }

    func webView(_ webView: WKWebView, stop tarea: WKURLSchemeTask) {}
}
