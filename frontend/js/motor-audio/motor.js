// motor.js: el motor de audio, hecho con la Web Audio API del navegador (WebView2).
//
// Camino del sonido:
//
//   <audio> A ─► nivel A ─► ganancia A ─┐
//                                       ├─► entrada ─► preamplificador ─► 10 filtros (ecualizador) ─► volumen ─► salida elegida
//   <audio> B ─► nivel B ─► ganancia B ─┘
//
// Entre «entrada» y el preamplificador está «quitar voz» (karaoke, v0.7): la voz
// casi siempre va al centro (igual en los dos canales), así que restar un canal
// del otro (izquierdo − derecho) la borra. Eso también borraría el bajo y el
// bombo (que van al centro), por eso lo de menos de 150 Hz pasa intacto.
//   entrada ─┬─► seco ──────────────────────────────────────────┬─► preamplificador
//            └─► (izq − der) > 150 Hz + original < 150 Hz ─► voz ─┘
// Apagado, «seco» = 1 y «voz» = 0; al encenderlo se cruzan en 0,3 s.
//
// Pista sin voz con IA (0.6.5, ver separar-voz.js): cuando la canción ya la tiene,
// un tercer <audio> la toca en paralelo, sincronizado con el original, y entra
// directo al preamplificador; el original sigue sonando pero en silencio (seco y
// voz a 0), así todo lo demás (tiempo, fin, cola) sigue funcionando igual.
//
// «nivel» es la nivelación de volumen de esa canción (ReplayGain, ver nivelacion.js).
//
// Transiciones (ver transiciones.js): con crossfade o «sin pausas», la siguiente
// canción empieza ANTES de que termine la actual. Las ganancias A y B hacen el
// fundido (una baja mientras la otra sube) y luego los reproductores se intercambian.
//
// El ecualizador: un filtro por banda (32 Hz … 16 kHz). Los extremos son «estantes»
// (suben o bajan todo lo que está por debajo / por encima) y el resto «campanas».
// Qué curva usar lo decide ecualizador.js; aquí solo se aplica.
// La salida (parlantes, audífonos, otra tarjeta) se elige con AudioContext.setSinkId,
// sin tocar la salida de Windows.
//
// Parlante de la red (AirPlay, Google Cast, DLNA): en vez de ir a los parlantes del PC, el sonido final
// pasa por captura.js (AudioWorklet), que lo junta en trozos de 0,1 s, y se manda a
// Go (POST /medios/salida), que lo transmite al parlante. El volumen pasa a ser el
// del parlante (el de la app queda al 100 % para no perder calidad). Los parlantes
// suenan con retraso (su colchón): al pausar se les avisa (pausar/reanudar) y al
// adelantar o elegir otra canción se les pide botar lo guardado (vaciar). Cuando
// una canción termina sola NO se vacía: así no se pierde su final.
// El contexto trabaja a 44,1 kHz, la frecuencia de AirPlay.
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
//   "transicion" → empezó un cruce: el reproductor de reserva ya es el activo
//   "error"   → no se pudo leer el archivo (por ejemplo, la unidad USB no está)

import { curvasCruce } from "./transiciones.js";

const CURVAS = curvasCruce(); // fundido de «igual potencia»

export class Motor extends EventTarget {
  constructor() {
    super();
    this.activo = this.#crearReproductor();
    this.reserva = this.#crearReproductor();
    this.contexto = null; // AudioContext: se crea al primer "play" (el navegador lo exige)
    this.nivel = 1;
    this.curva = { bandas: new Array(10).fill(0), preamp: 0, activo: true };
    this.salida = ""; // "" = la de Windows
    this.sinVoz = false;
    this.usarBlob = location.protocol === "wails:"; // solo Linux
    this.cargando = new WeakMap(); // reproductor → promesa de la carga en curso
    this.ganancias = new Map();    // reproductor → su GainNode (para los fundidos)
    this.niveles = new Map();      // reproductor → su GainNode de nivelación
    this.solape = 0;               // segundos que la siguiente empieza antes del final (0 = no)
    this.saliente = null;          // reproductor que se está apagando durante un cruce
    this.reloj = null;             // temporizador que lanza el cruce
    this.finCruce = null;          // temporizador que cierra el cruce
    this.precargaPendiente = undefined; // precarga pedida en pleno cruce (se hace al terminar)
    this.remoto = null;            // parlante: { enviar(ArrayBuffer), volumen(0-1), vaciar(), pausar(), reanudar() }
    this.remotoPausado = false;
    this.sonidos = 0;              // sonidos de Ensayo sonando ahora (nota, metrónomo)
  }

