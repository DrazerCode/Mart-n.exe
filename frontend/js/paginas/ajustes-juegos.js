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
      <div class="fila-ajuste">
        <span>RetroAchievements <span class="apagado" id="ra-estado"></span></span>
        <div class="botones acoustid" id="ra-cuenta">
          <input type="text" id="ra-usuario" spellcheck="false" autocomplete="off" placeholder="Usuario" aria-label="Usuario de RetroAchievements">
          <input type="password" class="mono" id="ra-clave" spellcheck="false" autocomplete="off" placeholder="Clave web" aria-label="Clave web de RetroAchievements">
          <button class="boton" id="ra-guardar">Guardar</button>
          <a class="boton" id="ra-pedir" href="https://retroachievements.org/controlpanel.php" target="_blank" rel="noopener">Ver mi clave</a>
          <button class="boton" id="ra-quitar" hidden>Quitar</button>
        </div>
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

  // La clave no vuelve a mostrarse una vez guardada.
  const pintarCuenta = (c) => {
    if (salio || !c) return;
    $("ra-estado").textContent = !c.puesta ? "· los logros de tus juegos" : `· ${c.usuario}${c.retroarch === "sin entrar" ? ", falta iniciar sesión en RetroArch" : ""}`;
    $("ra-usuario").value = c.usuario || c.sugerido;
    $("ra-clave").value = "";
    for (const id of ["ra-usuario", "ra-clave", "ra-guardar", "ra-pedir"]) $(id).hidden = c.puesta;
    $("ra-quitar").hidden = !c.puesta;
  };
  const ponerCuenta = async (usuario, clave) => {
    const botones = raiz.querySelectorAll("#ra-cuenta button");
    botones.forEach((b) => (b.disabled = true));
    try {
      pintarCuenta(await llamar("videojuegos.Servicio.PonerCuentaDeLogros", usuario, clave));
      if (!salio) $("juegos-estado").textContent = "";
    } catch (e) { if (!salio) $("juegos-estado").textContent = e?.message || String(e); }
    botones.forEach((b) => (b.disabled = false));
  };
  $("ra-guardar").onclick = () => {
    const usuario = $("ra-usuario").value.trim(), clave = $("ra-clave").value.trim();
    if (usuario && clave) ponerCuenta(usuario, clave);
    else $(usuario ? "ra-clave" : "ra-usuario").focus();
  };
  $("ra-clave").onkeydown = (e) => { if (e.key === "Enter") $("ra-guardar").click(); };
  $("ra-quitar").onclick = () => ponerCuenta("", "");
  llamar("videojuegos.Servicio.CuentaDeLogros").then(pintarCuenta).catch(() => {});

  const mirarRetroArch = () => llamar("videojuegos.Servicio.Emuladores").then(pintarRetroArch).catch(() => {});
  dibujar();
  mirarRetroArch();
  return () => { salio = true; };
}
