// Microfono.swift: abre el micrófono y le manda el sonido a la página, que busca la nota con el
// mismo código del Afinador del escritorio (frontend/js/ensayo/deteccion.js).
import AVFoundation

@MainActor
final class Microfono {
    var alEscuchar: (([String: Any]) -> Void)?
    private var motor: AVAudioEngine?

    func abrir() async throws -> [String: Any] {
        cerrar()
        let sesion = AVAudioSession.sharedInstance()
        let permitido = await withCheckedContinuation { r in sesion.requestRecordPermission { r.resume(returning: $0) } }
        guard permitido else { throw Falla("Sin permiso para usar el micrófono") }
        // .measurement: sin los filtros para la voz, que deforman la nota.
        try sesion.setCategory(.playAndRecord, mode: .measurement, options: [.defaultToSpeaker])
        try sesion.setActive(true)

        let nuevo = AVAudioEngine()
        let formato = nuevo.inputNode.outputFormat(forBus: 0)
        guard formato.sampleRate > 0, formato.channelCount > 0 else { throw Falla("El iPhone no entregó el micrófono") }
        nuevo.inputNode.installTap(onBus: 0, bufferSize: 2048, format: formato, block: Self.receptor { [weak self] d in
            self?.alEscuchar?(d)
        })
        try nuevo.start()
        motor = nuevo
        return ["tasa": formato.sampleRate]
    }

    /// El sonido llega en el hilo del audio: aquí se copia y se pasa al principal.
    /// Va en base64 porque el puente con la página solo lleva texto y números.
    private nonisolated static func receptor(_ entregar: @escaping @MainActor ([String: Any]) -> Void) -> AVAudioNodeTapBlock {
        { trozo, _ in
            guard let canal = trozo.floatChannelData?[0] else { return }
            let datos = Data(bytes: canal, count: Int(trozo.frameLength) * MemoryLayout<Float>.size).base64EncodedString()
            Task { @MainActor in entregar(["muestras": datos]) }
        }
    }

    func cerrar() {
        guard let m = motor else { return }
        m.inputNode.removeTap(onBus: 0)
        m.stop()
        motor = nil
        try? AVAudioSession.sharedInstance().setActive(false, options: .notifyOthersOnDeactivation)
    }
}
