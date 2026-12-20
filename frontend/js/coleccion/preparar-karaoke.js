// Opción de menú «Preparar para karaoke» (modo fiesta, 0.6.6): separa la voz de
// antemano, en segundo plano, de una canción, un disco o una lista.
import { iconos } from "../iconos.js";
import { confirmar } from "../aviso.js";
import { prepararParaKaraoke } from "../separar-voz.js";

// opcionKaraoke: item para menuContextual. canciones: lista o función (async) que la da.
export function opcionKaraoke(canciones, nombre, boton = null) {
  return {
    texto: "Preparar para karaoke", icono: iconos.microfono,
    accion: async () => {
      const lista = typeof canciones === "function" ? await canciones() : canciones;
      const n = await prepararParaKaraoke((lista || []).map((c) => c.id));
      confirmar(boton, n ? `${nombre}: quitando la voz en segundo plano` : `${nombre} ya está lista para cantar`);
    },
  };
}
