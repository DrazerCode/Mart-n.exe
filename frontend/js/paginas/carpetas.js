// Panel "Carpetas de música" (dentro de Ajustes): agregar, quitar y volver a leer.
import { llamar, escuchar } from "../go.js";
import { preguntar } from "../aviso.js";
import { numero, cuantos, segundos, hace, texto } from "../formato.js";

export function panelCarpetas() {
  return `
    <div class="panel" id="carpetas">
      <div class="fila-ajuste">
        <strong>Carpetas de música</strong>
        <div class="botones">
          <button class="boton" id="releer">Volver a leer</button>
          <button class="boton principal" id="agregar">Agregar carpeta</button>
        </div>
      </div>
      <ul class="lista-carpetas" id="lista-carpetas"></ul>
      <div class="estado" id="estado-lectura"></div>
    </div>`;
}

export function activarCarpetas(raiz) {
  const estado = raiz.querySelector("#estado-lectura");
  let salio = false; // ya se pasó a otra página: lo que llegue tarde de Go no se dibuja
  const ocupado = (si) => raiz.querySelectorAll("#carpetas button").forEach((b) => (b.disabled = si));

  async function dibujar() {
    const carpetas = (await llamar("musica.Servicio.Carpetas")) || [];
    if (salio) return;
    raiz.querySelector("#lista-carpetas").innerHTML = carpetas
      .map(
        (c) => `
        <li>
          <span class="punto-estado ${c.conectada ? "conectada" : ""}"></span>
          <div class="carpeta-datos">
            <div class="carpeta-ruta">${texto(c.ruta)}</div>
            <div class="carpeta-detalle">${c.conectada ? "" : "Sin conexión · "}${cuantos(c.canciones, "canción", "canciones")} · leída ${hace(c.ultimaLectura)}</div>
          </div>
          <button class="boton" data-quitar="${c.id}">Quitar</button>
        </li>`
      )
      .join("");
    raiz.querySelectorAll("[data-quitar]").forEach((b) => {
      b.onclick = async () => {
        const c = carpetas.find((x) => x.id === Number(b.dataset.quitar));
        if (c.canciones && !(await preguntar({
          titulo: "¿Quitar esta carpeta?",
          texto: `${c.canciones === 1 ? "Su canción sale" : `Sus ${numero(c.canciones)} canciones salen`} de la Colección y de tus listas, y se pierden sus escuchas, estrellas y marcas. Los archivos no se tocan.`,
          boton: "Quitar", peligro: true,
        }))) return;
        await llamar("musica.Servicio.QuitarCarpeta", Number(b.dataset.quitar));
        dibujar();
      };
    });
  }

  async function trabajar(promesa) {
    ocupado(true);
    try {
      const r = await promesa;
      if (r && r.segundos !== undefined) {
        const cambios = r.nuevas + r.actualizadas + r.borradas;
        estado.textContent = cambios
          ? `${numero(r.nuevas)} nuevas · ${numero(r.actualizadas)} actualizadas · ${numero(r.borradas)} quitadas · ${segundos(r.segundos)}`
          : `Sin cambios · ${segundos(r.segundos)}`;
      } else {
        estado.textContent = "";
      }
    } catch (e) {
      estado.textContent = String(e?.message || e);
    }
    ocupado(false);
    dibujar();
  }

  raiz.querySelector("#agregar").onclick = () => trabajar(llamar("musica.Servicio.AgregarCarpeta"));
  raiz.querySelector("#releer").onclick = () => trabajar(llamar("musica.Servicio.Releer"));

  const fuera = escuchar("musica:progreso", (p) => {
    if (p.total > 0) estado.textContent = `Leyendo ${numero(p.leidos)} de ${numero(p.total)}…`;
  });
  const fuera2 = escuchar("musica:cambio", () => dibujar());
  dibujar();
  return () => { salio = true; fuera(); fuera2(); }; // al salir de la página, dejar de escuchar
}
