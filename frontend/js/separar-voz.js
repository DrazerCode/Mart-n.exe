// separar-voz.js: quitar la voz con IA para el karaoke (0.6.5).
//
// 1. La primera vez, Go descarga la IA (ONNX Runtime Web + modelo HTDemucs, ~215 MB).
// 2. Se decodifica la canción a 44,1 kHz y el trabajador (separar-voz-trabajo.js)
//    calcula la voz con la tarjeta de video (WebGPU) y la resta del original.
// 3. La pista sin voz se guarda en Go (/medios/sinvoz/<id>, FLAC): la próxima vez
//    está al tiro.
// Va una canción a la vez; si se pide otra mientras tanto, se hace después.
// «Preparar» (modo fiesta, clic derecho › Preparar para karaoke) pone canciones al
// final de la fila; lo que se pide para cantar ahora siempre pasa adelante.
import { llamar, escuchar } from "./go.js";

let trabajador = null;
let enCurso = null;           // { id, promesa }
const esperando = new Map();  // id → { resolver, rechazar }
const oyentes = new Set();    // funciones (estado) para mostrar el avance
let estado = { fase: "libre" };

function avisar(e) {
  estado = e;
  for (const f of oyentes) f(e);
}

// seguirSeparacion: recibe cada cambio de estado ({ fase, id, avance, … }). Devuelve cómo dejar de escuchar.
export function seguirSeparacion(f) {
  oyentes.add(f);
  f(estado);
  return () => oyentes.delete(f);
}

export const tieneSinVoz = (id) => llamar("musica.Servicio.TieneSinVoz", id).catch(() => false);
export const urlSinVoz = (id) => `/medios/sinvoz/${id}`;

// La IA descargada: si falta, se pide a Go y se espera mostrando el avance.
async function iaLista() {
  let e = await llamar("musica.Servicio.EstadoSeparador");
  if (e.listo) return;
  return new Promise((resolver, rechazar) => {
    let dejar = null;
    const ver = (x) => {
      if (x.listo) { dejar?.(); return resolver(); }
      if (x.problema && !x.descargando) { dejar?.(); return rechazar(new Error(x.problema)); }
      avisar({ fase: "descargando", avance: x.total ? x.hecho / x.total : 0 });
    };
    dejar = escuchar("musica:separador", ver);
    llamar("musica.Servicio.PrepararSeparador").then(ver).catch(rechazar);
  });
}

async function decodificar(id) {
  const datos = await (await fetch(`/medios/audio/${id}`)).arrayBuffer();
  const ctx = new OfflineAudioContext(2, 1, 44100); // decodeAudioData lo deja a 44,1 kHz
  const audio = await ctx.decodeAudioData(datos);
  const izq = audio.getChannelData(0).slice();
  const der = audio.numberOfChannels > 1 ? audio.getChannelData(1).slice() : izq.slice();
  return { izq, der };
}

function nuevoTrabajador() {
  const t = new Worker(new URL("./separar-voz-trabajo.js", import.meta.url), { type: "module" });
  t.onmessage = async ({ data }) => {
    const id = enCurso?.id;
    if (data.tipo === "cargando") avisar({ fase: "cargando", id });
    else if (data.tipo === "avance") avisar({ fase: "separando", id, avance: data.avance, gpu: data.gpu ?? estado.gpu });
    else if (data.tipo === "listo") {
      avisar({ fase: "guardando", id });
      try {
        const r = await fetch(urlSinVoz(data.id), { method: "POST", body: data.pcm.buffer });
        if (!r.ok) throw new Error(await r.text());
        terminar(data.id, null);
      } catch (e) {
        terminar(data.id, e);
      }
    } else if (data.tipo === "error") terminar(data.id, new Error(data.mensaje));
  };
  t.onerror = (e) => terminar(enCurso?.id, new Error(e.message || "La IA no pudo correr"));
  return t;
}

function terminar(id, error) {
  const w = esperando.get(id);
  esperando.delete(id);
  enCurso = null;
  avisar(error ? { fase: "error", id, mensaje: error.message } : { fase: "lista", id });
  if (error) w?.rechazar(error);
  else w?.resolver();
  siguiente();
}

// La IA cargada ocupa más de 1 GB de memoria (modelo + cálculo). Cuando la fila queda
// vacía se espera un poco (por si llega otra canción) y se cierra el trabajador.
export const ESPERA_CIERRE = 20_000;
let cierre = 0;
function cerrarSiQuieto() {
  clearTimeout(cierre);
  cierre = setTimeout(() => {
    if (enCurso || cola.length || !trabajador) return;
    trabajador.terminate();
    trabajador = null;
  }, ESPERA_CIERRE);
}

let cola = [];
function siguiente() {
  if (enCurso) return;
  if (!cola.length) return cerrarSiQuieto();
  clearTimeout(cierre);
  const id = cola.shift();
  enCurso = { id };
  (async () => {
    try {
      await iaLista();
      avisar({ fase: "leyendo", id });
      const { izq, der } = await decodificar(id);
      trabajador ??= nuevoTrabajador();
      trabajador.postMessage({ id, izq, der }, [izq.buffer, der.buffer]);
    } catch (e) {
      terminar(id, e);
    }
  })();
}

// separarVoz: promesa que se cumple cuando la canción ya tiene su pista sin voz.
export async function separarVoz(id) {
  if (await tieneSinVoz(id)) return;
  if (!esperando.has(id)) {
    let w;
    const p = new Promise((resolver, rechazar) => { w = { resolver, rechazar }; });
    w.promesa = p;
    esperando.set(id, w);
    cola = cola.filter((x) => x !== id);
    cola.unshift(id); // la que se pidió último va primero
    siguiente();
  }
  return esperando.get(id).promesa;
}

// prepararParaKaraoke: deja canciones separadas de antemano (al final de la fila).
// Devuelve cuántas quedaron en la fila (las que ya estaban listas no cuentan).
export async function prepararParaKaraoke(ids) {
  let n = 0;
  for (const id of ids) {
    if (esperando.has(id) || enCurso?.id === id) { n++; continue; }
    if (await tieneSinVoz(id)) continue;
    let w;
    const p = new Promise((resolver, rechazar) => { w = { resolver, rechazar }; });
    p.catch(() => {}); // si falla una, la fila sigue
    w.promesa = p;
    esperando.set(id, w);
    cola.push(id);
    n++;
  }
  avisarFila();
  siguiente();
  return n;
}

// enFila: cuántas canciones faltan por separar (la que va + las que esperan).
export const enFila = () => cola.length + (enCurso ? 1 : 0);

function avisarFila() {
  for (const f of oyentes) f(estado);
}

