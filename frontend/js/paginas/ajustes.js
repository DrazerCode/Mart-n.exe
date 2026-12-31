// Página Ajustes: carpetas de música, carpeta de entrada, apariencia, control desde el
// teléfono (v0.5 Remoto), registro de cambios y registro de errores.
import { aplicarModo, modoGuardado } from "../modo.js";
import { ALCANCES, alcanceGuardado, aplicarAlcance } from "../tono.js";
import { panelCarpetas, activarCarpetas } from "./carpetas.js";
import { panelJuegos, activarJuegos } from "./ajustes-juegos.js";
import { panelEntrada, activarEntrada } from "./entrada.js";
import { llamar } from "../go.js";
import { panelCambios, activarCambios } from "../novedades/registro.js";
import { numero, texto } from "../formato.js";
import { confirmar } from "../aviso.js";

export function paginaAjustes() {
  const modo = modoGuardado();
  const opcion = (valor, texto) => `<button data-modo="${valor}" aria-pressed="${modo === valor}">${texto}</button>`;
  return `
    <h2 class="titulo-pagina">Ajustes</h2>
    ${panelCarpetas()}
    ${panelEntrada()}
    ${panelJuegos()}
    <div class="panel">
      <div class="fila-ajuste">
        <span>Apariencia</span>
        <div class="opciones" id="modo">${opcion("claro", "Claro")}${opcion("oscuro", "Oscuro")}${opcion("sistema", "Como Windows")}</div>
      </div>
      <div class="fila-ajuste">
        <span>Color de la portada que suena</span>
        <div class="opciones" id="tono">${Object.entries(ALCANCES).map(([v, t]) => `<button data-tono="${v}" aria-pressed="${alcanceGuardado() === v}">${t}</button>`).join("")}</div>
      </div>
    </div>
    <div class="panel remoto">
      <div class="fila-ajuste">
        <span>Control desde el iPhone o el iPad</span>
        <div class="botones">
          <button class="boton" id="remoto-ver" aria-expanded="false" hidden>Ver código</button>
          <label class="interruptor"><button role="switch" id="remoto-activo" aria-checked="false" aria-label="Control desde el teléfono"><span></span></button></label>
        </div>
      </div>
      <div class="remoto-codigo" id="remoto-codigo" hidden>
        <img id="remoto-qr" alt="Código QR para abrir el control en el teléfono" width="200" height="200">
        <div class="remoto-datos">
          <a class="mono" id="remoto-url" target="_blank"></a>
          <button class="boton" id="remoto-clave">Nueva clave</button>
        </div>
      </div>
      <p class="apagado remoto-error" id="remoto-error" hidden></p>
    </div>
    <div class="panel">
      <div class="fila-ajuste">
        <span>Arreglar metadatos solo <span class="apagado" id="arreglo-estado"></span></span>
        <label class="interruptor"><button role="switch" id="arreglo-activo" aria-checked="true" aria-label="Arreglar metadatos solo"><span></span></button></label>
      </div>
      <div class="fila-ajuste">
        <span>Buscar letras solas <span class="apagado" id="letras-estado"></span></span>
        <label class="interruptor"><button role="switch" id="letras-activo" aria-checked="true" aria-label="Buscar letras solas"><span></span></button></label>
      </div>
      <div class="fila-ajuste">
        <span>Detectar acordes solos <span class="apagado" id="acordes-estado"></span></span>
        <label class="interruptor"><button role="switch" id="acordes-activo" aria-checked="true" aria-label="Detectar acordes solos"><span></span></button></label>
      </div>
      <div class="fila-ajuste">
        <span>Mejorar portadas solas <span class="apagado" id="portadas-estado"></span></span>
        <label class="interruptor"><button role="switch" id="portadas-activo" aria-checked="true" aria-label="Mejorar portadas solas"><span></span></button></label>
      </div>
      <div class="fila-ajuste">
        <span>Clave de AcoustID <span class="apagado" id="acoustid-estado"></span></span>
        <div class="botones acoustid">
          <input type="text" class="mono" id="acoustid-clave" spellcheck="false" autocomplete="off" aria-label="Clave de AcoustID">
          <button class="boton" id="acoustid-guardar">Guardar</button>
          <a class="boton" href="https://acoustid.org/new-application" target="_blank" rel="noopener">Pedir una</a>
        </div>
      </div>
      <div class="fila-ajuste">
        <span>Clave de DeepL <span class="apagado" id="deepl-estado"></span></span>
        <div class="botones acoustid">
          <input type="password" class="mono" id="deepl-clave" spellcheck="false" autocomplete="off" aria-label="Clave de DeepL">
          <button class="boton" id="deepl-guardar">Guardar</button>
          <button class="boton" id="deepl-quitar" hidden>Quitar</button>
          <a class="boton" id="deepl-pedir" href="https://www.deepl.com/pro-api" target="_blank" rel="noopener">Pedir una</a>
        </div>
      </div>
    </div>
    <div class="panel">
      <div class="fila-ajuste">
        <span>Pistas sin voz del karaoke <span class="apagado" id="karaoke-espacio"></span></span>
        <div class="botones">
          <button class="boton" id="karaoke-liberar">Liberar espacio</button>
          <button class="boton" id="karaoke-quitar-ia">Quitar la IA</button>
        </div>
      </div>
    </div>
    ${panelCambios()}
    <div class="panel">
      <div class="fila-ajuste">
        <span>Registro de errores <span class="apagado" id="registro-cuenta"></span></span>
        <div class="botones">
          <button class="boton" id="registro-ver" aria-expanded="false" hidden>Ver últimos</button>
          <button class="boton" id="registro-abrir">Mostrar archivo</button>
          <button class="boton" id="registro-vaciar">Vaciar</button>
        </div>
      </div>
      <ul class="registro-ultimos mono" id="registro-ultimos" hidden></ul>
    </div>`;
}

