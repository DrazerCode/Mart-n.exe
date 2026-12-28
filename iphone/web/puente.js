// puente.js: habla con la parte en Swift (iphone/app/Puente.swift).
const swift = window.webkit?.messageHandlers?.martin;
const oyentes = {};

export const pedir = (accion, datos = {}) => (swift
  ? swift.postMessage({ accion, ...datos }).catch((e) => { throw new Error(e.message || String(e)); })
  : Promise.reject(new Error("Solo funciona en el iPhone")));

export const alAvisar = (nombre, hacer) => { oyentes[nombre] = hacer; };
window.recibirAviso = (nombre, datos) => oyentes[nombre]?.(datos);

// Muestras de audio: Swift las manda como texto base64 y aquí vuelven a ser números.
export function leerMuestras(texto) {
  const bytes = Uint8Array.from(atob(texto), (c) => c.charCodeAt(0));
  return new Float32Array(bytes.buffer);
}

// Las pantallas del Remoto usan fetch. Las lecturas las responde Servidor.swift; los POST pasan
// por el puente, porque iOS no le entrega su contenido a Servidor.swift.
const fetchNormal = window.fetch.bind(window);
window.fetch = async (ruta, opciones) => {
  if (opciones?.method !== "POST") return fetchNormal(ruta, opciones);
  return new Response(await pedir("mandar", { ruta, cuerpo: opciones.body }));
};
