// estado.js: lo que saben todas las pantallas de la app.
export const estado = {
  conectado: false,     // el PC responde
  direccion: "",        // la del Remoto; vacía si nunca se conectó
  donde: "aqui",        // dónde suena la música: «aqui» o «pc»
  pesos: {},            // canciones guardadas en el teléfono: id → bytes
  descarga: { fila: [], total: 0, trabajando: false },
};
export const guardada = (id) => id in estado.pesos;
// Sin el PC solo se puede tocar lo guardado.
export const sePuedeTocar = (c) => estado.conectado || guardada(c.id);

export const aparato = /iPhone/.test(navigator.userAgent) ? "iPhone" : "iPad";
