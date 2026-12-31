// logros-juego.js: la ventanita con los logros de un juego en RetroAchievements.
import { llamar } from "../go.js";
import { avisar, ventana } from "../aviso.js";
import { mirarLogros } from "../mascota/vida.js";
import { cuantos, numero, texto } from "../formato.js";
import { iconos } from "../iconos.js";
import { mostrarFecha } from "./fechas.js";

const dia = (unix) => mostrarFecha(new Date(unix * 1000).toLocaleDateString("sv"));

const fila = (l, espanol) => `
  <li class="${l.ganado ? "" : "por-ganar"}">
    <img src="/juegos/insignia/${texto(l.insignia)}" alt="" loading="lazy" width="48" height="48">
    <div><b>${texto(l.titulo)}</b><span class="apagado">${texto((espanol && l.enEspanol) || l.descripcion)}</span></div>
    <span class="logro-lado">${cuantos(l.puntos, "punto", "puntos")}${l.ganado ? `<small>${dia(l.ganado)}</small>` : ""}</span>
  </li>`;

export function resumenLogros(lista) {
  const ganados = lista.filter((l) => l.ganado), suma = (x) => x.reduce((n, l) => n + l.puntos, 0);
  return `${numero(ganados.length)} de ${cuantos(lista.length, "logro", "logros")} · ${numero(suma(ganados))} de ${cuantos(suma(lista), "punto", "puntos")}`;
}

export const verLogros = (j) => ventana(`
  <div class="logros-lista">
    <header><div><h3>${texto(j.titulo)}</h3><p class="apagado" data-resumen>Leyendo…</p></div>
      <button type="button" class="boton" data-traducir hidden></button>
      <button type="button" class="boton-redondo chico" data-cancelar title="Cerrar">${iconos.quitar}</button></header>
    <ul></ul>
  </div>`, async (d) => {
  d.classList.add("ventana-logros");
  const resumen = d.querySelector("[data-resumen]"), boton = d.querySelector("[data-traducir]"), lista = d.querySelector("ul");
  let l, espanol = true;
  const pintar = () => {
    lista.innerHTML = l.lista.map((x) => fila(x, espanol)).join("");
    lista.querySelectorAll("img").forEach((i) => { i.onerror = () => { i.style.visibility = "hidden"; }; }); // sin conexión
    boton.hidden = !l.faltan && !l.lista.some((x) => x.enEspanol);
    boton.textContent = l.faltan ? "Traducir" : espanol ? "Ver en inglés" : "Ver en español";
  };
  // Solo al pulsarlo se gastan caracteres de DeepL, y una vez por juego: queda guardado.
  boton.onclick = async () => {
    if (!l.faltan) { espanol = !espanol; return pintar(); }
    boton.disabled = true;
    boton.textContent = "Traduciendo…";
    try {
      const t = await llamar("videojuegos.Servicio.TraducirLogros", j.id);
      for (const x of l.lista) x.enEspanol = t?.[x.descripcion] || "";
      l.faltan = false;
      mirarLogros(); // puede ser un logro de la mascota
    } catch (e) { avisar(e?.message || String(e)); }
    boton.disabled = false;
    pintar();
  };
  try {
    l = await llamar("videojuegos.Servicio.LogrosDe", j.id);
    resumen.innerHTML = `${resumenLogros(l.lista)}${l.deAntes ? " · sin conexión" : ""} · <a href="https://retroachievements.org/game/${Number(l.juego)}" target="_blank" rel="noopener">Ver en RetroAchievements</a>`;
    pintar();
  } catch (e) { resumen.textContent = e?.message || String(e); }
});
