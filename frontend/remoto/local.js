// local.js: escuchar en el mismo iPhone o iPad (v0.5, etapa 3).
//
// Un reproductor propio del teléfono: un <audio> que pide los archivos al PC
// (/<clave>/audio/<id>) y la misma cola de la app de escritorio (cola.js). La pantalla
// bloqueada y el Centro de control muestran la canción y sus botones (Media Session).
// La cola se guarda en el teléfono (localStorage) para seguir donde quedó si iOS cierra
// la página.
import { Cola } from "../js/motor-audio/cola.js";
import { elegirDisco } from "../js/motor-audio/continuar.js";

const GUARDADO = "remoto.local";
const MAX_COLA = 40;

export const nombreAparato = () =>
  /iPad/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1)
    ? "Este iPad" : /iPhone/.test(navigator.userAgent) ? "Este iPhone" : "Este teléfono";

export class Local extends EventTarget {
  constructor({ alEscuchar, alSonar }) {
    super();
    this.alEscuchar = alEscuchar; // se llama con el id cuando se oyó más de la mitad
    this.alSonar = alSonar;       // se llama cada vez que empieza a sonar (venga de donde venga el play)
    this.continuar = true;        // «Seguir con otro disco al terminar» (lo dice el PC)
    this.discosSolos = [];
    this.buscandoDisco = null;
    this.cola = new Cola();
    this.audio = new Audio();
    this.audio.preload = "auto";
    this.oido = 0;
    this.ultimo = 0;
    this.contada = false;
    const a = this.audio;
    a.addEventListener("timeupdate", () => {
      // Solo cuenta lo que de verdad sonó (adelantar con la barra no suma).
      const d = a.currentTime - this.ultimo;
      if (d > 0 && d < 2) this.oido += d;
      this.ultimo = a.currentTime;
      const c = this.cola.actual();
      if (!this.contada && c && a.duration && this.oido > a.duration / 2) {
        this.contada = true;
        this.alEscuchar?.(c.id);
      }
      this.#avisar();
    });
    for (const ev of ["play", "pause", "loadedmetadata", "seeked"]) a.addEventListener(ev, () => this.#avisar(true));
    // También el play de la pantalla bloqueada, el Centro de control o los audífonos.
    a.addEventListener("play", () => this.alSonar?.());
    a.addEventListener("ended", () => this.#pasar(this.cola.siguiente({ automatico: true })));
    a.addEventListener("error", () => { if (this.cola.actual()) this.#pasar(this.cola.siguiente()); });
    this.#botonesDelSistema();
  }

  // ---------- Lo que usa la página ----------
  get sonando() { return !this.audio.paused; }

  estado() {
    const lista = this.cola.lista();
    const pos = this.cola.pos;
    return {
      cancion: this.cola.actual(),
      sonando: this.sonando,
      actual: this.audio.currentTime || 0,
      total: Number.isFinite(this.audio.duration) ? this.audio.duration : (this.cola.actual()?.duracionMs || 0) / 1000,
      volumen: 1,
      aleatorio: this.cola.aleatorio,
      repetir: this.cola.repetir,
      salida: nombreAparato(),
      cola: lista.slice(pos + 1, pos + 1 + MAX_COLA),
      hora: Date.now(),
      local: true,
    };
  }

  // Empieza con estas canciones. `desde`: segundos (para seguir donde iba el PC).
  // alAzar: true o false lo cambia; sin decir nada queda como estaba.
  reproducir(canciones, inicio = 0, desde = 0, alAzar) {
    if (alAzar !== undefined && alAzar !== this.cola.aleatorio) this.cola.ponerAleatorio(alAzar);
    this.#pasar(this.cola.reemplazar(canciones, inicio), { desde });
  }

  alternar() {
    if (!this.cola.actual()) return;
    if (this.audio.paused) this.audio.play().catch(() => {});
    else this.audio.pause();
  }

  siguiente() { this.#pasar(this.cola.siguiente()); }
  anterior() {
    if (this.audio.currentTime > 3) return this.buscar(0);
    this.#pasar(this.cola.anterior());
  }
  buscar(s) { this.audio.currentTime = Math.max(0, Number(s) || 0); this.ultimo = this.audio.currentTime; }
  adelantar(s) {
    if (this.cola.actual()) this.buscar(Math.min(this.audio.duration || Infinity, this.audio.currentTime + Number(s)));
  }
  irA(relativo) { this.#pasar(this.cola.irA(this.cola.pos + 1 + Number(relativo))); }
  alternarAleatorio() { this.cola.ponerAleatorio(!this.cola.aleatorio); this.#avisar(true); }
  cambiarRepetir() { this.cola.cambiarRepetir(); this.#avisar(true); }

  ponerContinuar(si) {
    this.continuar = si !== false;
    this.#seguirSonando();
  }

  aContinuacion(canciones) {
    const vacia = this.cola.vacia;
    this.cola.reproducirAContinuacion(canciones);
    vacia ? this.#pasar(this.cola.actual()) : (this.#avisar(true), this.#seguirSonando());
  }

  alFinal(canciones) {
    const vacia = this.cola.vacia;
    this.cola.agregarAlFinal(canciones);
    vacia ? this.#pasar(this.cola.actual()) : this.#avisar(true);
  }

  // Deja de sonar aquí (la música vuelve al PC). La cola guardada se borra.
  detener() {
    this.audio.pause();
    this.audio.removeAttribute("src");
    this.audio.load();
    localStorage.removeItem(GUARDADO);
    if ("mediaSession" in navigator) {
      navigator.mediaSession.metadata = null;
      for (const a of ["play", "pause", "previoustrack", "nexttrack", "seekto"]) {
        try { navigator.mediaSession.setActionHandler(a, null); } catch { /* nada */ }
      }
    }
  }

  // Lo que quedó guardado la última vez (sin sonar: iOS no deja empezar solo).
  restaurar() {
    let g = null;
    try { g = JSON.parse(localStorage.getItem(GUARDADO)); } catch { /* nada */ }
    if (!g?.canciones?.length) return false;
    this.cola.ponerAleatorio(false);
    this.cola.reemplazar(g.canciones, g.pos);
    this.cola.ponerRepetir(g.repetir || "no");
    this.#pasar(this.cola.actual(), { desde: g.t || 0, sonar: false });
    return true;
  }

  // ---------- Por dentro ----------
  #pasar(c, { desde = 0, sonar = true } = {}) {
    if (!c) {
      // Se acabó la cola: queda la última pausada al comienzo.
      this.audio.pause();
      this.buscar(0);
      return this.#avisar(true);
    }
    this.oido = 0;
    this.ultimo = desde;
    this.contada = false;
    this.audio.src = `audio/${c.id}`;
    if (desde) this.audio.addEventListener("loadedmetadata", () => { this.audio.currentTime = desde; }, { once: true });
    if (sonar) this.audio.play().catch(() => {});
    this.#metadatos(c);
    this.#avisar(true);
    this.#seguirSonando();
  }

  // Igual que en el PC (reproductor.js): al empezar la última canción de la cola se
  // agrega otro disco, así la música no para.
  #seguirSonando() {
    if (!this.continuar || this.cola.vacia || this.cola.verSiguiente() || this.buscandoDisco) return;
    this.buscandoDisco = (async () => {
      try {
        const discos = await (await fetch("discos")).json();
        const evitar = new Set([...this.cola.lista().map((c) => c.discoId), ...this.discosSolos]);
        const d = elegirDisco(discos, this.cola.actual(), evitar);
        if (!d) return;
        const canciones = await (await fetch(`disco/${d.id}`)).json();
        if (!canciones.length || this.cola.verSiguiente()) return;
        this.discosSolos = [...this.discosSolos, d.id].slice(-30);
        this.cola.agregarAlFinal(canciones.map((c) => ({ ...c, discoId: d.id, disco: d.titulo, portada: d.portada, color: d.color, genero: d.genero })));
        this.#avisar(true);
      } catch { /* sin conexión: queda como está */ } finally {
        this.buscandoDisco = null;
      }
    })();
  }

  #avisar(guardar = false) {
    if (guardar) this.#guardar();
    this.#posicion();
    this.dispatchEvent(new CustomEvent("cambio"));
  }

  #guardar() {
    const lista = this.cola.lista();
    if (!lista.length) return;
    localStorage.setItem(GUARDADO, JSON.stringify({
      canciones: lista, pos: this.cola.pos, t: this.audio.currentTime || 0, repetir: this.cola.repetir,
    }));
  }

  #metadatos(c) {
    if (!("mediaSession" in navigator)) return;
    const arte = c.portada ? [300, 600].map((l) => ({ src: new URL(`portada/${c.portada}/${l}`, location.href).href, sizes: `${l}x${l}`, type: "image/jpeg" })) : [];
    navigator.mediaSession.metadata = new MediaMetadata({ title: c.titulo || "", artist: c.artista || "", album: c.disco || "", artwork: arte });
  }

  #posicion() {
    if (!("mediaSession" in navigator)) return;
    navigator.mediaSession.playbackState = this.cola.actual() ? (this.sonando ? "playing" : "paused") : "none";
    const d = this.audio.duration;
    if (Number.isFinite(d) && d > 0) {
      try { navigator.mediaSession.setPositionState({ duration: d, position: Math.min(this.audio.currentTime, d), playbackRate: 1 }); } catch { /* nada */ }
    }
  }

  // Pantalla bloqueada, Centro de control y audífonos.
  #botonesDelSistema() {
    if (!("mediaSession" in navigator)) return;
    const ms = navigator.mediaSession;
    const poner = (accion, fn) => { try { ms.setActionHandler(accion, fn); } catch { /* no soportada */ } };
    poner("play", () => this.audio.play().catch(() => {}));
    poner("pause", () => this.audio.pause());
    poner("previoustrack", () => this.anterior());
    poner("nexttrack", () => this.siguiente());
    poner("seekto", (e) => this.buscar(e.seekTime));
  }
}
