// reproductor.js: une la cola (cola.js) con el motor de audio (motor.js).
//
// Es el único lugar que la interfaz usa para reproducir:
//   import { reproductor } from "./motor-audio/reproductor.js";
//   reproductor.reproducir(canciones, 0);
//
// Además:
// - cuenta una escucha cuando se oyó más de la mitad de la canción (de verdad
//   oída: adelantar con la barra no cuenta) y avisa cuando se oyó casi entera (90 %);
// - conecta las teclas multimedia del teclado y la ventanita de Windows
//   (navigator.mediaSession);
// - recuerda volumen, aleatorio y repetir entre sesiones (localStorage);
// - «Seguir sonando»: si la cola se acaba, agrega solo otro disco (continuar.js) para que
//   la música no pare (se apaga en Sonido › Transiciones; localStorage «rep.continuar»);
// - si no hay nada en la cola, reproducir retoma lo último que se escuchó (retomar);
// - decide la transición hacia la siguiente (crossfade / sin pausas, ver transiciones.js)
//   y la nivelación de volumen de cada canción (nivelacion.js).
//
// Cada canción es un objeto { id, titulo, artista, disco, portada, duracionMs }.
// Modo FLAC, canción por canción: si la canción tiene gemelo en FLAC (flacId), se elige cuál
// suena y se recuerda para la próxima vez (localStorage «sonido.flac.canciones»). De fábrica, MP3.
// Avisa con eventos: "cambio" (otra canción o la cola cambió), "tiempo" y "estado".
import { Cola } from "./cola.js";
import { Motor } from "./motor.js";
import { leerAjustes, transicionEntre } from "./transiciones.js";
import { gananciaPara, leerModo } from "./nivelacion.js";
import { desdeDonde, elegirDisco } from "./continuar.js";
import { llamar, anotarError } from "../go.js";

export const urlPortada = (c, lado = 300) => (c?.portada ? `/medios/portada/${c.portada}/${lado}` : null);

// Las canciones de un disco, con lo que el reproductor necesita saber de él.
const deDisco = (canciones, d) => canciones.map((c) => ({ ...c, discoId: d.id, disco: d.titulo, portada: d.portada, color: d.color, genero: d.genero }));

