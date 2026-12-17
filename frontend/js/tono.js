// tono.js: el color de la portada que suena tiñe la barra de reproducción (y, si se
// elige en Ajustes, toda la app). El mostaza de la identidad no cambia: el tono solo
// se usa en fondos y brillos.
//
// El color promedio que guarda Go suele salir apagado (mezcla todo: un disco rojo con
// negro da un marrón). Aquí se busca el color VIVO de la portada: se reduce la imagen a
// 40×40, se agrupan los píxeles por matiz (12 grupos) y gana el grupo con más color
// (cuenta más un píxel saturado que uno gris). Tarda ~1 ms y se recuerda por portada.

export const ALCANCES = { barra: "Solo la barra", app: "Toda la app", no: "Apagado" };
export const alcanceGuardado = () => localStorage.getItem("tono") || "barra";

export function aplicarAlcance(alcance = alcanceGuardado()) {
  localStorage.setItem("tono", alcance);
  document.documentElement.dataset.tono = alcance;
}

const recordados = new Map();

// Devuelve el tono (#rrggbb) de una canción: {portada, color}.
// `base`: dónde están las portadas (la página del teléfono las pide por otra ruta).
export async function tonoDe(c, base = "/medios/portada/") {
  if (!c) return null;
  if (!c.portada) return c.color ? avivar(hexARgb(c.color)) : null;
  if (recordados.has(c.portada)) return recordados.get(c.portada);
  let tono = null;
  try {
    tono = await desdeImagen(`${base}${c.portada}/300`);
  } catch { /* sin imagen: se usa el promedio */ }
  tono ??= c.color ? avivar(hexARgb(c.color)) : null;
  recordados.set(c.portada, tono);
  return tono;
}

async function desdeImagen(url) {
  const img = new Image();
  img.src = url;
  await img.decode();
  const lado = 40;
  const lienzo = document.createElement("canvas");
  lienzo.width = lienzo.height = lado;
  const ctx = lienzo.getContext("2d", { willReadFrequently: true });
  ctx.drawImage(img, 0, 0, lado, lado);
  return elegirTono(ctx.getImageData(0, 0, lado, lado).data);
}

// Exportada para las pruebas: recibe píxeles RGBA y devuelve el tono.
export function elegirTono(pixeles) {
  const grupos = Array.from({ length: 12 }, () => ({ peso: 0, r: 0, g: 0, b: 0 }));
  let total = { peso: 0, r: 0, g: 0, b: 0 };
  for (let i = 0; i < pixeles.length; i += 4) {
    const r = pixeles[i], g = pixeles[i + 1], b = pixeles[i + 2];
    const [h, s, l] = rgbAHsl(r, g, b);
    total.peso++; total.r += r; total.g += g; total.b += b;
    if (l < 0.12 || l > 0.92 || s < 0.15) continue; // negros, blancos y grises no deciden
    const peso = s * s * (1 - Math.abs(l - 0.5)); // más saturado y de luz media = más peso
    const grupo = grupos[Math.floor(h * 12) % 12];
    grupo.peso += peso; grupo.r += r * peso; grupo.g += g * peso; grupo.b += b * peso;
  }
  const mejor = grupos.reduce((a, b) => (b.peso > a.peso ? b : a));
  // Portada casi sin color (blanco y negro): el promedio, sin forzar un matiz.
  if (mejor.peso < total.peso * 0.02) {
    return rgbAHex(total.r / total.peso, total.g / total.peso, total.b / total.peso);
  }
  return avivar([mejor.r / mejor.peso, mejor.g / mejor.peso, mejor.b / mejor.peso]);
}

// Acentúa un color: más saturado y con una luz que se vea en claro y en oscuro.
function avivar([r, g, b]) {
  const [h, s, l] = rgbAHsl(r, g, b);
  if (s < 0.08) return rgbAHex(r, g, b); // gris: se queda gris
  return rgbAHex(...hslARgb(h, Math.max(s, 0.6), Math.min(Math.max(l, 0.4), 0.58)));
}

// ---------- Conversión de colores ----------
const hexARgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const rgbAHex = (r, g, b) => "#" + [r, g, b].map((x) => Math.round(x).toString(16).padStart(2, "0")).join("");

function rgbAHsl(r, g, b) {
  r /= 255; g /= 255; b /= 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b), l = (max + min) / 2;
  if (max === min) return [0, 0, l];
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  const h = max === r ? (g - b) / d + (g < b ? 6 : 0) : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [h / 6, s, l];
}

function hslARgb(h, s, l) {
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s, p = 2 * l - q;
  const canal = (t) => {
    t = (t + 1) % 1;
    if (t < 1 / 6) return p + (q - p) * 6 * t;
    if (t < 1 / 2) return q;
    if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
    return p;
  };
  return [canal(h + 1 / 3), canal(h), canal(h - 1 / 3)].map((x) => x * 255);
}
