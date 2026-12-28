// simulador.js: hace de Puente.swift en el navegador (ver simulador.py).
{
  const opciones = new URLSearchParams(location.search);
  const conectado = opciones.get("pc") !== "no" && !opciones.has("vacia");
  const pesos = opciones.has("vacia") ? {} : { 101: 6e6, 102: 7e6, 103: 5e6, 201: 8e6, 202: 9e6 };
  const avisar = (nombre, datos) => setTimeout(() => window.recibirAviso(nombre, datos), 30);
  const pedidos = window.pedidosDelSimulador = []; // para mirar en la consola qué se pidió

  let lista = [], pos = 0, sonando = false, segundo = 0, hora = Date.now(), aleatorio = false, repetir = "no", reservas = 0;
  const ahora = () => segundo + (sonando ? (Date.now() - hora) / 1000 : 0);
  const musica = () => ({ cancion: lista[pos], sonando, actual: ahora(), total: (lista[pos]?.duracionMs || 0) / 1000, cola: lista.slice(pos + 1, pos + 41), aleatorio, repetir, reservas });
  const poner = (t, si = sonando) => { segundo = t; hora = Date.now(); sonando = si; };

  let fila = [], total = 0;
  const guardadas = () => ({ pesos: { ...pesos }, fila: fila.map((c) => c.id), total, trabajando: fila.length > 0 });
  setInterval(() => {
    const c = fila.shift();
    if (!c) return;
    pesos[c.id] = 6e6;
    avisar("guardadas", guardadas());
  }, 400);

  const ACCIONES = {
    inicio: () => ({ direccion: opciones.has("vacia") ? "" : "http://192.0.2.1:47810/prueba/", conectado, guardadas: guardadas(), biblioteca: { permiso: "si", total: 12, iguales: [301, 302, 303] }, musica: musica() }),
    mandar: () => "null",
    problema: () => "Se agotó el tiempo de espera.",
    abrirMicrofono: () => { throw new Error("Sin micrófono en el simulador"); },
    conectar: () => { throw new Error("El PC no responde"); },
    reproducir: (p) => { lista = p.canciones; pos = p.inicio; reservas = 0; aleatorio = p.alAzar ?? aleatorio; poner(p.desde || 0, true); },
    aContinuacion: (p) => lista.splice(pos + 1, 0, ...p.canciones),
    alFinal: (p) => lista.push(...p.canciones),
    reservar: () => { reservas++; },
    alternar: () => poner(ahora(), !sonando),
    pausar: () => poner(ahora(), false),
    siguiente: () => { pos = Math.min(pos + 1, lista.length - 1); poner(0); },
    anterior: () => { pos = Math.max(pos - 1, 0); poner(0); },
    irA: (p) => { pos += 1 + p.valor; poner(0); },
    buscar: (p) => poner(p.valor),
    adelantar: (p) => poner(Math.max(0, ahora() + p.valor)),
    aleatorio: () => { aleatorio = !aleatorio; },
    repetir: () => { repetir = { no: "todas", todas: "una", una: "no" }[repetir]; },
    guardar: (p) => { if (!fila.length) total = 0; fila.push(...p.canciones); total += p.canciones.length; },
    quitar: (p) => p.ids.forEach((id) => { delete pesos[id]; fila = fila.filter((c) => c.id !== id); }),
  };
  window.webkit = { messageHandlers: { martin: { postMessage: async (p) => {
    pedidos.push(p);
    const r = ACCIONES[p.accion]?.(p);
    if (["guardar", "quitar"].includes(p.accion)) avisar("guardadas", guardadas());
    else if (!["inicio", "mandar", "problema", "permisoBiblioteca", "abrirMicrofono", "conectar"].includes(p.accion)) avisar("musica", musica());
    return structuredClone(r ?? null);
  } } } };
}
