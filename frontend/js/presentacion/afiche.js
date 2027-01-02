// afiche.js: el afiche con que termina el recital, dibujado en un lienzo de 1080 × 1350 para guardarlo como PNG.
import { llamar } from "../go.js";
import { numero } from "../formato.js";
import { ANCHO, ALTO, ANIMACIONES, filaDe } from "../mascota/animaciones.js";
import { hojasDe } from "../mascota/hojas.js";

const TEJA = "#A74D39", CREMA = "#F4E5C5", TINTA = "#14110C", MOSTAZA = "#F0C15A";
const TITULO = "'Bricolage Grotesque'", TEXTO = "'IBM Plex Sans'";
const W = 1080, H = 1350, M = 76, CUADRO = 6; // CUADRO: el de la vuelta en que se le ve la cara

const imagen = (src) => new Promise((r) => { const i = new Image(); i.onload = () => r(i); i.onerror = () => r(null); i.src = src; });

// Escribe en una línea: si no cabe se achica, y si ni así, se corta con puntos.
function escribir(c, texto, x, y, ancho, { px, min = px, peso = 700, letra = TITULO, color = CREMA }) {
  c.fillStyle = color;
  let n = px;
  const poner = () => { c.font = `${peso} ${n}px ${letra}`; };
  for (poner(); n > min && c.measureText(texto).width > ancho; poner()) n -= 2;
  let t = texto;
  while (t.length > 1 && c.measureText(t).width > ancho) t = `${t.replace(/…$/, "").slice(0, -1).trimEnd()}…`;
  c.fillText(t, x, y);
}

// titulo: «Mi 2026». d: los datos de la presentación. Devuelve el lienzo.
export async function dibujarAfiche({ titulo, periodo, d, aspecto, baile }) {
  const cancion = d.canciones[0]?.veces > 1 ? d.canciones[0] : null, artistas = d.artistas.slice(0, 5);
  const tapa = cancion?.portada ? cancion : artistas.find((a) => a.portada) || {};
  const [foto, ...hojas] = await Promise.all([
    tapa.portada ? imagen(`/medios/portada/${tapa.portada}/600`) : null, ...hojasDe(aspecto).map(imagen),
    document.fonts.load(`700 40px ${TITULO}`), document.fonts.load(`600 40px ${TEXTO}`),
  ]);
  const lienzo = Object.assign(document.createElement("canvas"), { width: W, height: H }), c = lienzo.getContext("2d");
  c.fillStyle = TEJA;
  c.fillRect(0, 0, W, H);
  escribir(c, titulo, M - 4, 150, W - 2 * M, { px: 128, min: 70 });
  escribir(c, periodo, M, 204, W - 2 * M, { px: 32, peso: 600, letra: TEXTO, color: MOSTAZA });

  const lado = 520, arriba = 250;
  c.fillStyle = TINTA;
  c.fillRect(M + 20, arriba + 20, lado, lado);
  c.fillStyle = tapa.color || "#4C5E2B";
  c.fillRect(M, arriba, lado, lado);
  if (foto) { // al centro y sin deformar
    const k = Math.min(foto.width, foto.height);
    c.drawImage(foto, (foto.width - k) / 2, (foto.height - k) / 2, k, k, M, arriba, lado, lado);
  }
  // Las cifras, a la derecha de la carátula.
  const cifras = [[numero(Math.max(1, Math.round(d.segundos / 3600))), "horas"], [numero(d.distintas), "canciones"], [numero(d.dias), "días con música"]];
  cifras.forEach(([n, que], i) => {
    const x = M + lado + 64, y = arriba + 92 + i * 172;
    escribir(c, n, x, y, W - x - 40, { px: 112, min: 60 });
    escribir(c, que, x + 2, y + 42, W - x - 40, { px: 30, peso: 600, letra: TEXTO, color: MOSTAZA });
  });

  if (cancion) {
    escribir(c, cancion.titulo, M - 2, 888, W - 2 * M, { px: 84, min: 48 });
    escribir(c, `${cancion.artista} · ${numero(cancion.veces)} veces`, M, 936, W - 2 * M, { px: 32, peso: 600, letra: TEXTO, color: MOSTAZA });
  }
  artistas.forEach((a, i) => {
    const y = 1024 + i * 62;
    escribir(c, String(i + 1), M, y, 40, { px: 36, color: MOSTAZA });
    escribir(c, a.nombre, M + 48, y, 490, { px: 36, min: 26 });
  });

  // La mascota, con lo que tenga puesto.
  const p = 11, fila = ANIMACIONES[filaDe(aspecto.forma, baile, aspecto.cantos)][0];
  c.imageSmoothingEnabled = false;
  for (const h of hojas.slice(0, hojasDe(aspecto).length)) if (h) c.drawImage(h, CUADRO * ANCHO, fila * ALTO, ANCHO, ALTO, W - ANCHO * p - 16, H - ALTO * p, ANCHO * p, ALTO * p);
  return lienzo;
}

// El afiche como archivo PNG, para compartirlo o copiarlo.
export const archivoDe = (lienzo, nombre) => new Promise((si, no) => lienzo.toBlob((b) => (b ? si(new File([b], `${nombre}.png`, { type: "image/png" })) : no(new Error("sin imagen"))), "image/png"));

// Qué permite este equipo: el panel de compartir es de Windows y en Linux puede faltar.
export const sePuede = (archivo) => ({
  compartir: Boolean(navigator.canShare?.({ files: [archivo] })),
  copiar: Boolean(navigator.clipboard?.write && globalThis.ClipboardItem),
});

// Abre el panel de Windows. Cerrarlo sin elegir no es un error.
export const compartirAfiche = (archivo, titulo) => navigator.share({ files: [archivo], title: titulo }).catch((e) => { if (e.name !== "AbortError") throw e; });
export const copiarAfiche = (archivo) => navigator.clipboard.write([new ClipboardItem({ "image/png": archivo })]);

// Devuelve dónde quedó, o "" si Martin canceló.
export const guardarAfiche = (lienzo, nombre) => llamar("musica.Servicio.GuardarAfiche", nombre, lienzo.toDataURL("image/png").split(",")[1]);
