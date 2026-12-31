// Panel «Carpetas de juegos» (dentro de Ajustes): sus carpetas y dónde está RetroArch.
import { llamar } from "../go.js";
import { cuantos, texto } from "../formato.js";
import { consolasDe, nombreConsola } from "../videojuegos/catalogo.js";

export function panelJuegos() {
  return `
    <div class="panel" id="juegos">
      <div class="fila-ajuste">
        <strong>Carpetas de juegos</strong>
        <div class="botones">
          <button class="boton" id="juegos-leer">Volver a leer</button>
          <button class="boton principal" id="juegos-agregar">Agregar carpeta</button>
        </div>
      </div>
      <ul class="lista-carpetas" id="juegos-lista"></ul>
      <div class="fila-ajuste">
        <span>RetroArch <span class="apagado" id="retroarch-estado"></span></span>
        <button class="boton" id="retroarch-elegir">Elegir programa</button>
      </div>
      <div class="estado" id="juegos-estado"></div>
    </div>`;
}

export function activarJuegos(raiz) {
  const $ = (id) => raiz.querySelector("#" + id);
  let salio = false;

  // Solo importan los núcleos de las consolas que tienen juegos.
  const pintarRetroArch = async (emuladores) => {
    const ids = consolasDe(await llamar("videojuegos.Servicio.Juegos").catch(() => []));
    if (salio || !emuladores) return;
    const lista = Object.values(emuladores), faltan = ids.filter((id) => emuladores[id]?.falta === "nucleo");
    $("retroarch-estado").textContent = lista[0]?.falta === "retroarch" ? "· no está"
      : faltan.length ? `· le falta ${faltan.map((id) => `${emuladores[id].sugerido} (${nombreConsola(id)})`).join(", ")}` : "· listo";
    $("retroarch-estado").title = lista[0]?.ruta || "";
  };
  async function dibujar() {
    const carpetas = await llamar("videojuegos.Servicio.Carpetas").catch(() => []);
    if (salio) return;
    $("juegos-lista").innerHTML = carpetas.map((c) => `
      <li>
        <span class="punto-estado ${c.conectada ? "conectada" : ""}"></span>
        <div class="carpeta-datos">
          <div class="carpeta-ruta">${texto(c.ruta)}</div>
          <div class="carpeta-detalle">${c.conectada ? "" : "Sin conexión · "}${cuantos(c.juegos, "juego", "juegos")}</div>
        </div>
        <button class="boton" data-quitar-juegos="${c.id}">Quitar</button>
      </li>`).join("");
    // Sin preguntar: no se pierde nada, lo jugado vuelve al agregarla de nuevo.
    raiz.querySelectorAll("[data-quitar-juegos]").forEach((b) => {
      b.onclick = () => trabajar(async () => { await llamar("videojuegos.Servicio.QuitarCarpeta", Number(b.dataset.quitarJuegos)); return ""; });
    });
  }
  async function trabajar(tarea) {
    const botones = raiz.querySelectorAll("#juegos button");
    botones.forEach((b) => (b.disabled = true));
    let estado;
    try { estado = await tarea(); } catch (e) { estado = e?.message || String(e); }
    if (salio) return;
    botones.forEach((b) => (b.disabled = false));
    $("juegos-estado").textContent = estado;
    dibujar();
    mirarRetroArch();
  }
  $("juegos-agregar").onclick = () => trabajar(async () => { await llamar("videojuegos.Servicio.AgregarCarpeta"); return ""; });
  $("juegos-leer").onclick = () => trabajar(async () => {
    const n = await llamar("videojuegos.Servicio.Leer");
    return n ? cuantos(n, "cambio", "cambios") : "Sin cambios";
  });
  $("retroarch-elegir").onclick = () => trabajar(async () => { await llamar("videojuegos.Servicio.ElegirRetroArch"); return ""; });

  const mirarRetroArch = () => llamar("videojuegos.Servicio.Emuladores").then(pintarRetroArch).catch(() => {});
  dibujar();
  mirarRetroArch();
  return () => { salio = true; };
}
