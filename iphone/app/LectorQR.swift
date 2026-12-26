// LectorQR.swift: abre la cámara y devuelve el texto del primer código QR que vea (nil si se cancela).
import AVFoundation
import UIKit

final class LectorQR: UIViewController, AVCaptureMetadataOutputObjectsDelegate {
    private let captura = AVCaptureSession()
    private let hilo = DispatchQueue(label: "camara") // encender la cámara demora: no en el principal
    private var vista: AVCaptureVideoPreviewLayer!
    private var alTerminar: ((String?) -> Void)?

    static func leer(sobre pantalla: UIViewController) async throws -> String? {
        guard await AVCaptureDevice.requestAccess(for: .video) else { throw Falla("Sin permiso para usar la cámara") }
        let lector = LectorQR()
        try lector.preparar()
        return await withCheckedContinuation { r in
            lector.alTerminar = { r.resume(returning: $0) }
            lector.modalPresentationStyle = .fullScreen
            pantalla.present(lector, animated: true)
        }
    }

    private func preparar() throws {
        guard let camara = AVCaptureDevice.default(for: .video) else { throw Falla("No se encontró la cámara") }
        let entrada = try AVCaptureDeviceInput(device: camara)
        let salida = AVCaptureMetadataOutput()
        guard captura.canAddInput(entrada), captura.canAddOutput(salida) else { throw Falla("No se pudo abrir la cámara") }
        captura.addInput(entrada)
        captura.addOutput(salida)
        salida.setMetadataObjectsDelegate(self, queue: .main)
        guard salida.availableMetadataObjectTypes.contains(.qr) else { throw Falla("La cámara no lee códigos QR") }
        salida.metadataObjectTypes = [.qr]
    }

    override func viewDidLoad() {
        super.viewDidLoad()
        view.backgroundColor = .black
        vista = AVCaptureVideoPreviewLayer(session: captura)
        vista.videoGravity = .resizeAspectFill
        view.layer.addSublayer(vista)
        let cerrar = UIButton(type: .system, primaryAction: UIAction(title: "Cancelar") { [weak self] _ in self?.terminar(nil) })
        cerrar.tintColor = .white
        cerrar.titleLabel?.font = .systemFont(ofSize: 18, weight: .semibold)
        cerrar.translatesAutoresizingMaskIntoConstraints = false
        view.addSubview(cerrar)
        NSLayoutConstraint.activate([
            cerrar.centerXAnchor.constraint(equalTo: view.centerXAnchor),
            cerrar.bottomAnchor.constraint(equalTo: view.safeAreaLayoutGuide.bottomAnchor, constant: -20),
            cerrar.heightAnchor.constraint(greaterThanOrEqualToConstant: 44),
        ])
        hilo.async { [captura] in captura.startRunning() }
    }

    override func viewDidLayoutSubviews() {
        super.viewDidLayoutSubviews()
        vista.frame = view.bounds
    }

    func metadataOutput(_ output: AVCaptureMetadataOutput, didOutput objetos: [AVMetadataObject], from connection: AVCaptureConnection) {
        if let texto = (objetos.first as? AVMetadataMachineReadableCodeObject)?.stringValue { terminar(texto) }
    }

    private func terminar(_ texto: String?) {
        guard let avisar = alTerminar else { return } // la cámara puede ver el mismo código dos veces
        alTerminar = nil
        hilo.async { [captura] in captura.stopRunning() }
        dismiss(animated: true) { avisar(texto) }
    }
}
