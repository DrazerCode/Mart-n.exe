// ayuda.js: la ventanita de F1 con todos los atajos (la pidió Martin, 22-12-2026).
// Si cambia un atajo en atajos.js, se cambia aquí y en docs/README.md, «Teclado».
import { texto } from "../formato.js";

const GRUPOS = [
  ["Lo que suena", [
    ["Espacio", "Reproducir o pausar; si no hay nada, lo último que escuchaste"],
    ["Mayús + ← →", "Retroceder o adelantar 5 s"],
    ["Ctrl + ← →", "Canción anterior o siguiente"],
    ["Ctrl + ↑ ↓", "Volumen"],
    ["M", "Silencio"],
    ["F", "Favorita la que suena"],
    ["Mayús + F", "Favorita la enfocada"],
    ["A", "Aleatorio"],
    ["R", "Repetir"],
  ]],
  ["Abrir", [
    ["Q", "Cola"],
    ["L", "Letra"],
    ["K", "Karaoke"],
    ["S", "Sonido"],
    ["Ctrl + F", "Buscar"],
    ["Ctrl + ,", "Ajustes"],
    ["F11", "Pantalla completa"],
    ["F1", "Esta lista"],
  ]],
  ["Moverse", [
    ["← ↑ ↓ →", "Mover el foco"],
    ["Intro", "Pulsar lo enfocado"],
    ["O", "Menú de lo enfocado"],
    ["Inicio, Fin", "Primera o última de la lista"],
    ["Re Pág, Av Pág", "Saltar varias"],
    ["Alt + ↑ ↓", "Mover la canción en su lista, o la sección en la barra lateral"],
    ["Esc", "Cerrar"],
  ]],
  ["Ir a", [
    ["Ctrl + 0", "Inicio del área"],
    ["Ctrl + 1, 2, 3, 4", "Secciones del área"],
    ["Alt + 1, 2, 3, 4", "Áreas"],
    ["Ctrl + Tab", "Pestaña siguiente"],
    ["F6", "Barra lateral, libreta, página, cola, reproducción"],
    ["Alt + ← →", "Página anterior o siguiente"],
  ]],
  ["Metrónomo", [
    ["P", "Iniciar o detener"],
    ["T", "Marcar el tempo"],
    ["+ −", "Subir o bajar el tempo"],
  ]],
  ["Acordes", [
    ["P", "Escuchar el acorde"],
  ]],
  ["Cancionero", [
    ["D", "Deslizar la letra o detenerla"],
    ["E", "Modo escenario"],
    ["T", "Ver la tablatura al lado"],
    ["P", "Escuchar la tablatura o detenerla"],
    ["Ctrl + K", "Al editar: acorde donde está el cursor"],
    ["Supr", "Al editar: quitar el acorde enfocado"],
    ["Alt + ← →", "Al editar: correr el acorde enfocado"],
    ["+ −", "Tamaño de la letra, en el escenario"],
  ]],
  ["Tablaturas", [
    ["Espacio", "En la hoja, escuchar o detener (P, fuera de ella)"],
    ["0 a 9", "Traste (1 y 2 seguidos, 12)"],
    ["← →", "Pulso anterior o siguiente"],
    ["↑ ↓", "Cambiar de cuerda"],
    ["+ −", "Duración más corta o más larga"],
    [".", "Puntillo"],
    ["T", "Tresillo"],
    ["R", "Silencio"],
    ["H", "Ligado con la nota que sigue"],
    ["S", "Slide a la nota que sigue, o que cae"],
    ["Mayús + S", "Entrar deslizando"],
    ["B", "Bend: 1 tono, ½, 1½ o ninguno"],
    ["Mayús + B", "Bend con vuelta"],
    ["V", "Vibrato"],
    ["P", "Palm mute, en el pulso o en los compases elegidos"],
    ["D", "Dejar sonar, igual"],
    ["X", "Nota apagada"],
    ["U", "Seguir sonando desde el pulso anterior"],
    ["Supr", "Borrar la nota"],
    ["Retroceso", "Borrar el pulso"],
    ["Insert", "Insertar un pulso"],
    ["Intro", "Agregar un compás"],
    ["C", "Partes, repeticiones y tempo"],
    ["A", "Acorde del diccionario"],
    [", (coma)", "Repetir el pulso anterior y avanzar"],
    ["Mayús + ↓ ↑", "Rasgueo hacia abajo o hacia arriba; en un lugar libre, repite el acorde"],
    ["Ctrl + Z, Ctrl + Y", "Deshacer, rehacer"],
    ["Ctrl + V", "Pegar una tablatura escrita como texto"],
    ["Mayús + ← →", "Elegir los compases que se repiten"],
    ["Ctrl + A", "Elegirlos todos"],
    ["L", "Repetir"],
    ["M", "Metrónomo"],
    ["E", "Cuenta de entrada"],
    ["Esc", "Detener, quitar el tramo o salir de la hoja"],
  ]],
];

let abierta = null;

// F1 la abre y F1 otra vez (o Esc, o un clic fuera) la cierra.
export function alternarAyuda() {
  if (abierta) return abierta.close();
  const d = document.createElement("dialog");
  d.className = "ventana ventana-atajos";
  d.setAttribute("aria-label", "Atajos de teclado");
  d.innerHTML = `<h3>Atajos de teclado</h3><div class="atajos">${GRUPOS.map(([nombre, filas]) => `
    <section><h4>${nombre}</h4><dl>${filas.map(([tecla, que]) => `<dt><kbd>${texto(tecla)}</kbd></dt><dd>${texto(que)}</dd>`).join("")}</dl></section>`).join("")}</div>`;
  d.tabIndex = -1;
  d.addEventListener("close", () => { d.remove(); abierta = null; });
  d.addEventListener("click", (e) => { if (e.target === d) d.close(); });
  document.body.append(d);
  d.showModal();
  abierta = d;
}
