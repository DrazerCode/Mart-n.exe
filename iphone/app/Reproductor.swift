// Reproductor.swift: toca la música, también con la pantalla bloqueada.
//
// Usa AVQueuePlayer, el reproductor de iOS que recibe la canción que suena y la que viene: así
// pasa de una a otra sin corte y sin depender de la página, que en segundo plano está dormida.
// Una canción guardada, o que ya estaba en el aparato (Biblioteca.swift), suena desde ahí; si no, directo desde el PC.
import AVFoundation
import AVKit
import MediaPlayer
import UIKit

@MainActor
final class Reproductor: NSObject {
    var alCambiar: (([String: Any]) -> Void)?
    var alFallar: ((String) -> Void)?

    private let pc: PC
    private let guardadas: Guardadas
    private let biblioteca: Biblioteca
    private let player = AVQueuePlayer()
    private var cola = Cola()
    private var reserva: [[Cancion]] = [] // discos para seguir cuando se acabe la cola (los elige la página)
    private var ahora: AVPlayerItem?
    private var despues: AVPlayerItem?    // la siguiente, ya lista
    private var ojos: [NSKeyValueObservation] = []
    private var ojoFalla: NSKeyValueObservation?
    private var fallos = 0
    private var sonaba = false
    private var retomar = 0.0 // dónde quedó una canción que todavía no se puede cargar
    private var oido = 0.0, ultimo = 0.0, contada = false
    private var caratula: (huella: String, imagen: MPMediaItemArtwork)?
    private let archivoCola = Guardadas.base.appendingPathComponent("cola.json")

