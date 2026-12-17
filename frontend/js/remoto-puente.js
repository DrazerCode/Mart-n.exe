// remoto-puente.js: une el reproductor de la app con los teléfonos conectados (v0.5 Remoto).
//
// - Publica el estado (lo que suena, tiempo, volumen, cola, salida) para la página del
//   teléfono (internal/remoto). Solo mientras haya alguien mirando: Go responde si hay
//   teléfonos conectados; si no hay, se deja de mandar hasta que llegue uno («hola»).
// - Ejecuta las órdenes que llegan del teléfono como si fueran clics en la app.
import { reproductor } from "./motor-audio/reproductor.js";
import { sonido } from "./motor-audio/sonido.js";
import { llamar, escuchar } from "./go.js";

const MAX_COLA = 40; // canciones que se mandan de la cola (las siguientes)

let mirando = false;
let reloj = null;

const resumen = (c) => c && {
  id: c.id, titulo: c.titulo, artista: c.artista, disco: c.disco, portada: c.portada || "", duracionMs: c.duracionMs || 0,
};

function estado() {
  const lista = reproductor.cola.lista();
  const pos = reproductor.cola.pos;
  return {
    cancion: resumen(reproductor.actual),
    sonando: reproductor.sonando,
    actual: reproductor.motor.actual,
    total: reproductor.motor.total,
    volumen: reproductor.volumen,
    aleatorio: reproductor.aleatorio,
    repetir: reproductor.repetir,
    salida: sonido.parlante?.nombre || sonido.nombreSalida || "Este PC",
    pos,
    cola: lista.slice(pos + 1, pos + 1 + MAX_COLA).map(resumen),
    hora: Date.now(),
  };
}

async function publicar() {
  clearTimeout(reloj);
  reloj = null;
  try {
    mirando = await llamar("musica.Servicio.PublicarRemoto", estado());
  } catch {
    mirando = false;
  }
}

// Varios cambios seguidos (cola + estado + tiempo) se mandan juntos.
function pronto() {
  if (!reloj) reloj = setTimeout(publicar, 60);
}

for (const ev of ["cambio", "estado"]) reproductor.addEventListener(ev, () => mirando && pronto());
sonido.addEventListener("cambio", () => mirando && pronto());
// El tiempo avanza: una vez por segundo basta (el teléfono interpola entre medio).
setInterval(() => { if (mirando && reproductor.sonando) pronto(); }, 1000);

const ORDENES = {
  hola: () => {},
  alternar: () => reproductor.alternar(),
  siguiente: () => reproductor.siguiente(),
  anterior: () => reproductor.anterior(),
  volumen: (v) => reproductor.ponerVolumen(Number(v)),
  buscar: (v) => reproductor.buscar(Number(v)),
  irA: (v) => reproductor.irA(reproductor.cola.pos + 1 + Number(v)), // v = índice en la cola mandada
  aleatorio: () => reproductor.alternarAleatorio(),
  repetir: () => reproductor.cambiarRepetir(),
};

escuchar("musica:remoto", (o) => {
  const hacer = ORDENES[o?.accion];
  if (!hacer) return;
  hacer(o.valor);
  mirando = true; // alguien está usando el teléfono
  pronto();
});