export function activarAjustes(raiz) {
  const salirCarpetas = activarCarpetas(raiz);
  const salirEntrada = activarEntrada(raiz);
  const salirJuegos = activarJuegos(raiz);
  const salir = () => { salirCarpetas(); salirEntrada(); salirJuegos(); };
  raiz.querySelectorAll("#modo button").forEach((b) => {
    b.onclick = () => {
      aplicarModo(b.dataset.modo);
      raiz.querySelectorAll("#modo button").forEach((o) => o.setAttribute("aria-pressed", String(o === b)));
    };
  });
  raiz.querySelectorAll("#tono button").forEach((b) => {
    b.onclick = () => {
      aplicarAlcance(b.dataset.tono);
      raiz.querySelectorAll("#tono button").forEach((o) => o.setAttribute("aria-pressed", String(o === b)));
    };
  });
  const pintarRegistro = () => llamar("app.Servicio.Registro").then((r) => {
    raiz.querySelector("#registro-cuenta").textContent = r.cantidad ? `· ${numero(r.cantidad)} anotados` : "· sin errores";
    raiz.querySelector("#registro-vaciar").disabled = !r.cantidad;
    raiz.querySelector("#registro-ultimos").innerHTML = r.ultimos.map((l) => `<li>${texto(l)}</li>`).join("");
    // Las líneas quedan plegadas: solo se ven al pulsar «Ver últimos».
    const ver = raiz.querySelector("#registro-ver");
    ver.hidden = !r.cantidad;
    if (!r.cantidad) mostrarUltimos(false);
  }).catch(() => {});
  const mostrarUltimos = (abrir) => {
    raiz.querySelector("#registro-ultimos").hidden = !abrir;
    const ver = raiz.querySelector("#registro-ver");
    ver.setAttribute("aria-expanded", String(abrir));
    ver.textContent = abrir ? "Ocultar" : "Ver últimos";
  };
  raiz.querySelector("#registro-ver").onclick = () => mostrarUltimos(raiz.querySelector("#registro-ultimos").hidden);
  raiz.querySelector("#registro-abrir").onclick = (e) => llamar("app.Servicio.AbrirRegistro").catch((err) => confirmar(e.currentTarget, err?.message || String(err)));
  raiz.querySelector("#registro-vaciar").onclick = async (e) => {
    const boton = e.currentTarget;
    await llamar("app.Servicio.VaciarRegistro").catch(() => {});
    confirmar(boton, "Registro vaciado");
    pintarRegistro();
  };
  pintarRegistro();
  activarCambios(raiz);
  llamar("app.Servicio.InfoVersion").then((v) => { raiz.querySelector("#cambios-version").textContent = `· versión ${v.version}`; }).catch(() => {});
  activarRemoto(raiz);
  activarAcoustID(raiz);
  activarDeepL(raiz);
  return salir;
}

