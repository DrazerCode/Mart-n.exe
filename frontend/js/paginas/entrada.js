// Panel «Carpeta de entrada» (dentro de Ajustes). Lo que cae en esa carpeta se mueve
// solo a la carpeta de música elegida, ordenado como Artista/Disco/01 Título.mp3
// (ver internal/biblioteca/entrada.go).
import { llamar, escuchar } from "../go.js";
import { numero, texto } from "../formato.js";
import { confirmar } from "../aviso.js";

export function panelEntrada() {
  return `
    <div class="panel" id="entrada">
      <div class="fila-ajuste">
        <strong>Carpeta de entrada</strong>
        <div class="botones">
          <button class="boton" id="entrada-revisar" hidden>Revisar ahora</button>
          <button class="boton" id="entrada-quitar" hidden>Quitar</button>
          <button class="boton principal" id="entrada-elegir">Elegir carpeta</button>
        </div>
      </div>
      <div class="entrada-datos" id="entrada-datos" hidden>
        <div class="carpeta-ruta" id="entrada-ruta"></div>
        <label class="entrada-destino">Se mueve a <select id="entrada-destino" aria-label="Carpeta de música de destino"></select></label>
      </div>
      <div class="estado" id="entrada-estado"></div>
    </div>`;
}

export function activarEntrada(raiz) {
  const $ = (id) => raiz.querySelector("#" + id);
  let salio = false; // ya se pasó a otra página: lo que llegue tarde de Go no se dibuja

  async function dibujar() {
    const [e, carpetas] = await Promise.all([
      llamar("musica.Servicio.Entrada").catch(() => ({ ruta: "" })),
      llamar("musica.Servicio.Carpetas").catch(() => []),
    ]);
    if (salio) return;
    const hay = Boolean(e.ruta);
    $("entrada-datos").hidden = !hay;
    $("entrada-revisar").hidden = !hay;
    $("entrada-quitar").hidden = !hay;
    $("entrada-elegir").textContent = hay ? "Cambiar" : "Elegir carpeta";
    $("entrada-elegir").disabled = !carpetas.length; // sin carpeta de música no hay adónde mover
    $("entrada-ruta").textContent = e.ruta;
    $("entrada-destino").innerHTML = carpetas.map((c) => `<option value="${c.id}" ${c.id === e.destino ? "selected" : ""}>${texto(c.ruta)}${c.conectada ? "" : " (sin conexión)"}</option>`).join("");
  }

  const mostrar = (r) => {
    if (salio) return;
    const partes = [];
    if (r.movidas) partes.push(`${numero(r.movidas)} ${r.movidas === 1 ? "movida" : "movidas"} a la Colección`);
    if (r.repetidas) partes.push(`${numero(r.repetidas)} ya estaban`);
    if (r.fallidas) partes.push(`${numero(r.fallidas)} pendientes`);
    $("entrada-estado").textContent = partes.length ? partes.join(" · ") : "Nada nuevo";
  };

  $("entrada-elegir").onclick = async () => {
    try {
      if (await llamar("musica.Servicio.ElegirEntrada")) $("entrada-estado").textContent = "";
    } catch (e) {
      if (!salio) $("entrada-estado").textContent = String(e?.message || e);
    }
    dibujar();
  };
  $("entrada-quitar").onclick = async (e) => {
    const b = e.currentTarget;
    await llamar("musica.Servicio.QuitarEntrada").catch(() => {});
    confirmar(b, "Carpeta de entrada quitada");
    if (salio) return;
    $("entrada-estado").textContent = "";
    dibujar();
  };
  $("entrada-revisar").onclick = async (e) => {
    const b = e.currentTarget;
    b.disabled = true;
    try {
      mostrar(await llamar("musica.Servicio.ImportarAhora"));
      confirmar(b);
    } catch (err) {
      if (!salio) $("entrada-estado").textContent = String(err?.message || err);
    }
    b.disabled = false;
  };
  $("entrada-destino").onchange = (e) => llamar("musica.Servicio.PonerDestino", Number(e.target.value)).catch(() => dibujar());

  const fuera = escuchar("musica:entrada", (r) => { mostrar(r); dibujar(); });
  const fuera2 = escuchar("musica:cambio", () => dibujar());
  dibujar();
  return () => { salio = true; fuera(); fuera2(); };
}
