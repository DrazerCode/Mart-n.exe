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

    override func viewDidLoad() {
        super.viewDidLoad()
        // El fondo de paleta.css (--bg), claro u oscuro, para que no destelle al abrir.
        let fondo = UIColor { $0.userInterfaceStyle == .dark ? UIColor(red: 0.094, green: 0.09, blue: 0.071, alpha: 1)
                                                              : UIColor(red: 0.949, green: 0.925, blue: 0.878, alpha: 1) }
        view.backgroundColor = fondo

        puente = Puente(pantalla: self)
        let ajustes = WKWebViewConfiguration()
        ajustes.setURLSchemeHandler(Servidor(pc: puente.pc, biblioteca: puente.biblioteca), forURLScheme: "martin")
        // El metrónomo y las notas del Afinador suenan desde la página, sin pedir un toque cada vez.
        ajustes.allowsInlineMediaPlayback = true
        ajustes.mediaTypesRequiringUserActionForPlayback = []
        ajustes.userContentController.addScriptMessageHandler(puente, contentWorld: .page, name: "martin")

        web = WKWebView(frame: view.bounds, configuration: ajustes)
        web.autoresizingMask = [.flexibleWidth, .flexibleHeight]
        web.isOpaque = false
        web.backgroundColor = fondo
        // La página usa env(safe-area-inset-…) para no quedar bajo la cámara.
        web.scrollView.contentInsetAdjustmentBehavior = .never
        web.uiDelegate = self
        view.addSubview(web)
        puente.web = web
        web.load(URLRequest(url: URL(string: "martin://app/index.html")!))
    }
}

extension Pantalla: WKUIDelegate {
    /// Los enlaces que se abren aparte (YouTube Music en el Descubridor) van al navegador o a su app.
    func webView(_ webView: WKWebView, createWebViewWith configuration: WKWebViewConfiguration,
                 for accion: WKNavigationAction, windowFeatures: WKWindowFeatures) -> WKWebView? {
        if let url = accion.request.url, url.scheme == "https" { UIApplication.shared.open(url) }
        return nil
    }
}