// Remoto: encendido o apagado; el QR queda plegado (se ve con «Ver código»).
function activarRemoto(raiz) {
  const $ = (id) => raiz.querySelector(`#${id}`);
  const pintar = (info) => {
    $("remoto-activo").setAttribute("aria-checked", String(info.activo));
    $("remoto-ver").hidden = !info.activo;
    if (!info.activo) mostrar(false);
    $("remoto-qr").src = info.qr || "";
    $("remoto-url").textContent = info.url || "";
    $("remoto-url").href = info.url || "#";
    $("remoto-error").hidden = !info.error;
    $("remoto-error").textContent = info.error ? `No se pudo encender: ${info.error}` : "";
  };
  const mostrar = (abrir) => {
    $("remoto-codigo").hidden = !abrir;
    $("remoto-ver").setAttribute("aria-expanded", String(abrir));
    $("remoto-ver").textContent = abrir ? "Ocultar código" : "Ver código";
  };
  $("remoto-ver").onclick = () => mostrar($("remoto-codigo").hidden);
  $("remoto-activo").onclick = async (e) => {
    const si = e.currentTarget.getAttribute("aria-checked") !== "true";
    const info = await llamar("musica.Servicio.ActivarRemoto", si).catch(() => null);
    if (!info) return;
    pintar(info);
    if (si && info.activo) mostrar(true); // al encenderlo, el código a la vista para escanearlo
    confirmar(e.currentTarget, si ? (info.activo ? "Control remoto encendido" : "") : "Control remoto apagado");
  };
  $("remoto-clave").onclick = async (e) => {
    const info = await llamar("musica.Servicio.NuevaClaveRemoto").catch(() => null);
    if (!info) return;
    pintar(info);
    confirmar(e.currentTarget, "Clave nueva: hay que volver a escanear el código");
  };
  llamar("musica.Servicio.Remoto").then(pintar).catch(() => {});
}

// Clave de DeepL (0.10.5): para traducir las letras. No vuelve a mostrarse una vez guardada.
function activarDeepL(raiz) {
  const campo = raiz.querySelector("#deepl-clave");
  const pintar = (e) => {
    const n = (x) => Number(x || 0).toLocaleString("es-CL");
    raiz.querySelector("#deepl-estado").textContent = e?.problema ? `· ${e.problema}` : e?.clave ? `· ${n(e.usados)} de ${n(e.limite)} caracteres este mes` : "· para traducir letras y logros";
    campo.placeholder = e?.clave ? "••••••••" : "";
    raiz.querySelector("#deepl-quitar").hidden = !e?.clave;
    raiz.querySelector("#deepl-pedir").hidden = Boolean(e?.clave);
  };
  const poner = async (clave, boton, aviso) => {
    const e = await llamar("musica.Servicio.PonerClaveDeepL", clave).catch((x) => ({ problema: x?.message || String(x) }));
    pintar(e);
    if (e.problema && clave) return;
    campo.value = "";
    confirmar(boton, aviso);
  };
  llamar("musica.Servicio.EstadoDeepL").then(pintar).catch(() => {});
  const guardar = () => { if (campo.value.trim()) poner(campo.value.trim(), raiz.querySelector("#deepl-guardar"), "Clave guardada"); };
  raiz.querySelector("#deepl-guardar").onclick = guardar;
  raiz.querySelector("#deepl-quitar").onclick = (e) => poner("", e.currentTarget, "Clave quitada");
  campo.onkeydown = (e) => { if (e.key === "Enter") guardar(); };
}

