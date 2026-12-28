// estado.js: lo que saben todas las pantallas de la app.
export const estado = {
  conectado: false,     // el PC responde
  direccion: "",        // la del Remoto; vacía si nunca se conectó
  donde: "aqui",        // dónde suena la música: «aqui» o «pc»
  pesos: {},            // canciones guardadas en el teléfono: id → bytes
  biblioteca: { permiso: "", total: 0, iguales: new Set() }, // la música que ya estaba en el aparato (Biblioteca.swift)
  descarga: { fila: [], total: 0, trabajando: false },
};
// Bajada por la app, o que ya estaba en el aparato (las que solo están ahí tienen id negativo).
export const bajada = (id) => id in estado.pesos;
export const yaEstaba = (id) => id < 0 || estado.biblioteca.iguales.has(Number(id));
export const guardada = (id) => bajada(id) || yaEstaba(id);
// Sin el PC solo se puede tocar lo que está en el aparato.
export const sePuedeTocar = (c) => estado.conectado || guardada(c.id);

export const aparato = /iPhone/.test(navigator.userAgent) ? "iPhone" : "iPad";