  get sonando() { return !this.activo.paused; }
  get actual() { return this.activo.currentTime || 0; }
  get total() { return Number.isFinite(this.activo.duration) ? this.activo.duration : 0; }

  // Carga una canción en el reproductor activo. Si justo era la precargada, la usa.
  // «nivel»: dB de nivelación para esta canción.
  async cargar(url, { reproducir = true, nivel = 0 } = {}) {
    this.#cortarCruce();
    if (!this.activo.ended) this.remoto?.vaciar(); // si terminó sola, su final aún suena en el parlante
    if (this.reserva.dataset.url === url) {
      [this.activo, this.reserva] = [this.reserva, this.activo];
      this.reserva.pause();
      this.#ponerNivel(this.activo, nivel);
      await this.cargando.get(this.activo); // por si la precarga aún no termina
    } else {
      this.activo.pause();
      this.#ponerNivel(this.activo, nivel);
      await this.#poner(this.activo, url);
    }
    this.activo.currentTime = 0;
    this.#avisar("tiempo", { actual: 0, total: this.total });
    if (reproducir) await this.reproducir();
    else this.#avisar("estado", { sonando: false });
  }

  // Deja la canción siguiente cargando en el reproductor de reserva.
  precargar(url, nivel = 0) {
    if (this.saliente) {
      this.precargaPendiente = [url, nivel]; // el de reserva todavía se está apagando
      return;
    }
    this.#ponerNivel(this.reserva, nivel);
    if (!url) {
      this.#poner(this.reserva, null);
      return;
    }
    if (this.reserva.dataset.url !== url) this.#poner(this.reserva, url);
  }

  async reproducir() {
    if (!this.activo.dataset.url) return;
    if (this.muestra && !this.muestra.paused) this.pararMuestra(false);
    this.#prepararContexto();
    if (this.contexto.state === "suspended") await this.contexto.resume();
    if (this.remoto && this.remotoPausado) {
      this.remotoPausado = false;
      clearTimeout(this.relojVaciar);
      this.remoto.reanudar();
    }
    const r = this.activo, url = r.dataset.url;
    try {
      await r.play();
    } catch (e) {
      // AbortError = se cambió de canción antes de que empezara; no es un problema.
      // Si el archivo no se pudo leer (r.error), ya avisó el evento «error»: avisar dos veces
      // saltaba también la canción siguiente. Y si ya hay otra puesta, esta no importa.
      if (e.name !== "AbortError" && !r.error && r === this.activo && r.dataset.url === url) this.#avisar("error", { motivo: e.message });
    }
  }

  pausar() {
    this.#cortarCruce();
    this.activo.pause();
    if (!this.remoto || this.sonidos) return; // el metrónomo sigue: el parlante no se pausa
    // Deja pasar lo último que ya va camino al parlante y luego lo pausa.
    this.remotoPausado = true;
    clearTimeout(this.relojVaciar);
    this.relojVaciar = setTimeout(() => this.remoto?.pausar(), 150);
  }

  alternar() { return this.sonando ? this.pausar() : this.reproducir(); }

  // Muestra de 30 s del Descubridor (v0.8): suena por la misma cadena (volumen y salida
  // elegida: PC, AirPlay, Cast…), con la canción en pausa. url = /medios/muestra?u=…
  // (Go la trae de Apple, así es del mismo sitio y Web Audio la acepta).
  async tocarMuestra(url) {
    this.#prepararContexto();
    if (!this.muestra) {
      this.muestra = new Audio();
      this.muestra.addEventListener("ended", () => this.pararMuestra());
      this.contexto.createMediaElementSource(this.muestra).connect(this.volumen);
    }
    if (this.contexto.state === "suspended") await this.contexto.resume();
    this.#cortarCruce();
    this.activo.pause();
    if (this.remoto) {
      // Lo que quedaba de la canción en el parlante se bota y el parlante sigue andando.
      clearTimeout(this.relojVaciar);
      this.remoto.vaciar();
      if (this.remotoPausado) { this.remotoPausado = false; this.remoto.reanudar(); }
    }
    let fuente = url;
    if (this.usarBlob) fuente = URL.createObjectURL(await (await fetch(url)).blob());
    if (this.muestraBlob) URL.revokeObjectURL(this.muestraBlob);
    this.muestraBlob = this.usarBlob ? fuente : null;
    this.muestra.src = fuente;
    try {
      await this.muestra.play();
      this.#avisar("muestra", { sonando: true, url });
    } catch (e) {
      this.pararMuestra();
      throw e;
    }
  }

