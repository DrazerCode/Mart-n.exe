// flujo.js: al girar el teléfono, la colección pasa a Cover Flow a pantalla completa (el mismo del
// escritorio, js/coleccion/cover-flow.js). Tocar el disco del centro lo hace sonar.
import { crearCoverFlow } from "./js/coleccion/cover-flow.js";
import { ordenar } from "./js/coleccion/ordenes.js";
import { estado, sePuedeTocar } from "./estado.js";
import { $, app, avisar, leer, leerDisco, tocar } from "./remoto/comun.js";
import { discosDeLaColeccion } from "./remoto/coleccion.js";

export function iniciarFlujo(sePuede) {
  // Solo teléfonos: un iPad acostado es más alto que esto.
  const acostado = matchMedia("(orientation: landscape) and (max-height: 500px)");
  let flujo = null;

  async function cambiar() {
    const mostrar = acostado.matches && sePuede();
    $("flujo").hidden = !mostrar;
    document.body.classList.toggle("con-flujo", mostrar);
    if (!mostrar) return;
    let discos = [];
    try {
      discos = await discosDeLaColeccion();
      if (!estado.conectado) {
        const conMusica = new Set((await leer("canciones")).filter(sePuedeTocar).map((c) => c.discoId));
        discos = discos.filter((d) => conMusica.has(d.id));
      }
    } catch { /* sin colección todavía */ }
    flujo ??= crearCoverFlow($("flujo-escenario"), {
      alCambiar: (d) => {
        $("flujo-titulo").textContent = d.titulo || "Sin título";
        $("flujo-datos").textContent = [d.artista, d.anio].filter(Boolean).join(" · ");
      },
      alPulsarCentro: async (d) => {
        try {
          const cs = await leerDisco(d);
          tocar(cs, { inicio: cs[0]?.id, alAzar: false });
        } catch { avisar("No se pudo leer el disco"); }
      },
    });
    if (!discos.length) $("flujo-titulo").textContent = $("flujo-datos").textContent = "";
    flujo.poner(ordenar(discos, localStorage.getItem("remoto.orden") || "artista"), app.est?.cancion?.discoId ?? flujo.actual?.id);
  }
  acostado.addEventListener("change", cambiar);
  cambiar();
}
