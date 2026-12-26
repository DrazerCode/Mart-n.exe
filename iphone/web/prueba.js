// prueba.js: etapa 1 de la app de iPhone. Comprueba, en el teléfono de Martin y dentro de BloomBox,
// lo que la app va a necesitar: hablar con el PC, guardar música, tocarla con la pantalla
// bloqueada y escuchar el micrófono.
import { alAvisar, leerMuestras, pedir } from "./puente.js";
import { centrar, detectarTono, muestrasNecesarias, Suavizador, volumen } from "./js/ensayo/deteccion.js";
import { centsHasta, midiDeFrecuencia, nombreCompleto } from "./js/ensayo/afinaciones.js";

const $ = (id) => document.getElementById(id);
const resultado = {}; // lo que copia «Copiar resultado»

function marcar(id, bien, detalle = "") {
  $(`m-${id}`).dataset.ok = bien ? "si" : "no";
  resultado[id] = `${bien ? "sí" : "NO"}${detalle && ` (${detalle})`}`;
}
function decir(id, texto, mal = false) {
  $(`t-${id}`).textContent = texto;
  $(`t-${id}`).classList.toggle("mal", mal);
}

// ---------- PC ----------
async function conectar(direccion) {
  decir("pc", "Conectando…");
  try {
    $("direccion").value = await pedir("conectar", { direccion });
    const canciones = JSON.parse(await pedir("leer", { ruta: "leer/canciones" })) || [];
    marcar("pc", true, `${canciones.length} canciones`);
    decir("pc", `${canciones.length.toLocaleString("es-CL")} canciones en tu Colección`);
    mostrar(canciones.sort((a, b) => b.escuchas - a.escuchas).slice(0, 5));
  } catch (e) {
    marcar("pc", false, e.message);
    decir("pc", e.message, true);
  }
}
$("form").onsubmit = (e) => { e.preventDefault(); $("direccion").blur(); conectar($("direccion").value); };
$("qr").onclick = async () => {
  try {
    const texto = await pedir("leerQR");
    if (texto) conectar(texto);
  } catch (e) { decir("pc", e.message, true); }
};

// ---------- Música ----------
function mostrar(canciones) {
  $("canciones").replaceChildren(...canciones.map((c) => {
    const boton = document.createElement("button");
    const titulo = document.createElement("b");
    const artista = document.createElement("span");
    titulo.textContent = c.titulo;
    artista.textContent = c.artista;
    boton.append(titulo, artista);
    boton.onclick = () => guardarYTocar(c, boton);
    return boton;
  }));
}

async function guardarYTocar({ id, titulo, artista, disco = "", portada = "" }, boton) {
  const cancion = { id, titulo, artista, disco, portada };
  let paso = "guardar";
  boton.disabled = true;
  decir("musica", "Guardando…");
  try {
    cerrarMicrofono();
    const { bytes } = await pedir("guardar", cancion);
    marcar("guardar", true, `${(bytes / 1e6).toFixed(1)} MB`);
    paso = "tocar";
    await pedir("tocar", cancion);
    marcar("tocar", true);
    decir("musica", titulo);
  } catch (e) {
    marcar(paso, false, e.message);
    decir("musica", e.message, true);
  }
  boton.disabled = false;
}
$("alternar").onclick = () => { cerrarMicrofono(); pedir("alternar"); };

alAvisar("musica", ({ sonando, mandos, segundosFuera }) => {
  $("alternar").hidden = false;
  $("alternar").textContent = sonando ? "Pausar" : "Reproducir";
  if (mandos) marcar("mandos", true);
  // Menos de 3 segundos fuera no prueba nada.
  if (segundosFuera >= 3) marcar("bloqueo", true, `${Math.round(segundosFuera)} s`);
  else if (segundosFuera < 0.5) marcar("bloqueo", false, "se detuvo");
});

// ---------- Micrófono ----------
const RANGO = { fmin: 38, fmax: 1000 }; // del bajo a la primera cuerda de la guitarra
const suave = new Suavizador();
let tasa = 0; // 0 = cerrado
let ventana = new Float32Array(0);

function cerrarMicrofono() {
  if (!tasa) return;
  tasa = 0;
  pedir("cerrarMicrofono");
  $("mic").textContent = "Abrir micrófono";
  $("nivel").style.transform = "";
}

$("mic").onclick = async () => {
  if (tasa) return cerrarMicrofono();
  decir("mic", "");
  try {
    ({ tasa } = await pedir("abrirMicrofono"));
    ventana = new Float32Array(muestrasNecesarias(RANGO.fmin, tasa));
    suave.vaciar();
    $("mic").textContent = "Cerrar micrófono";
  } catch (e) {
    marcar("mic", false, e.message);
    decir("mic", e.message, true);
  }
};

alAvisar("sonido", ({ muestras }) => {
  if (!tasa) return;
  // La ventana guarda lo último que se escuchó: entra lo nuevo por el final y sale lo viejo.
  const nuevas = leerMuestras(muestras).slice(-ventana.length);
  ventana.copyWithin(0, nuevas.length);
  ventana.set(nuevas, ventana.length - nuevas.length);
  const x = ventana.slice();
  centrar(x);
  $("nivel").style.transform = `scaleX(${Math.min(1, Math.sqrt(volumen(x)) * 2)})`;
  const tono = detectarTono(x, tasa, RANGO);
  if (!tono) return;
  const hz = suave.agregar(tono.hz);
  const midi = Math.round(midiDeFrecuencia(hz));
  const cents = Math.round(centsHasta(hz, midi));
  $("nota").textContent = nombreCompleto(midi);
  $("hz").textContent = `${hz.toFixed(1).replace(".", ",")} Hz · ${cents > 0 ? "+" : ""}${cents} cents`;
  marcar("mic", true, `${nombreCompleto(midi)}, ${tasa} Hz`);
});

// ---------- Resultado ----------
const PRUEBAS = { pc: "PC", guardar: "Guardar", tocar: "Suena", bloqueo: "Pantalla bloqueada", mandos: "Botones bloqueada", mic: "Micrófono" };
$("copiar").onclick = async () => {
  await pedir("copiar", { texto: Object.entries(PRUEBAS).map(([id, n]) => `${n}: ${resultado[id] || "sin probar"}`).join("\n") });
  $("copiar").textContent = "Copiado";
  setTimeout(() => { $("copiar").textContent = "Copiar resultado"; }, 1500);
};

pedir("direccion").then((d) => { if (d) { $("direccion").value = d; conectar(d); } }).catch(() => {});