  // Sonidos cortos de Ensayo (nota de referencia del afinador, 0.8.2): pasan por el
  // volumen y la salida elegida, igual que la música (si no, en Windows salían por la
  // salida de fábrica y no se oían con audífonos u otro parlante elegido en la app).
  // crear(contexto) devuelve el AudioBuffer a tocar.
  async tocarSonido(crear, retraso = 0) {
    this.#prepararContexto();
    if (this.contexto.state === "suspended") await this.contexto.resume();
    if (this.remoto && this.remotoPausado) {
      clearTimeout(this.relojVaciar);
      this.remotoPausado = false;
      this.remoto.reanudar();
    }
    const fuente = this.contexto.createBufferSource();
    fuente.buffer = crear(this.contexto);
    fuente.connect(this.volumen);
    fuente.start(this.contexto.currentTime + retraso);
    this.sonidos++;
    fuente.onended = () => {
      if (--this.sonidos) return;
      // Con un parlante de red y nada más sonando, se vuelve a pausar como antes.
      if (this.remoto && !this.sonando && !this.remotoPausado) {
        this.remotoPausado = true;
        clearTimeout(this.relojVaciar);
        this.relojVaciar = setTimeout(() => this.remoto?.pausar(), 150);
      }
    };
    return fuente;
  }

  // pausarParlante = false cuando enseguida vuelve a sonar la canción.
  pararMuestra(pausarParlante = true) {
    if (!this.muestra) return;
    this.muestra.pause();
    this.#avisar("muestra", { sonando: false });
    if (this.remoto && pausarParlante && !this.sonando) {
      this.remotoPausado = true;
      clearTimeout(this.relojVaciar);
      this.relojVaciar = setTimeout(() => this.remoto?.pausar(), 150);
    }
  }

  detener() {
    this.#cortarCruce();
    this.activo.pause();
    this.#poner(this.activo, null);
    this.#poner(this.reserva, null);
    this.#avisar("tiempo", { actual: 0, total: 0 });
    this.#avisar("estado", { sonando: false });
  }

  buscar(segundos) {
    if (!this.total) return;
    this.#cortarCruce();
    this.activo.currentTime = Math.min(Math.max(0, segundos), this.total - 0.5);
    this.#vaciarRemoto();
  }

