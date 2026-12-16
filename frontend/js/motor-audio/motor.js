// motor.js: el motor de audio, hecho con la Web Audio API del navegador (WebView2).
//
// Camino del sonido:
//
//   <audio> A ─┐
//              ├─► entrada ─► (aquí irá el ecualizador en la v0.3) ─► volumen ─► parlantes
//   <audio> B ─┘
//
// Hay dos reproductores <audio>: mientras uno suena, el otro ya va cargando la
// canción siguiente, así el cambio de pista es casi instantáneo. Cuando la
// canción termina, se intercambian. Los archivos llegan desde Go por
// /medios/audio/<id> (ver internal/musica/servicio.go).
//
// En Linux, Wails entrega los archivos con una dirección propia (wails://) y el
// reproductor de WebKitGTK no sabe leer audio desde ahí (error conocido de WebKit,
// bug 146351). Ahí el archivo se descarga primero entero y se reproduce desde la
// memoria (blob). En Windows (WebView2) la dirección es http://wails.localhost y
// se reproduce directo, sin ese paso.
//
// Avisa lo que pasa con eventos (es un EventTarget):
//   "tiempo"  → avanzó la canción (detail: { actual, total } en segundos)
//   "estado"  → empezó a sonar o se pausó (detail: { sonando })
//   "fin"     → la canción terminó sola
//   "error"   → no se pudo leer el archivo (por ejemplo, la unidad USB no está)

export class Motor extends EventTarget {
  constructor() {
    super();
    this.activo = this.#crearReproductor();
    this.reserva = this.#crearReproductor();
    this.contexto = null; // AudioContext: se crea al primer "play" (el navegador lo exige)
    this.nivel = 1;
    this.usarBlob = location.protocol === "wails:"; // solo Linux
    this.cargando = new WeakMap(); // reproductor → promesa de la carga en curso
  }

  get sonando() { return !this.activo.paused; }
  get actual() { return this.activo.currentTime || 0; }
  get total() { return Number.isFinite(this.activo.duration) ? this.activo.duration : 0; }

  // Carga una canción en el reproductor activo. Si justo era la precargada, la usa.
  async cargar(url, { reproducir = true } = {}) {
    if (this.reserva.dataset.url === url) {
      [this.activo, this.reserva] = [this.reserva, this.activo];
      this.reserva.pause();
      await this.cargando.get(this.activo); // por si la precarga aún no termina
    } else {
      this.activo.pause();
      await this.#poner(this.activo, url);
    }
    this.activo.currentTime = 0;
    this.#avisar("tiempo", { actual: 0, total: this.total });
    if (reproducir) await this.reproducir();
    else this.#avisar("estado", { sonando: false });
  }

  // Deja la canción siguiente cargando en el reproductor de reserva.
  precargar(url) {
    if (!url) {
      this.#poner(this.reserva, null);
      return;
    }
    if (this.reserva.dataset.url !== url) this.#poner(this.reserva, url);
  }

  async reproducir() {
    if (!this.activo.dataset.url) return;
    this.#prepararContexto();
    if (this.contexto.state === "suspended") await this.contexto.resume();
    try {
      await this.activo.play();
    } catch (e) {
      // AbortError = se cambió de canción antes de que empezara; no es un problema.
      if (e.name !== "AbortError") this.#avisar("error", { motivo: e.message });
    }
  }

  pausar() { this.activo.pause(); }

  alternar() { return this.sonando ? this.pausar() : this.reproducir(); }

  detener() {
    this.activo.pause();
    this.#poner(this.activo, null);
    this.#poner(this.reserva, null);
    this.#avisar("tiempo", { actual: 0, total: 0 });
    this.#avisar("estado", { sonando: false });
  }

  buscar(segundos) {
    if (!this.total) return;
    this.activo.currentTime = Math.min(Math.max(0, segundos), this.total - 0.5);
  }

  // Volumen de 0 a 1. El oído no es lineal: se eleva al cuadrado para que la
  // mitad del control "suene" a la mitad.
  ponerVolumen(nivel) {
    this.nivel = Math.min(Math.max(0, nivel), 1);
    if (this.volumen) this.volumen.gain.setTargetAtTime(this.nivel ** 2, this.contexto.currentTime, 0.015);
  }

  #prepararContexto() {
    if (this.contexto) return;
    this.contexto = new AudioContext();
    this.entrada = this.contexto.createGain();
    this.volumen = this.contexto.createGain();
    this.volumen.gain.value = this.nivel ** 2;
    this.entrada.connect(this.volumen).connect(this.contexto.destination);
    for (const r of [this.activo, this.reserva]) this.contexto.createMediaElementSource(r).connect(this.entrada);
  }

  #crearReproductor() {
    const r = new Audio();
    r.preload = "auto";
    const delActivo = (fn) => (e) => { if (e.target === this.activo) fn(e); };
    r.addEventListener("timeupdate", delActivo(() => this.#avisar("tiempo", { actual: this.actual, total: this.total })));
    r.addEventListener("durationchange", delActivo(() => this.#avisar("tiempo", { actual: this.actual, total: this.total })));
    r.addEventListener("play", delActivo(() => this.#avisar("estado", { sonando: true })));
    r.addEventListener("pause", delActivo(() => this.#avisar("estado", { sonando: false })));
    r.addEventListener("ended", delActivo(() => this.#avisar("fin", {})));
    r.addEventListener("error", (e) => {
      if (e.target === this.activo && r.dataset.url) this.#avisar("error", { motivo: r.error?.message || "archivo ilegible" });
      if (e.target === this.reserva) delete r.dataset.url; // la precarga falló: se intentará de nuevo al llegar
    });
    return r;
  }

  #poner(reproductor, url) {
    const promesa = this.#cargarFuente(reproductor, url);
    this.cargando.set(reproductor, promesa);
    return promesa;
  }

  async #cargarFuente(reproductor, url) {
    if (reproductor.dataset.blob) URL.revokeObjectURL(reproductor.dataset.blob); // liberar memoria
    delete reproductor.dataset.blob;
    if (!url) {
      delete reproductor.dataset.url;
      reproductor.removeAttribute("src");
      reproductor.load();
      return;
    }
    reproductor.dataset.url = url;
    let fuente = url;
    if (this.usarBlob) {
      try {
        const blob = await (await fetch(url)).blob();
        if (reproductor.dataset.url !== url) return; // mientras tanto se pidió otra canción
        fuente = reproductor.dataset.blob = URL.createObjectURL(blob);
      } catch {
        if (reproductor === this.activo) this.#avisar("error", { motivo: "archivo ilegible" });
        return;
      }
    }
    reproductor.src = fuente;
    reproductor.load();
  }

  #avisar(nombre, detalle) { this.dispatchEvent(new CustomEvent(nombre, { detail: detalle })); }
}