class Reproductor extends EventTarget {
  constructor() {
    super();
    this.cola = new Cola();
    this.motor = new Motor();
    this.oido = 0;           // segundos realmente escuchados de la canción actual
    this.ultimoTiempo = 0;
    this.contada = false;    // ¿ya se registró la escucha de esta vez?
    this.erroresSeguidos = 0;
    this.registrar = null;   // función que guarda la escucha en Go (la pone app.js)
    this.terminada = false;  // ¿ya se oyó casi entera (90 %)?
    this.alTerminar = null;  // función que se llama entonces (app.js: sale de Pendientes)

    this.cola.ponerAleatorio(localStorage.getItem("rep.aleatorio") === "1");
    this.cola.ponerRepetir(localStorage.getItem("rep.repetir") || "no");
    this.motor.ponerVolumen(Number(localStorage.getItem("rep.volumen") ?? 0.8));
    this.transicion = leerAjustes(localStorage.getItem("sonido.transicion"));
    this.nivelacion = leerModo(localStorage.getItem("sonido.nivelacion"));
    this.continuar = localStorage.getItem("rep.continuar") !== "0"; // «Seguir sonando» (de fábrica, sí)
    this.discosSolos = [];   // discos que agregó «Seguir sonando» (para no repetirlos pronto)
    this.buscandoDisco = null;
    this.retomando = null;
    this.enFlac = new Set(JSON.parse(localStorage.getItem("sonido.flac.canciones") || "[]")); // ids que suenan en FLAC

    this.motor.addEventListener("tiempo", (e) => {
      if (e.detail.actual > 0) this.erroresSeguidos = 0; // está sonando de verdad
      this.#alAvanzar(e.detail);
    });
    this.motor.addEventListener("estado", (e) => {
      if ("mediaSession" in navigator) navigator.mediaSession.playbackState = e.detail.sonando ? "playing" : "paused";
      this.#avisar("estado", e.detail);
    });
    this.motor.addEventListener("muestra", (e) => this.#avisar("muestra", e.detail));
    this.motor.addEventListener("fin", () => this.#pasar(this.cola.siguiente({ automatico: true })));
    // Un cruce ya hizo sonar la siguiente: solo falta avanzar la cola.
    this.motor.addEventListener("transicion", () => this.#pasar(this.cola.siguiente({ automatico: true }), { yaSuena: true }));
    this.motor.addEventListener("error", (e) => {
      // Es la única vez que la canción cambia por una falla: queda anotado en errores.log.
      anotarError("canción saltada", `«${this.actual?.titulo}» (${this.motor.activo.dataset.url || "sin archivo"}): ${e.detail?.motivo}`);
      // Archivo que no se puede leer (unidad desconectada, archivo borrado): se salta,
      // pero si fallan todas seguidas se detiene para no quedar en un bucle.
      if (++this.erroresSeguidos >= Math.min(this.cola.orden.length, 5)) return this.motor.detener();
      this.#pasar(this.cola.siguiente());
    });
    this.#teclasMultimedia();
  }

  // ---------- Lo que usa la interfaz ----------
  get actual() { return this.cola.actual(); }
  get sonando() { return this.motor.sonando; }
  get volumen() { return this.motor.nivel; }
  get aleatorio() { return this.cola.aleatorio; }
  get repetir() { return this.cola.repetir; }

  reproducir(canciones, inicio = 0) { this.#pasar(this.cola.reemplazar(canciones, inicio)); }
  alternar() { return this.cola.vacia && !this.motor.sonando ? this.retomar() : this.motor.alternar(); }

  // Retomar: el disco de la última canción escuchada, desde la que venía después. Si nunca se ha
  // escuchado nada (o ese disco ya no está), cualquier canción. Devuelve si empezó algo.
  retomar() {
    this.retomando ||= this.#retomar().catch(() => false).finally(() => { this.retomando = null; });
    return this.retomando;
  }
  async #retomar() {
    const antes = this.actual;
    const [{ ultimaCancion, ultimoDisco }, discos] = await Promise.all([llamar("musica.Servicio.Inicio"), llamar("musica.Servicio.Discos")]);
    const d = ultimoDisco && discos.find((x) => x.id === ultimoDisco);
    let canciones = d ? deDisco(await llamar("musica.Servicio.Canciones", d.id), d) : [];
    let inicio = desdeDonde(canciones, ultimaCancion);
    if (!canciones.length) {
      canciones = await llamar("musica.Servicio.TodasLasCanciones");
      inicio = Math.floor(Math.random() * canciones.length);
    }
    if (!canciones.length || this.actual !== antes) return false; // mientras tanto se eligió otra cosa
    this.reproducir(canciones, inicio);
    return true;
  }
  quitarVoz(si) { this.motor.quitarVoz(si); }
  // Muestra de 30 s (Descubridor): suena donde suena todo; la canción queda en pausa.
  tocarMuestra(url) { return this.motor.tocarMuestra(`/medios/muestra?u=${encodeURIComponent(url)}`); }
  pararMuestra() { this.motor.pararMuestra(); }
  ponerPistaSinVoz(url) { return this.motor.ponerPistaSinVoz(url); }
  get conPistaSinVoz() { return this.motor.conPistaSinVoz; }
  siguiente() { this.#pasar(this.cola.siguiente()); }
  irA(posicion) { this.#pasar(this.cola.irA(posicion)); }

  // "Anterior" como en todos los reproductores: si ya pasaron 3 segundos, vuelve al
  // comienzo de la misma canción; si no, va a la de antes.
  anterior() {
    if (this.motor.actual > 3) return this.motor.buscar(0);
    this.#pasar(this.cola.anterior());
  }

  buscar(segundos) {
    this.motor.buscar(segundos);
    this.ultimoTiempo = segundos;
  }

  // Adelanta (o retrocede, si es negativo) sin salirse de la canción.
  adelantar(segundos) {
    if (this.actual) this.buscar(Math.max(0, Math.min(this.motor.total, this.motor.actual + segundos)));
  }

  ponerVolumen(nivel) {
    this.motor.ponerVolumen(nivel);
    localStorage.setItem("rep.volumen", String(this.motor.nivel));
  }

  agregarAlFinal(canciones) {
    const vacia = this.cola.vacia;
    this.cola.agregarAlFinal(canciones);
    vacia ? this.#pasar(this.cola.actual(), { reproducir: false }) : this.#colaCambio();
  }

  reproducirAContinuacion(canciones) {
    const vacia = this.cola.vacia;
    this.cola.reproducirAContinuacion(canciones);
    vacia ? this.#pasar(this.cola.actual()) : this.#colaCambio();
  }

  quitar(posicion) { if (this.cola.quitar(posicion)) this.#colaCambio(); }

  // La canción se eliminó de la Colección: se saca de la cola y, si sonaba, sigue la próxima.
  // Así el reproductor suelta su archivo.
  quitarCancion(id) {
    if (this.enFlac.delete(id)) localStorage.setItem("sonido.flac.canciones", JSON.stringify([...this.enFlac]));
    const sonando = this.motor.sonando;
    const { quitada, sonaba, acabo } = this.cola.quitarCancion(id);
    if (!quitada) return;
    if (!sonaba) return this.#colaCambio();
    if (this.cola.vacia) {
      this.motor.detener();
      return this.#avisar("cambio", { cancion: null });
    }
    this.#pasar(this.cola.actual(), { reproducir: sonando && !acabo });
  }

  alternarAleatorio() {
    this.cola.ponerAleatorio(!this.cola.aleatorio);
    localStorage.setItem("rep.aleatorio", this.cola.aleatorio ? "1" : "0");
    this.#colaCambio();
  }

  cambiarRepetir() {
    localStorage.setItem("rep.repetir", this.cola.cambiarRepetir());
    this.#colaCambio();
  }

  ponerContinuar(si) {
    this.continuar = !!si;
    localStorage.setItem("rep.continuar", si ? "1" : "0");
    this.#seguirSonando();
  }

  // Crossfade y «sin pausas»: { cruce: segundos, sinPausas }.
  ponerTransicion(ajustes) {
    this.transicion = { ...this.transicion, ...ajustes };
    localStorage.setItem("sonido.transicion", JSON.stringify(this.transicion));
    this.#prepararTransicion();
  }

  // Nivelación de volumen: "auto", "cancion", "disco" o "apagada".
  ponerNivelacion(modo) {
    this.nivelacion = leerModo(modo);
    localStorage.setItem("sonido.nivelacion", this.nivelacion);
    this.motor.ponerNiveles({ activo: this.nivelActual(), reserva: this.#nivelSiguiente() });
  }

  // ¿La canción que suena tiene versión FLAC? (si no, el modo FLAC no se puede encender)
  get tieneFlac() { return !!this.actual?.flacId; }

  // Cambia el formato de la canción que suena (MP3 ⇄ FLAC) sin perder el punto en que iba,
  // y lo recuerda para la próxima vez que suene.
  async alternarFlac() {
    const c = this.actual;
    if (!c?.flacId) return;
    if (this.enFlac.has(c.id)) this.enFlac.delete(c.id);
    else this.enFlac.add(c.id);
    localStorage.setItem("sonido.flac.canciones", JSON.stringify([...this.enFlac]));
    const donde = this.motor.actual;
    const sonaba = this.motor.sonando;
    await this.motor.cargar(this.#url(c), { reproducir: sonaba, nivel: this.nivelActual() });
    this.motor.buscar(donde);
    this.ultimoTiempo = donde;
    this.#avisar("cambio", { cancion: c });
  }

  // ¿El archivo que suena ahora es FLAC?
  get suenaFlac() { return this.#esFlac(this.actual); }

  // dB que se aplican a la canción que suena (la página Sonido lo muestra).
  nivelActual() {
    const pos = this.cola.pos;
    return gananciaPara(this.actual, this.nivelacion, { anterior: this.cola.orden[pos - 1]?.cancion, siguiente: this.cola.verSiguiente() });
  }

  #archivo(c) { return c.flacId && this.enFlac.has(c.id) ? c.flacId : c.id; }
  #esFlac(c) { return !!c && (c.flac || this.motor.activo.dataset.url === `/medios/audio/${c.flacId}`); }
  #url(c) { return c ? `/medios/audio/${this.#archivo(c)}` : null; }

  #nivelSiguiente() {
    return gananciaPara(this.cola.verSiguiente(), this.nivelacion, { anterior: this.actual });
  }

  // ---------- Por dentro ----------
  #pasar(cancion, { reproducir = true, yaSuena = false } = {}) {
    if (!cancion) {
      // Se acabó la cola: queda la última canción pausada al comienzo… salvo que
      // «Seguir sonando» encuentre otro disco (normalmente ya se agregó antes, al
      // empezar la última canción; esto cubre si en ese momento no se pudo).
      this.motor.pausar();
      this.motor.buscar(0);
      if (reproducir) this.#seguirSonando().then((si) => si && this.#pasar(this.cola.siguiente()));
      return;
    }
    this.oido = 0;
    this.ultimoTiempo = 0;
    this.contada = false;
    this.terminada = false;
    // Si el cruce trajo otra canción (la cola se volvió a mezclar), se carga la correcta.
    if (!yaSuena || this.motor.activo.dataset.url !== this.#url(cancion)) this.motor.cargar(this.#url(cancion), { reproducir, nivel: this.nivelActual() });
    else this.motor.ponerNiveles({ activo: this.nivelActual() });
    this.motor.precargar(this.#url(this.cola.verSiguiente()), this.#nivelSiguiente());
    this.#prepararTransicion();
    this.#mostrarEnWindows(cancion);
    this.#avisar("cambio", { cancion });
    this.#seguirSonando();
  }

  #colaCambio() {
    this.motor.precargar(this.#url(this.cola.verSiguiente()), this.#nivelSiguiente());
    this.#prepararTransicion();
    this.#avisar("cambio", { cancion: this.actual });
    this.#seguirSonando();
  }

  // «Seguir sonando»: si lo que suena es la última de la cola, agrega otro disco al
  // final. Se hace al empezar la última canción (no al terminarla) para que el paso al
  // disco nuevo tenga precarga, crossfade y todo igual que cualquier otra canción.
  // Devuelve true si agregó algo.
  #seguirSonando() {
    if (!this.continuar || this.cola.vacia || this.cola.verSiguiente()) return Promise.resolve(false);
    this.buscandoDisco ||= (async () => {
      try {
        const discos = await llamar("musica.Servicio.Discos");
        const evitar = new Set([...this.cola.orden.map((o) => o.cancion.discoId), ...this.discosSolos]);
        const d = elegirDisco(discos, this.actual, evitar);
        if (!d) return false;
        const canciones = await llamar("musica.Servicio.Canciones", d.id);
        if (!canciones.length || this.cola.verSiguiente() || !this.continuar) return false; // algo cambió mientras tanto
        this.discosSolos = [...this.discosSolos, d.id].slice(-30);
        this.cola.agregarAlFinal(deDisco(canciones, d));
        this.#colaCambio();
        return true;
      } catch {
        return false;
      } finally {
        this.buscandoDisco = null;
      }
    })();
    return this.buscandoDisco;
  }

  #prepararTransicion() {
    const actual = this.actual;
    const t = transicionEntre(actual, this.cola.verSiguiente(), this.transicion, (actual?.duracionMs || 0) / 1000);
    this.motor.ponerSolape(t.segundos);
  }

  #alAvanzar({ actual, total }) {
    const salto = actual - this.ultimoTiempo;
    if (salto > 0 && salto < 1.5) this.oido += salto; // los saltos grandes son "adelantar"
    this.ultimoTiempo = actual;
    if (!this.contada && total > 0 && this.oido > total / 2) {
      this.contada = true;
      const c = this.actual;
      if (c && this.registrar) this.registrar(c.id).catch(() => {});
    }
    if (!this.terminada && total > 0 && this.oido > total * 0.9) {
      this.terminada = true;
      const c = this.actual;
      if (c && this.alTerminar) this.alTerminar(c);
    }
    if ("mediaSession" in navigator && total > 0 && actual <= total) {
      try { navigator.mediaSession.setPositionState({ duration: total, position: actual, playbackRate: 1 }); } catch {}
    }
    this.#avisar("tiempo", { actual, total });
  }

  #teclasMultimedia() {
    if (!("mediaSession" in navigator)) return;
    const s = navigator.mediaSession;
    s.setActionHandler("play", () => (this.cola.vacia ? this.retomar() : this.motor.reproducir()));
    s.setActionHandler("pause", () => this.motor.pausar());
    s.setActionHandler("previoustrack", () => this.anterior());
    s.setActionHandler("nexttrack", () => this.siguiente());
    s.setActionHandler("seekto", (d) => this.buscar(d.seekTime));
  }

  #mostrarEnWindows(c) {
    if (!("mediaSession" in navigator)) return;
    const portada = urlPortada(c);
    navigator.mediaSession.metadata = new MediaMetadata({
      title: c.titulo,
      artist: c.artista,
      album: c.disco || "",
      artwork: portada ? [{ src: new URL(portada, location.href).href, sizes: "300x300", type: "image/jpeg" }] : [],
    });
  }

  #avisar(nombre, detalle) { this.dispatchEvent(new CustomEvent(nombre, { detail: detalle })); }
}

export const reproductor = new Reproductor();