    init(pc: PC, guardadas: Guardadas, biblioteca: Biblioteca) {
        self.pc = pc
        self.biblioteca = biblioteca
        self.guardadas = guardadas
        super.init()
        ojos = [
            player.observe(\.currentItem) { [weak self] _, _ in Task { @MainActor in self?.cambioItem() } },
            player.observe(\.timeControlStatus) { [weak self] _, _ in Task { @MainActor in self?.cambioEstado() } },
        ]
        let cada = CMTime(seconds: 1, preferredTimescale: 10)
        player.addPeriodicTimeObserver(forInterval: cada, queue: .main) { [weak self] _ in
            MainActor.assumeIsolated { self?.latido() }
        }
        let avisos = NotificationCenter.default
        avisos.addObserver(self, selector: #selector(termino(_:)), name: AVPlayerItem.didPlayToEndTimeNotification, object: nil)
        avisos.addObserver(self, selector: #selector(interrupcion(_:)), name: AVAudioSession.interruptionNotification, object: nil)
        avisos.addObserver(self, selector: #selector(guardarPunto), name: UIApplication.didEnterBackgroundNotification, object: nil)
        ponerMandos()
        restaurar()
    }

    private var sonando: Bool { player.timeControlStatus != .paused }
    private var segundo: Double {
        let s = player.currentTime().seconds
        return s.isFinite ? max(0, s) : 0
    }
    private var duracion: Double {
        if let d = ahora?.duration.seconds, d.isFinite, d > 0 { return d }
        return cola.actual?.segundos ?? 0
    }

    func estado() -> [String: Any] {
        var e: [String: Any] = [
            "sonando": sonando, "actual": segundo, "total": duracion,
            "aleatorio": cola.aleatorio, "repetir": cola.repetir, "reservas": reserva.count,
            "cola": cola.orden.dropFirst(cola.pos + 1).prefix(40).map(\.cancion.datos),
        ]
        if let c = cola.actual { e["cancion"] = c.datos }
        return e
    }

    // ---------- Lo que pide la página ----------

    func reproducir(_ canciones: [Cancion], inicio: Int, desde: Double, alAzar: Bool?) {
        guard !canciones.isEmpty else { return }
        reserva = []
        if let alAzar, alAzar != cola.aleatorio { cola.ponerAleatorio(alAzar) }
        cola.reemplazar(canciones, inicio: inicio)
        guardarCola()
        cargar(desde: desde)
    }

    func aContinuacion(_ canciones: [Cancion]) { agregar { $0.aContinuacion(canciones) } }
    func alFinal(_ canciones: [Cancion]) { agregar { $0.agregarAlFinal(canciones) } }
    private func agregar(_ hacer: (inout Cola) -> Void) {
        let vacia = cola.vacia
        hacer(&cola)
        guardarCola()
        if vacia { cargar() } else { preparar(); publicar() }
    }

    func reservar(_ canciones: [Cancion]) {
        if !canciones.isEmpty { reserva.append(canciones) }
        if despues == nil { preparar() }
        publicar()
    }
    func vaciarReserva() { reserva = [] }

    func alternar() { sonando ? pausar() : seguir() }
    func pausar() { player.pause() }
    func seguir() {
        guard cola.actual != nil else { return }
        guard ahora != nil, player.currentItem != nil else { return cargar(desde: retomar) }
        activar()
        player.play()
    }

    func siguiente() { if cola.siguiente() != nil { cargar() } }
    func anterior() {
        if segundo > 3 { return buscar(0) }
        cola.anterior()
        cargar()
    }
    /// A cuántas canciones de la actual (0 = la que viene).
    func irA(_ relativo: Int) {
        cola.irA(cola.pos + 1 + relativo)
        cargar()
    }
    func buscar(_ s: Double) {
        let t = min(max(0, s), max(0, duracion - 0.5))
        ultimo = t
        player.seek(to: CMTime(seconds: t, preferredTimescale: 600), toleranceBefore: .zero, toleranceAfter: .zero) { [weak self] _ in
            Task { @MainActor in self?.publicar() }
        }
    }
    func adelantar(_ s: Double) { buscar(segundo + s) }
    func alternarAleatorio() { cola.ponerAleatorio(!cola.aleatorio); guardarCola(); preparar(); publicar() }
    func cambiarRepetir() { cola.cambiarRepetir(); guardarCola(); preparar(); publicar() }

    /// La hoja de iOS para elegir AirPlay, audífonos o parlantes.
    func elegirSalida(sobre vista: UIView) {
        let boton = AVRoutePickerView(frame: .zero)
        vista.addSubview(boton)
        (boton.subviews.first { $0 is UIButton } as? UIButton)?.sendActions(for: .touchUpInside)
        DispatchQueue.main.asyncAfter(deadline: .now() + 1) { boton.removeFromSuperview() }
    }

    // ---------- Cargar ----------

    /// La canción lista para tocar, o nil si no está guardada y tampoco está el PC.
    private func item(_ c: Cancion) -> AVPlayerItem? {
        if let archivo = guardadas.archivo(c.id) ?? biblioteca.archivo(c.id) { return AVPlayerItem(url: archivo) }
        guard c.id > 0, pc.conectado, let url = try? pc.url("audio/\(c.id)") else { return nil }
        var opciones: [String: Any] = [:]
        // Windows no siempre dice que un .flac es audio.
        if c.datos["flac"] as? Bool == true, #available(iOS 17, *) { opciones[AVURLAssetOverrideMIMETypeKey] = "audio/flac" }
        return AVPlayerItem(asset: AVURLAsset(url: url, options: opciones))
    }

    private func cargar(desde: Double = 0, sonar: Bool = true) {
        player.removeAllItems()
        (ahora, despues) = (nil, nil)
        (oido, ultimo, contada) = (0, desde, false)
        // Las que no se pueden tocar se saltan.
        for _ in 0..<max(1, cola.orden.count) {
            guard let c = cola.actual else { break }
            if let nuevo = item(c) {
                ahora = nuevo
                break
            }
            if !sonar || cola.siguiente() == nil { break }
        }
        guard let ahora else {
            if sonar { alFallar?("Sin el PC solo suena lo guardado") }
            return publicar()
        }
        ojoFalla = ahora.observe(\.status) { [weak self] i, _ in
            if i.status == .failed { Task { @MainActor in self?.fallo(i) } }
        }
        player.insert(ahora, after: nil)
        retomar = 0
        if desde > 0 { buscar(desde) }
        if sonar { activar(); player.play() }
        preparar()
        publicar()
    }

    /// Deja lista la que viene.
    private func preparar() {
        if let despues { player.remove(despues) }
        despues = nil
        guard let ahora, !cola.vacia else { return }
        if cola.verSiguiente == nil, !reserva.isEmpty {
            cola.agregarAlFinal(reserva.removeFirst())
            guardarCola()
        }
        if let c = cola.verSiguiente, let nuevo = item(c), player.canInsert(nuevo, after: ahora) {
            player.insert(nuevo, after: ahora)
            despues = nuevo
        }
    }

    private func activar() {
        let sesion = AVAudioSession.sharedInstance()
        try? sesion.setCategory(.playback, mode: .default)
        try? sesion.setActive(true)
    }

    // ---------- Lo que avisa el reproductor ----------

    /// Pasó solo a la siguiente.
    private func cambioItem() {
        guard let nuevo = player.currentItem, nuevo === despues else { return }
        let esperada = cola.verSiguiente?.id
        cola.siguiente(automatico: true)
        guard cola.actual?.id == esperada else { return cargar() } // con aleatorio, la vuelta completa mezcla de nuevo
        (ahora, despues) = (nuevo, nil)
        (oido, ultimo, contada) = (0, 0, false)
        ojoFalla = nuevo.observe(\.status) { [weak self] i, _ in
            if i.status == .failed { Task { @MainActor in self?.fallo(i) } }
        }
        preparar()
        guardarPunto()
        publicar()
    }

    @objc private nonisolated func termino(_ aviso: Notification) {
        let item = aviso.object as? AVPlayerItem
        Task { @MainActor in
            guard let item, item === self.ahora, self.despues == nil else { return }
            if self.cola.siguiente(automatico: true) != nil { return self.cargar() }
            self.cargar(sonar: false) // se acabó la cola: queda la última, en pausa y al comienzo
            self.player.pause()
        }
    }

    private func cambioEstado() {
        if player.timeControlStatus == .playing { fallos = 0 }
        if !sonando { guardarPunto() }
        // La música suena en un solo lugar: al empezar aquí (también desde la pantalla bloqueada) se pausa el PC.
        if sonando, !sonaba, pc.conectado { Task { try? await pc.orden(#"{"accion":"pausar"}"#) } }
        sonaba = sonando
        publicar()
    }

    private func fallo(_ item: AVPlayerItem) {
        guard item === ahora else { return }
        fallos += 1
        alFallar?("No se pudo tocar «\(cola.actual?.texto("titulo") ?? "")»")
        if fallos < 4, cola.siguiente() != nil { cargar() } else { player.pause(); ahora = nil; publicar() }
    }

    /// Una vez por segundo: cuenta como escuchada al pasar la mitad (adelantar no suma).
    private func latido() {
        guard sonando, let c = cola.actual else { return }
        let paso = segundo - ultimo
        if paso > 0, paso < 3 { oido += paso }
        ultimo = segundo
        guard !contada, duracion > 0, oido > duracion / 2 else { return }
        contada = true
        guard c.id > 0 else { return } // el PC no conoce las que solo están aquí
        Task { try? await pc.orden("{\"accion\":\"escucha\",\"valor\":\(c.id)}") }
    }

    @objc private nonisolated func interrupcion(_ aviso: Notification) {
        let tipo = aviso.userInfo?[AVAudioSessionInterruptionTypeKey] as? UInt
        let opciones = aviso.userInfo?[AVAudioSessionInterruptionOptionKey] as? UInt ?? 0
        Task { @MainActor in
            // Terminó la llamada o la alarma: sigue solo si iOS lo recomienda.
            if tipo == AVAudioSession.InterruptionType.ended.rawValue,
               AVAudioSession.InterruptionOptions(rawValue: opciones).contains(.shouldResume) { self.seguir() }
            self.publicar()
        }
    }

    // ---------- Pantalla bloqueada ----------

    private func ponerMandos() {
        let m = MPRemoteCommandCenter.shared()
        func poner(_ mando: MPRemoteCommand, _ hacer: @escaping @MainActor (Reproductor, MPRemoteCommandEvent) -> Void) {
            mando.addTarget { [weak self] e in
                guard let self else { return .commandFailed }
                return MainActor.assumeIsolated {
                    guard self.cola.actual != nil else { return .noActionableNowPlayingItem }
                    hacer(self, e)
                    return .success
                }
            }
        }
        poner(m.playCommand) { r, _ in r.seguir() }
        poner(m.pauseCommand) { r, _ in r.pausar() }
        poner(m.togglePlayPauseCommand) { r, _ in r.alternar() }
        poner(m.nextTrackCommand) { r, _ in r.siguiente() }
        poner(m.previousTrackCommand) { r, _ in r.anterior() }
        poner(m.changePlaybackPositionCommand) { r, e in
            if let e = e as? MPChangePlaybackPositionCommandEvent { r.buscar(e.positionTime) }
        }
    }

    /// Cuenta cómo va a la página y a la pantalla bloqueada.
    private func publicar() {
        alCambiar?(estado())
        guard let c = cola.actual else { MPNowPlayingInfoCenter.default().nowPlayingInfo = nil; return }
        var ficha: [String: Any] = [
            MPMediaItemPropertyTitle: c.texto("titulo"), MPMediaItemPropertyArtist: c.texto("artista"),
            MPMediaItemPropertyAlbumTitle: c.texto("disco"), MPMediaItemPropertyPlaybackDuration: duracion,
            MPNowPlayingInfoPropertyElapsedPlaybackTime: segundo,
            MPNowPlayingInfoPropertyPlaybackRate: sonando ? 1.0 : 0.0,
        ]
        let huella = c.texto("portada")
        if let caratula, caratula.huella == huella { ficha[MPMediaItemPropertyArtwork] = caratula.imagen }
        else if !huella.isEmpty { buscarCaratula(huella) }
        MPNowPlayingInfoCenter.default().nowPlayingInfo = ficha
    }

    private var buscandoCaratula = ""
    private func buscarCaratula(_ huella: String) {
        guard buscandoCaratula != huella else { return }
        buscandoCaratula = huella
        Task {
            var datos = try? Data(contentsOf: Guardadas.portada(huella, 600))
            if datos == nil { datos = await biblioteca.portada(huella, 600) }
            if datos == nil { datos = try? await pc.traer("portada/\(huella)/600") }
            guard let datos, let imagen = UIImage(data: datos), buscandoCaratula == huella else { return }
            caratula = (huella, Self.arte(imagen))
            publicar()
        }
    }
    // Fuera del hilo principal: iOS pide la imagen desde otro.
    private nonisolated static func arte(_ imagen: UIImage) -> MPMediaItemArtwork {
        MPMediaItemArtwork(boundsSize: imagen.size) { _ in imagen }
    }

    // ---------- Seguir donde quedó ----------

    private func guardarCola() {
        let d: [String: Any] = ["canciones": cola.orden.map(\.cancion.datos), "repetir": cola.repetir]
        if let j = try? JSONSerialization.data(withJSONObject: d) { try? j.write(to: archivoCola, options: .atomic) }
        guardarPunto()
    }
    @objc private func guardarPunto() {
        UserDefaults.standard.set(cola.pos, forKey: "cola.pos")
        UserDefaults.standard.set(ahora == nil ? retomar : segundo, forKey: "cola.segundo")
    }
    private func restaurar() {
        guard let j = try? Data(contentsOf: archivoCola), let d = try? JSONSerialization.jsonObject(with: j) as? [String: Any],
              let canciones = (d["canciones"] as? [[String: Any]])?.compactMap(Cancion.init), !canciones.isEmpty else { return }
        let desde = UserDefaults.standard.double(forKey: "cola.segundo")
        cola.reemplazar(canciones, inicio: UserDefaults.standard.integer(forKey: "cola.pos"))
        cola.repetir = d["repetir"] as? String ?? "no"
        retomar = desde
        cargar(desde: desde, sonar: false)
    }
    /// Si la canción que quedó en la cola necesita al PC o a la biblioteca, se carga cuando aparecen.
    func hayMasMusica() {
        if ahora == nil, cola.actual != nil { cargar(desde: retomar, sonar: false) } else if despues == nil { preparar() }
    }
}