  // Deja pasar lo último que ya va camino al parlante y luego le pide botar lo guardado.
  #vaciarRemoto() {
    if (!this.remoto) return;
    clearTimeout(this.relojVaciar);
    this.relojVaciar = setTimeout(() => this.remoto?.vaciar(), 150);
  }

  // Volumen de 0 a 1. El oído no es lineal: se eleva al cuadrado para que la
  // mitad del control "suene" a la mitad.
  ponerVolumen(nivel) {
    this.nivel = Math.min(Math.max(0, nivel), 1);
    if (this.remoto) this.remoto.volumen(this.nivel);
    const g = this.remoto ? 1 : this.nivel ** 2;
    if (this.volumen) this.volumen.gain.setTargetAtTime(g, this.contexto.currentTime, 0.015);
  }

  // Cambia la nivelación de lo que ya está cargado (al cambiar el modo en Sonido).
  ponerNiveles({ activo, reserva }) {
    if (activo != null) this.#ponerNivel(this.activo, activo, true);
    if (reserva != null && !this.saliente) this.#ponerNivel(this.reserva, reserva);
  }

  // Cuántos segundos antes del final empieza la siguiente (lo decide reproductor.js
  // con transiciones.js para cada par de canciones). 0 = espera a que termine.
  ponerSolape(segundos) {
    this.solape = Math.max(0, segundos || 0);
    clearTimeout(this.reloj);
    this.reloj = null;
  }

  // Ecualizador: bandas en dB (10), preamplificador en dB, activo o no.
  ponerCurva({ bandas, preamp, activo }) {
    this.curva = { bandas: [...bandas], preamp, activo };
    this.#aplicarCurva();
  }

  // ¿Se puede elegir la salida dentro de la app? (WebView2 sí; WebKitGTK en Linux no.)
  static get puedeElegirSalida() { return typeof AudioContext !== "undefined" && "setSinkId" in AudioContext.prototype; }

  // Cambia la salida de audio ("" = la predeterminada de Windows).
  async ponerSalida(id) {
    this.salida = id || "";
    if (this.contexto && Motor.puedeElegirSalida && !this.remoto) await this.contexto.setSinkId(this.salida);
  }

  // Manda el sonido a un parlante AirPlay (remoto = { enviar, volumen, vaciar }) o,
  // con null, lo devuelve a la salida del PC.
  async ponerRemoto(remoto) {
    this.remoto = remoto || null;
    this.remotoPausado = false;
    this.pendiente = [];
    if (this.contexto) await this.#rutear();
    this.ponerVolumen(this.nivel);
  }

  async #rutear() {
    this.volumen.disconnect();
    if (this.remoto) {
      if (!this.captura) {
        await this.contexto.audioWorklet.addModule(new URL("./captura.js", import.meta.url));
        this.captura = new AudioWorkletNode(this.contexto, "captura", { numberOfInputs: 1, numberOfOutputs: 1, outputChannelCount: [2] });
        this.captura.port.onmessage = (ev) => this.#mandar(ev.data);
        // El nodo debe colgar del destino para que el navegador lo haga trabajar; sale mudo.
        const mudo = this.contexto.createGain();
        mudo.gain.value = 0;
        this.captura.connect(mudo).connect(this.contexto.destination);
      }
      if (!this.remoto) return; // se soltó mientras cargaba
      this.volumen.connect(this.captura);
      this.#vigilarCaptura();
    } else {
      this.volumen.connect(this.contexto.destination);
      if (Motor.puedeElegirSalida) await this.contexto.setSinkId(this.salida).catch(() => {});
    }
  }

  // Si Windows interrumpe el audio (otro programa, el micrófono, un cambio de
  // dispositivo), el contexto puede quedar suspendido y el parlante en silencio
  // aunque la canción «avance». Se revisa cada segundo y se reanuda.
  #vigilarCaptura() {
    clearInterval(this.relojCaptura);
    this.ultimoTrozo = performance.now();
    this.relojCaptura = setInterval(() => {
      if (!this.remoto) return clearInterval(this.relojCaptura);
      if (this.contexto.state !== "running" || performance.now() - this.ultimoTrozo > 1500) {
        this.contexto.resume().catch(() => {});
      }
    }, 1000);
  }

  // Un envío a la vez y en orden; si Go tarda, los trozos se juntan para el siguiente.
  #mandar(trozo) {
    if (!this.remoto) return;
    this.ultimoTrozo = performance.now();
    this.pendiente.push(new Int16Array(trozo));
    if (this.pendiente.length > 20) this.pendiente.splice(0, this.pendiente.length - 10); // Go no responde: no acumular
    if (this.enviando) return;
    this.enviando = true;
    const siguiente = () => {
      if (!this.remoto || !this.pendiente.length) { this.enviando = false; return; }
      const total = this.pendiente.reduce((n, t) => n + t.length, 0);
      const junto = new Int16Array(total);
      let i = 0;
      for (const t of this.pendiente) { junto.set(t, i); i += t.length; }
      this.pendiente = [];
      Promise.resolve(this.remoto.enviar(junto.buffer)).catch(() => {}).finally(siguiente);
    };
    siguiente();
  }

  #aplicarCurva() {
    if (!this.filtros) return;
    const t = this.contexto.currentTime;
    const { bandas, preamp, activo } = this.curva;
    this.filtros.forEach((f, i) => f.gain.setTargetAtTime(activo ? bandas[i] : 0, t, 0.03));
    this.preamp.gain.setTargetAtTime(activo ? 10 ** (preamp / 20) : 1, t, 0.03);
  }

  #prepararContexto() {
    if (this.contexto) return;
    this.contexto = new AudioContext({ sampleRate: 44100 });
    this.entrada = this.contexto.createGain();
    this.preamp = this.contexto.createGain();
    this.filtros = [32, 64, 125, 250, 500, 1000, 2000, 4000, 8000, 16000].map((hz, i, todas) => {
      const f = this.contexto.createBiquadFilter();
      f.type = i === 0 ? "lowshelf" : i === todas.length - 1 ? "highshelf" : "peaking";
      f.frequency.value = hz;
      f.Q.value = 1.4; // ancho de cada campana (~1 octava)
      f.gain.value = 0;
      return f;
    });
    this.volumen = this.contexto.createGain();
    this.volumen.gain.value = this.remoto ? 1 : this.nivel ** 2;
    this.#armarQuitarVoz();
    let nodo = this.preamp;
    for (const f of this.filtros) nodo = nodo.connect(f);
    nodo.connect(this.volumen);
    this.#rutear().catch((e) => this.#avisar("error", { motivo: e.message }));
    for (const r of [this.activo, this.reserva]) {
      const g = this.contexto.createGain();
      const n = this.contexto.createGain();
      this.ganancias.set(r, g);
      this.niveles.set(r, n);
      this.contexto.createMediaElementSource(r).connect(n).connect(g).connect(this.entrada);
      this.#ponerNivel(r, Number(r.dataset.nivel || 0));
    }
    this.#aplicarCurva();
  }

  #armarQuitarVoz() {
    const c = this.contexto;
    this.seco = c.createGain();
    this.voz = c.createGain();
    this.seco.gain.value = this.sinVoz ? 0 : 1;
    this.voz.gain.value = this.sinVoz ? 1 : 0;
    this.entrada.connect(this.seco).connect(this.preamp);
    // Lados: izquierdo − derecho, sin graves, a los dos canales.
    const separar = c.createChannelSplitter(2);
    const izq = c.createGain();
    const der = c.createGain();
    der.gain.value = -1;
    const lados = c.createGain();
    lados.channelCount = 1;
    lados.channelCountMode = "explicit";
    const sinGraves = c.createBiquadFilter();
    sinGraves.type = "highpass";
    sinGraves.frequency.value = 150;
    this.entrada.connect(separar);
    separar.connect(izq, 0);
    separar.connect(der, 1);
    izq.connect(lados);
    der.connect(lados);
    lados.connect(sinGraves).connect(this.voz);
    // Graves originales (en estéreo).
    const graves = c.createBiquadFilter();
    graves.type = "lowpass";
    graves.frequency.value = 150;
    this.entrada.connect(graves).connect(this.voz);
    this.voz.connect(this.preamp);
  }

  // quitarVoz enciende o apaga el «quitar voz» del karaoke.
  quitarVoz(si) {
    this.sinVoz = !!si;
    this.#mezclaVoz();
  }

  #mezclaVoz() {
    if (!this.contexto) return;
    const t = this.contexto.currentTime;
    const ia = this.sinVoz && !!this.pista?.dataset.url;
    this.seco.gain.setTargetAtTime(this.sinVoz ? 0 : 1, t, 0.1);
    this.voz.gain.setTargetAtTime(this.sinVoz && !ia ? 1 : 0, t, 0.1);
    if (this.gananciaPista) {
      const nivel = this.niveles.get(this.activo)?.gain.value ?? 1;
      this.gananciaPista.gain.setTargetAtTime(ia ? nivel : 0, t, 0.1);
    }
  }

  get conPistaSinVoz() { return !!this.pista?.dataset.url; }

  // ponerPistaSinVoz: url de la pista sin voz de la canción que suena (null = quitarla).
  async ponerPistaSinVoz(url) {
    this.#prepararContexto();
    if (!this.pista) {
      this.pista = new Audio();
      this.pista.preload = "auto";
      this.gananciaPista = this.contexto.createGain();
      this.gananciaPista.gain.value = 0;
      this.contexto.createMediaElementSource(this.pista).connect(this.gananciaPista).connect(this.preamp);
    }
    const p = this.pista;
    if (!url) {
      delete p.dataset.url;
      p.pause();
      p.removeAttribute("src");
      p.load();
      this.#mezclaVoz();
      return;
    }
    if (p.dataset.url === url) return;
    p.dataset.url = url;
    p.src = url;
    await new Promise((listo) => {
      p.addEventListener("canplay", listo, { once: true });
      p.addEventListener("error", listo, { once: true });
    });
    if (p.dataset.url !== url) return;
    if (p.error) {
      delete p.dataset.url;
      return this.#mezclaVoz();
    }
    this.#seguirPista(true);
    this.#mezclaVoz();
  }

  // La pista sin voz sigue al original: mismo punto (si se aleja más de 60 ms) y mismo estado.
  #seguirPista(forzar = false) {
    const p = this.pista;
    if (!p?.dataset.url) return;
    const a = this.activo;
    if (forzar || Math.abs(p.currentTime - a.currentTime) > 0.06) p.currentTime = a.currentTime;
    if (a.paused && !p.paused) p.pause();
    else if (!a.paused && p.paused) p.play().catch(() => {});
  }

  #crearReproductor() {
    const r = new Audio();
    r.preload = "auto";
    const delActivo = (fn) => (e) => { if (e.target === this.activo) fn(e); };
    r.addEventListener("timeupdate", delActivo(() => {
      this.#seguirPista();
      this.#avisar("tiempo", { actual: this.actual, total: this.total });
      this.#vigilarFinal();
    }));
    r.addEventListener("durationchange", delActivo(() => this.#avisar("tiempo", { actual: this.actual, total: this.total })));
    r.addEventListener("play", delActivo(() => { this.#seguirPista(true); this.#avisar("estado", { sonando: true }); }));
    r.addEventListener("pause", delActivo(() => { this.#seguirPista(); this.#avisar("estado", { sonando: false }); }));
    r.addEventListener("seeked", delActivo(() => this.#seguirPista(true)));
    r.addEventListener("ended", delActivo(() => this.#avisar("fin", {})));
    r.addEventListener("error", (e) => {
      if (e.target === this.activo && r.dataset.url) this.#avisar("error", { motivo: r.error?.message || "archivo ilegible" });
      if (e.target === this.reserva) delete r.dataset.url; // la precarga falló: se intentará de nuevo al llegar
    });
    return r;
  }

  // suave = está sonando: el cambio se hace en 0,2 s para que no se note un salto.
  #ponerNivel(reproductor, db, suave = false) {
    reproductor.dataset.nivel = String(db);
    const n = this.niveles.get(reproductor);
    if (!n) return;
    const valor = 10 ** (db / 20);
    if (suave) n.gain.setTargetAtTime(valor, this.contexto.currentTime, 0.07);
    else {
      n.gain.cancelScheduledValues(this.contexto.currentTime);
      n.gain.setValueAtTime(valor, this.contexto.currentTime);
    }
  }

  // ---------- Cruces ----------
  // timeupdate llega ~4 veces por segundo: cuando falta poco, se programa el
  // cruce con un temporizador para que empiece justo a tiempo.
  #vigilarFinal() {
    if (!this.solape || this.saliente || this.reloj || !this.sonando || !this.total) return;
    if (!this.reserva.dataset.url || this.reserva.readyState < 2) return; // la siguiente aún no está lista
    const restante = this.total - this.actual;
    if (restante > this.solape + 0.4) return;
    this.reloj = setTimeout(() => this.#empezarCruce(), Math.max(0, (restante - this.solape) * 1000));
  }

  #empezarCruce() {
    this.reloj = null;
    if (!this.sonando || !this.reserva.dataset.url || !this.contexto) return;
    const sale = this.activo, entra = this.reserva;
    const t = this.contexto.currentTime;
    const dur = Math.max(this.solape, 0.02);
    const gSale = this.ganancias.get(sale).gain, gEntra = this.ganancias.get(entra).gain;
    for (const g of [gSale, gEntra]) g.cancelScheduledValues(t);
    gSale.setValueCurveAtTime(CURVAS.baja, t, dur);
    gEntra.setValueCurveAtTime(CURVAS.sube, t, dur);
    entra.currentTime = 0;
    [this.activo, this.reserva] = [entra, sale];
    this.saliente = sale;
    entra.play().catch(() => {});
    this.finCruce = setTimeout(() => this.#cortarCruce(), dur * 1000 + 80);
    this.#avisar("transicion", {});
    this.#avisar("tiempo", { actual: 0, total: this.total });
  }

  // Termina un cruce en curso (o lo corta si se pausó, adelantó o cambió de canción).
  #cortarCruce() {
    clearTimeout(this.reloj);
    this.reloj = null;
    if (!this.saliente) return;
    clearTimeout(this.finCruce);
    const sale = this.saliente;
    this.saliente = null;
    sale.pause();
    if (this.contexto) {
      const t = this.contexto.currentTime;
      for (const r of [sale, this.activo]) {
        const g = this.ganancias.get(r).gain;
        g.cancelScheduledValues(t);
        g.setValueAtTime(1, t);
      }
    }
    if (this.precargaPendiente !== undefined) {
      const [url, nivel] = this.precargaPendiente;
      this.precargaPendiente = undefined;
      this.precargar(url, nivel);
    }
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
