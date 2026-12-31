// logros-juego.js: la ventanita con los logros de un juego en RetroAchievements.
import { llamar } from "../go.js";
import { ventana } from "../aviso.js";
import { cuantos, numero, texto } from "../formato.js";
import { iconos } from "../iconos.js";
import { mostrarFecha } from "./fechas.js";

const dia = (unix) => mostrarFecha(new Date(unix * 1000).toLocaleDateString("sv"));

const fila = (l) => `
  <li class="${l.ganado ? "" : "por-ganar"}">
    <img src="/juegos/insignia/${texto(l.insignia)}" alt="" loading="lazy" width="48" height="48">
    <div><b>${texto(l.titulo)}</b><span class="apagado">${texto(l.descripcion)}</span></div>
    <span class="logro-lado">${cuantos(l.puntos, "punto", "puntos")}${l.ganado ? `<small>${dia(l.ganado)}</small>` : ""}</span>
  </li>`;

export function resumenLogros(lista) {
  const ganados = lista.filter((l) => l.ganado), suma = (x) => x.reduce((n, l) => n + l.puntos, 0);
  return `${numero(ganados.length)} de ${cuantos(lista.length, "logro", "logros")} · ${numero(suma(ganados))} de ${cuantos(suma(lista), "punto", "puntos")}`;
}

export const verLogros = (j) => ventana(`
  <div class="logros-lista">
    <header><div><h3>${texto(j.titulo)}</h3><p class="apagado" data-resumen>Leyendo…</p></div>
      <button type="button" class="boton-redondo chico" data-cancelar title="Cerrar">${iconos.quitar}</button></header>
    <ul></ul>
  </div>`, async (d) => {
  d.classList.add("ventana-logros");
  const resumen = d.querySelector("[data-resumen]");
  try {
    const l = await llamar("videojuegos.Servicio.LogrosDe", j.id);
    resumen.innerHTML = `${resumenLogros(l.lista)}${l.deAntes ? " · sin conexión" : ""} · <a href="https://retroachievements.org/game/${Number(l.juego)}" target="_blank" rel="noopener">Ver en RetroAchievements</a>`;
    d.querySelector("ul").innerHTML = l.lista.map(fila).join("");
    d.querySelectorAll("img").forEach((i) => { i.onerror = () => { i.style.visibility = "hidden"; }; }); // sin conexión
  } catch (e) { resumen.textContent = e?.message || String(e); }
});
