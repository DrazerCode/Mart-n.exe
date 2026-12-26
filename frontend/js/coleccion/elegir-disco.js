// elegir-disco.js: al escribir el nombre de un disco, la lista de los que ya están en la Colección (0.10.8).
//
// Se usa en el editor de metadatos y en la ventana de datos de «Agregar». Elegir uno llama a alElegir(disco):
// cada página decide qué rellena. Escribir otra cosa sigue valiendo; la lista solo ofrece.
// Teclado: ↑ ↓ recorren, Intro elige y Esc cierra la lista.
import { texto } from "../formato.js";

const VISIBLES = 8;
const plano = (s) => String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();

// Primero los que empiezan así, después los que tienen palabras que empiezan así («carne vol» encuentra
// «Deseo, carne y voluntad») y al final los que lo tienen en medio de una palabra.
export function discosQueCalzan(discos, escrito, cuantos = VISIBLES) {
  const t = plano(escrito);
  if (!t) return [];
  const palabras = t.split(" ");
  const puntos = (d) => {
    const n = plano(d.titulo);
    return n.startsWith(t) ? 0 : palabras.every((p) => ` ${n}`.includes(` ${p}`)) ? 1 : n.includes(t) ? 2 : 3;
  };
  return discos.map((d) => ({ d, p: puntos(d) })).filter((x) => x.p < 3)
    .sort((a, b) => a.p - b.p || a.d.titulo.localeCompare(b.d.titulo, "es", { sensitivity: "base" }))
    .slice(0, cuantos).map((x) => x.d);
}

let numeroLista = 0;
let abierta = null; // cómo cerrar la que se ve

// discos: función que da la lista (o su promesa).
export function conectarDiscos(campo, discos, alElegir) {
  if (!campo) return;
  // Si la página se volvió a dibujar mientras se escribía (llegó la búsqueda de MusicBrainz), la lista
  // sigue en el campo nuevo.
  const seguia = Boolean(abierta);
  abierta?.();
  let caja = null, vistos = [], actual = -1;
  campo.setAttribute("role", "combobox");
  campo.setAttribute("aria-autocomplete", "list");
  campo.setAttribute("aria-expanded", "false"); // teclado/atajos.js lo mira para no llevarse ↑ ↓

  function cerrar() {
    caja?.remove();
    caja = null;
    abierta = null;
    actual = -1;
    campo.setAttribute("aria-expanded", "false");
    campo.removeAttribute("aria-activedescendant");
    window.removeEventListener("scroll", colocar, true);
    window.removeEventListener("resize", colocar);
  }

  // Debajo del campo, o encima si no cabe. Se mueve con él al desplazar la página.
  function colocar(e) {
    if (!caja || e?.target === caja) return;
    const r = campo.getBoundingClientRect();
    if (!r.width || r.bottom < 0 || r.top > innerHeight) return cerrar();
    const alto = caja.offsetHeight;
    const ancho = Math.max(r.width, 260);
    caja.style.left = `${Math.max(8, Math.min(r.left, innerWidth - ancho - 8))}px`;
    caja.style.width = `${ancho}px`;
    caja.style.top = `${r.bottom + 4 + alto <= innerHeight ? r.bottom + 4 : Math.max(8, r.top - alto - 4)}px`;
  }

  function marcar(n) {
    actual = n;
    [...caja.children].forEach((o, i) => o.setAttribute("aria-selected", String(i === n)));
    const o = caja.children[n];
    campo.setAttribute("aria-activedescendant", o.id);
    o.scrollIntoView({ block: "nearest" });
  }

  function elegir(d) {
    cerrar();
    alElegir(d);
  }

  async function abrir() {
    const lista = await discos();
    if (!campo.isConnected || document.activeElement !== campo) return;
    vistos = discosQueCalzan(lista || [], campo.value);
    cerrar();
    if (!vistos.length) return;
    const id = `sug-discos-${++numeroLista}`;
    caja = document.createElement("div");
    caja.className = "sug-discos";
    caja.id = id;
    caja.setAttribute("role", "listbox");
    caja.setAttribute("aria-label", "Discos de tu Colección");
    caja.innerHTML = vistos.map((d, i) => `<div role="option" id="${id}-${i}" aria-selected="false" data-i="${i}">
      <span class="mini-portada chica">${d.portada ? `<img src="/medios/portada/${d.portada}/300" alt="">` : ""}</span>
      <span class="sug-texto"><b>${texto(d.titulo)}</b><small>${texto([d.artista, d.anio || ""].filter(Boolean).join(" · "))}</small></span></div>`).join("");
    // Dentro de la ventanita si hay una: fuera de ella no se vería.
    (campo.closest("dialog") || document.body).append(caja);
    abierta = cerrar;
    colocar();
    campo.setAttribute("aria-expanded", "true");
    campo.setAttribute("aria-controls", id);
    caja.onmousedown = (e) => e.preventDefault(); // que el campo no pierda el foco
    caja.onclick = (e) => { const o = e.target.closest("[data-i]"); if (o) elegir(vistos[Number(o.dataset.i)]); };
    window.addEventListener("scroll", colocar, true);
    window.addEventListener("resize", colocar);
  }

  campo.addEventListener("input", abrir);
  campo.addEventListener("blur", cerrar);
  campo.addEventListener("keydown", (e) => {
    if (!caja) return;
    const n = vistos.length;
    if (e.key === "ArrowDown") marcar((actual + 1) % n);
    else if (e.key === "ArrowUp") marcar((actual <= 0 ? n : actual) - 1);
    else if (e.key === "Enter" && actual >= 0) elegir(vistos[actual]);
    else if (e.key === "Escape") cerrar();
    else return;
    e.preventDefault();
    e.stopImmediatePropagation(); // ni guardar, ni cerrar la ventana, ni mover el foco
  }, true);
  if (seguia) {
    campo.focus({ preventScroll: true });
    campo.setSelectionRange(campo.value.length, campo.value.length);
    abrir();
  }
}