// Clave de AcoustID (v0.6): con ella, Autocompletar reconoce las canciones por el sonido.
function activarAcoustID(raiz) {
  const campo = raiz.querySelector("#acoustid-clave");
  const estado = raiz.querySelector("#acoustid-estado");
  const pintar = (c) => { campo.value = c; estado.textContent = c ? "· reconoce por el sonido" : "· sin clave: solo por nombres"; };
  llamar("musica.Servicio.ClaveAcoustID").then(pintar).catch(() => {});
  const guardar = async (e) => {
    await llamar("musica.Servicio.PonerClaveAcoustID", campo.value.trim()).catch(() => {});
    pintar(campo.value.trim());
    confirmar(raiz.querySelector("#acoustid-guardar"), "Clave guardada");
    e?.preventDefault?.();
  };
  raiz.querySelector("#acoustid-guardar").onclick = guardar;
  campo.onkeydown = (e) => { if (e.key === "Enter") guardar(e); };

  // Arreglo automático (0.5.5): de fábrica encendido.
  const sw = raiz.querySelector("#arreglo-activo");
  const pintarArreglo = (e) => {
    sw.setAttribute("aria-checked", String(!!e?.activo));
    raiz.querySelector("#arreglo-estado").textContent = !e?.activo ? "" : e.andando ? `· revisando ${e.hechos} de ${e.total}` : "· solo lo seguro, se puede deshacer";
  };
  llamar("musica.Servicio.EstadoArregloAutomatico").then(pintarArreglo).catch(() => {});
  sw.onclick = async () => {
    const activo = sw.getAttribute("aria-checked") !== "true";
    await llamar("musica.Servicio.PonerArregloAutomatico", activo).catch(() => {});
    confirmar(sw, activo ? "Arreglo automático encendido" : "Arreglo automático apagado");
    pintarArreglo(await llamar("musica.Servicio.EstadoArregloAutomatico").catch(() => ({ activo })));
  };

  // Letras automáticas (v0.7): de fábrica encendido.
  const swL = raiz.querySelector("#letras-activo");
  const pintarLetras = (e) => {
    swL.setAttribute("aria-checked", String(!!e?.activo));
    raiz.querySelector("#letras-estado").textContent = !e?.activo ? "" : e.andando ? `· buscando ${e.hechas} de ${e.total}` : "· sincronizadas, desde LRCLIB";
  };
  llamar("musica.Servicio.EstadoLetras").then(pintarLetras).catch(() => {});
  swL.onclick = async () => {
    const activo = swL.getAttribute("aria-checked") !== "true";
    await llamar("musica.Servicio.PonerLetrasAutomaticas", activo).catch(() => {});
    confirmar(swL, activo ? "Búsqueda de letras encendida" : "Búsqueda de letras apagada");
    pintarLetras(await llamar("musica.Servicio.EstadoLetras").catch(() => ({ activo })));
  };

  // Acordes desde el audio (0.9.4): de fábrica encendido.
  const swA = raiz.querySelector("#acordes-activo");
  const pintarAcordes = (e) => {
    swA.setAttribute("aria-checked", String(!!e?.activo));
    raiz.querySelector("#acordes-estado").textContent = e?.activo && e.andando && e.total ? `· ${e.hechas} de ${e.total}` : "";
  };
  llamar("musica.Servicio.EstadoAcordes").then(pintarAcordes).catch(() => {});
  swA.onclick = async () => {
    const activo = swA.getAttribute("aria-checked") !== "true";
    await llamar("musica.Servicio.PonerAcordesAutomaticos", activo).catch(() => {});
    confirmar(swA, activo ? "Detección de acordes encendida" : "Detección de acordes apagada");
    pintarAcordes(await llamar("musica.Servicio.EstadoAcordes").catch(() => ({ activo })));
  };

  // Portadas (0.6.2): de fábrica encendido.
  const swP = raiz.querySelector("#portadas-activo");
  const pintarPortadas = (e) => {
    swP.setAttribute("aria-checked", String(!!e?.activo));
    raiz.querySelector("#portadas-estado").textContent = !e?.activo ? "" : e.andando && e.total ? `· revisando ${e.hechos} de ${e.total}` : "· menos de 600 px: original o IA";
  };
  llamar("musica.Servicio.EstadoPortadas").then(pintarPortadas).catch(() => {});
  swP.onclick = async () => {
    const activo = swP.getAttribute("aria-checked") !== "true";
    await llamar("musica.Servicio.PonerPortadasAutomaticas", activo).catch(() => {});
    confirmar(swP, activo ? "Mejora de portadas encendida" : "Mejora de portadas apagada");
    pintarPortadas(await llamar("musica.Servicio.EstadoPortadas").catch(() => ({ activo })));
  };

  // Karaoke (0.6.5): las pistas sin voz se borran solas a las 24 horas sin usarse.
  const mb = (b) => `${numero(Math.round(b / 1e6))} MB`;
  const pintarEspacio = (e) => {
    if (!e) return;
    raiz.querySelector("#karaoke-espacio").textContent =
      `· ${e.pistas ? `${numero(e.pistas)} ${e.pistas === 1 ? "pista" : "pistas"}, ${mb(e.bytesPistas)}` : "ninguna guardada"} · se borran solas a las 24 horas${e.bytesIA ? ` · IA ${mb(e.bytesIA)}` : ""}`;
    raiz.querySelector("#karaoke-liberar").disabled = !e.pistas;
    raiz.querySelector("#karaoke-quitar-ia").hidden = !e.bytesIA;
  };
  llamar("musica.Servicio.EspacioKaraoke").then(pintarEspacio).catch(() => {});
  raiz.querySelector("#karaoke-liberar").onclick = async (e) => {
    const b = e.currentTarget;
    const r = await llamar("musica.Servicio.BorrarPistasSinVoz").catch(() => null);
    confirmar(b, "Espacio liberado");
    pintarEspacio(r);
  };
  raiz.querySelector("#karaoke-quitar-ia").onclick = async (e) => {
    const b = e.currentTarget;
    const r = await llamar("musica.Servicio.BorrarIA").catch((err) => { confirmar(b, err?.message || "No se pudo"); return null; });
    if (r) confirmar(b, "IA quitada: se vuelve a descargar si la usas");
    pintarEspacio(r);
  };
}
