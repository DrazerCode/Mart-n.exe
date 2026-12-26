// editor-hoja.js: editar una canción del Cancionero en el mismo lugar donde se lee (0.10.5).
//
// Cada línea tiene dos zonas:
//   - la letra, que se escribe como en cualquier texto (Intro parte la línea, Borrar al
//     comienzo la une con la de arriba);
//   - el renglón de arriba, para los acordes: un clic pone uno ahí, un clic en uno lo cambia y
//     al arrastrarlo se mueve.
// Con el teclado: Ctrl + K pone un acorde donde está el cursor; con un acorde enfocado, Intro lo
// cambia, Supr lo quita y Alt + ← → lo corre.
//
// La letra es un <p> editable y los acordes flotan encima, medidos letra por letra: así escribir
// no los toca, y siguen a su palabra. Qué pasa con ellos en cada cambio está en cambios-linea.js.
import { leerCancion } from "./cancion.js";
import { cambiarLetra, llevar, mover, partir, ponerEn, unir } from "./cambios-linea.js";
import { desdePegado } from "./pegar.js";

const vacia = () => ({ tipo: "letra", letra: "", acordes: [] });
const esTitulo = (l) => l.tipo === "titulo";
const contenido = (l) => (esTitulo(l) ? l.texto : l.letra);

// zona: donde se dibuja. lineas: como se ven. pedirAcorde(donde, actual): promesa con el nombre,
// "" para quitarlo o null. alCambiar(lineas, { escribiendo }): después de cada cambio.
export function montarEditor(zona, lineas, { pedirAcorde, alCambiar }) {
  let ls = lineas.map((l) => (l.tipo === "vacia" ? vacia() : l));
  if (!ls.length) ls = [vacia()];
  zona.innerHTML = `<div class="ed-hoja"></div>`;
  const hoja = zona.firstElementChild;

  let corte = -1; // línea que nació de partir una palabra: al unirla no lleva espacio
  const avisar = (escribiendo = false) => alCambiar(ls.map((l) => (!esTitulo(l) && !l.letra.trim() && !l.acordes.length ? { tipo: "vacia" } : l)), { escribiendo });
  const cajaDe = (i) => hoja.children[i];
  const pDe = (i) => cajaDe(i)?.querySelector("p");
  const lugarDe = (el) => [...hoja.children].indexOf(el.closest(".ed-linea"));

  // ---------- Dibujar ----------
  function crear(l) {
    const c = document.createElement("div");
    c.className = `ed-linea${esTitulo(l) ? " titulo" : ""}`;
    c.innerHTML = `<p contenteditable="plaintext-only" spellcheck="false" aria-label="${esTitulo(l) ? "Parte" : "Letra"}"></p>`;
    c.firstElementChild.textContent = contenido(l);
    return c;
  }
  function dibujar() {
    hoja.replaceChildren(...ls.map(crear));
    ls.forEach((_, i) => acordesEn(i));
  }
  // Rectángulo de la letra que está en pos (o de donde iría, si la línea es más corta).
  function rectDe(p, pos) {
    const nodo = p.firstChild;
    const largo = nodo?.length || 0;
    const base = p.getBoundingClientRect();
    if (!largo) return { left: base.left + 6 + pos * 8, top: base.top + base.height / 2 - 10, bottom: base.top + base.height / 2 + 10 };
    const r = document.createRange();
    const k = Math.min(pos, largo - 1);
    r.setStart(nodo, k);
    r.setEnd(nodo, k + 1);
    const c = [...r.getClientRects()].at(-1) || r.getBoundingClientRect();
    return pos < largo ? c : { left: c.right + (pos - largo) * 8, top: c.top, bottom: c.bottom };
  }
  function acordesEn(i) {
    const caja = cajaDe(i), l = ls[i];
    caja.querySelectorAll(".ed-acorde").forEach((b) => b.remove());
    if (esTitulo(l)) return;
    const base = caja.getBoundingClientRect(), p = pDe(i);
    let antes = null; // dos acordes muy juntos no se tapan
    for (const a of l.acordes) {
      const r = rectDe(p, a.pos);
      const b = document.createElement("button");
      b.type = "button";
      b.className = "ed-acorde";
      b.dataset.pos = a.pos;
      b.textContent = a.nombre;
      caja.append(b);
      let x = r.left - base.left;
      const y = r.top - base.top;
      if (antes && Math.abs(antes.y - y) < 4) x = Math.max(x, antes.fin + 5);
      b.style.left = `${x}px`;
      b.style.top = `${y}px`;
      antes = { y, fin: x + b.offsetWidth };
    }
  }

  // ---------- El cursor ----------
  function ponerCursor(i, pos) {
    const p = pDe(i);
    if (!p) return;
    p.focus({ preventScroll: true });
    const s = getSelection(), r = document.createRange();
    if (p.firstChild) r.setStart(p.firstChild, Math.min(pos, p.firstChild.length)); else r.setStart(p, 0);
    r.collapse(true);
    s.removeAllRanges();
    s.addRange(r);
    p.scrollIntoView({ block: "nearest" });
  }
  function cursor(p) {
    const s = getSelection();
    if (!s.rangeCount || !p.contains(s.anchorNode)) return { pos: 0, fin: 0, rect: null };
    const r = s.getRangeAt(0);
    const en = (nodo, k) => (nodo === p ? (k ? p.textContent.length : 0) : k);
    return { pos: en(r.startContainer, r.startOffset), fin: en(r.endContainer, r.endOffset), rect: r.getClientRects()[0] || p.getBoundingClientRect() };
  }
  // Qué letra hay bajo el mouse, y si apunta al renglón de los acordes.
  function bajo(x, y) {
    const r = document.caretRangeFromPoint(x, y);
    const linea = (r?.startContainer.nodeType === 3 ? r.startContainer.parentElement : r?.startContainer)?.closest?.(".ed-linea") || document.elementFromPoint(x, y)?.closest(".ed-linea");
    if (!linea || !hoja.contains(linea) || linea.classList.contains("titulo")) return null;
    const p = linea.querySelector("p");
    const largo = p.textContent.length;
    let pos = r?.startContainer.nodeType === 3 ? r.startOffset : largo;
    let c = rectDe(p, pos);
    if (pos > 0 && (x < c.left - 1 || pos === largo)) { // el cursor cae entre dos letras: vale la de la izquierda
      const izq = rectDe(p, pos - 1);
      if (Math.abs(izq.top - c.top) < 4 && x < izq.right) { pos--; c = izq; }
    }
    if (pos === largo && largo && x > c.left + 12) { pos = largo + 1 + Math.min(40, Math.floor((x - c.left - 12) / 8)); c = rectDe(p, pos); }
    return { i: lugarDe(linea), pos, rect: c, arriba: y < c.top + 1 };
  }

  // ---------- Acordes ----------
  const fantasma = document.createElement("span"); // muestra dónde quedará el acorde
  fantasma.className = "ed-fantasma";
  fantasma.textContent = "+";
  const esconder = () => fantasma.remove();
  function mostrarEn({ i, rect }) {
    const caja = cajaDe(i), base = caja.getBoundingClientRect();
    if (fantasma.parentElement !== caja) caja.append(fantasma);
    fantasma.style.left = `${rect.left - base.left}px`;
    fantasma.style.top = `${rect.top - base.top}px`;
  }
  async function editarAcorde(i, pos, donde) {
    const l = ls[i];
    const actual = l.acordes.find((a) => a.pos === pos)?.nombre || "";
    donde.classList.add("eligiendo");
    const nombre = await pedirAcorde(donde, actual);
    donde.classList.remove("eligiendo");
    esconder();
    if (!hoja.isConnected || ls[i] !== l) return; // cambió mientras tanto
    if (nombre !== null && nombre !== actual) {
      ls[i] = ponerEn(l, pos, nombre);
      acordesEn(i);
      avisar();
    }
    return nombre;
  }

  let ultima = 0; // la última línea en que se escribió
  hoja.addEventListener("focusin", (e) => { ultima = lugarDe(e.target); });

  let arrastre = null;
  hoja.addEventListener("pointermove", (e) => {
    if (arrastre) {
      if (!arrastre.va && Math.hypot(e.clientX - arrastre.x, e.clientY - arrastre.y) < 5) return;
      arrastre.va = true;
      arrastre.b.classList.add("moviendo");
      const alto = arrastre.b.offsetHeight;
      const d = bajo(e.clientX - arrastre.dx, e.clientY + alto * 0.9);
      if (d) { arrastre.a = d; mostrarEn(d); }
      return;
    }
    if (document.querySelector(".cn-elegir")) return;
    const d = e.pointerType === "mouse" && !e.buttons && !e.target.closest(".ed-acorde") ? bajo(e.clientX, e.clientY) : null;
    hoja.classList.toggle("poniendo", Boolean(d?.arriba));
    if (d?.arriba) mostrarEn(d); else esconder();
  });
  hoja.addEventListener("pointerleave", () => { if (!arrastre && !document.querySelector(".cn-elegir")) esconder(); });
  hoja.addEventListener("pointerdown", (e) => {
    if (e.button) return;
    const b = e.target.closest(".ed-acorde");
    if (b) {
      e.preventDefault();
      b.focus({ preventScroll: true });
      b.setPointerCapture(e.pointerId);
      arrastre = { b, i: lugarDe(b), pos: Number(b.dataset.pos), x: e.clientX, y: e.clientY, dx: e.clientX - b.getBoundingClientRect().left, va: false, a: null };
      return;
    }
    const d = bajo(e.clientX, e.clientY);
    if (!d?.arriba) return; // en la letra: el cursor, como siempre
    e.preventDefault();
    mostrarEn(d);
    editarAcorde(d.i, d.pos, fantasma);
  });
  const soltar = () => {
    const m = arrastre;
    arrastre = null;
    if (!m) return;
    m.b.classList.remove("moviendo");
    esconder();
    if (!m.va) return void editarAcorde(m.i, m.pos, m.b);
    if (!m.a || (m.a.i === m.i && m.a.pos === m.pos)) return;
    const nombre = ls[m.i].acordes.find((a) => a.pos === m.pos).nombre;
    if (m.a.i === m.i) ls[m.i] = mover(ls[m.i], m.pos, m.a.pos);
    else { ls[m.i] = ponerEn(ls[m.i], m.pos, ""); ls[m.a.i] = llevar(ls[m.a.i], m.a.pos, nombre); }
    acordesEn(m.i);
    acordesEn(m.a.i);
    avisar();
  };
  hoja.addEventListener("pointerup", soltar);
  hoja.addEventListener("pointercancel", () => { arrastre?.b.classList.remove("moviendo"); arrastre = null; esconder(); });

  // ---------- Letra ----------
  let ocupado = false; // al sacar la línea enfocada, el navegador avisa que perdió el foco
  function reemplazar(i, cuantas, nuevas) {
    ocupado = true;
    ls.splice(i, cuantas, ...nuevas);
    for (let k = 0; k < cuantas; k++) cajaDe(i).remove();
    const antes = cajaDe(i) || null;
    nuevas.forEach((l) => hoja.insertBefore(crear(l), antes));
    nuevas.forEach((_, k) => acordesEn(i + k));
    ocupado = false;
  }
  // «[Coro]» escrito a mano es una parte de la canción.
  function revisarParte(i) {
    const l = ls[i];
    if (!l || esTitulo(l) || l.acordes.length || !/^\s*\[[^\]]+\]\s*$/.test(l.letra)) return;
    const [leida] = leerCancion(l.letra);
    if (leida?.tipo === "titulo") { reemplazar(i, 1, [leida]); avisar(); }
  }
  hoja.addEventListener("input", (e) => {
    const i = lugarDe(e.target), p = pDe(i), l = ls[i];
    const nueva = p.textContent.replace(/\n/g, " ");
    corte = -1;
    ls[i] = esTitulo(l) ? { ...l, texto: nueva } : cambiarLetra(l, nueva, cursor(p).pos);
    esconder();
    acordesEn(i);
    avisar(true);
  });
  hoja.addEventListener("focusout", (e) => { if (!ocupado && e.target.matches("p")) revisarParte(lugarDe(e.target)); });
  hoja.addEventListener("paste", (e) => {
    const pegado = e.clipboardData?.getData("text/plain").replace(/\r\n?/g, "\n") || "";
    if (!pegado.includes("\n")) return; // una sola línea: como en cualquier texto
    e.preventDefault();
    const i = lugarDe(e.target), c = cursor(pDe(i));
    const l = esTitulo(ls[i]) ? null : ls[i];
    const nuevas = leerCancion(desdePegado(pegado)).map((x) => (x.tipo === "vacia" ? vacia() : x));
    if (!nuevas.length) return;
    const [a, b] = l ? partir(l, c.pos) : [ls[i], vacia()];
    const queda = (x) => esTitulo(x) || x.letra || x.acordes.length;
    reemplazar(i, 1, [...(queda(a) ? [a] : []), ...nuevas, ...(queda(b) ? [b] : [])]);
    const fin = i + (queda(a) ? 1 : 0) + nuevas.length - 1;
    ponerCursor(fin, contenido(ls[fin]).length);
    avisar();
  });

  hoja.addEventListener("keydown", (e) => {
    const b = e.target.closest(".ed-acorde");
    if (b) {
      const i = lugarDe(b), pos = Number(b.dataset.pos);
      const otroFoco = (p) => cajaDe(i).querySelector(`.ed-acorde[data-pos="${p}"]`)?.focus();
      if (e.key === "Enter" || e.key === " ") editarAcorde(i, pos, b).then(() => otroFoco(pos));
      else if (e.key === "Delete" || e.key === "Backspace") { ls[i] = ponerEn(ls[i], pos, ""); acordesEn(i); avisar(); ponerCursor(i, pos); }
      else if (e.altKey && (e.key === "ArrowLeft" || e.key === "ArrowRight")) {
        const a = Math.max(0, pos + (e.key === "ArrowLeft" ? -1 : 1));
        if (!ls[i].acordes.some((x) => x.pos === a)) { ls[i] = mover(ls[i], pos, a); acordesEn(i); avisar(true); otroFoco(a); }
      } else return;
      e.preventDefault();
      e.stopPropagation();
      return;
    }
    if (!e.target.matches("p") || e.isComposing) return;
    const p = e.target, i = lugarDe(p), l = ls[i], c = cursor(p);
    const hecho = () => { e.preventDefault(); e.stopPropagation(); };
    if (e.ctrlKey && e.key.toLowerCase() === "k") {
      hecho();
      if (esTitulo(l)) return;
      mostrarEn({ i, rect: rectDe(p, c.pos) });
      return void editarAcorde(i, c.pos, fantasma).then(() => ponerCursor(i, c.pos));
    }
    if (e.ctrlKey || e.altKey || e.metaKey) return;
    if (e.key === "Enter") {
      hecho();
      if (c.fin > c.pos) { p.textContent = contenido(l).slice(0, c.pos) + contenido(l).slice(c.fin); ls[i] = esTitulo(l) ? { ...l, texto: p.textContent } : cambiarLetra(l, p.textContent, c.pos); }
      const palabra = !esTitulo(l) && /\S/.test(ls[i].letra[c.pos - 1] || " ") && /\S/.test(ls[i].letra[c.pos] || " ");
      const partes = esTitulo(l) ? [ls[i], vacia()] : partir(ls[i], c.pos);
      reemplazar(i, 1, partes);
      revisarParte(i);
      ponerCursor(i + 1, 0);
      corte = palabra ? i + 1 : -1;
      avisar();
    } else if (e.key === "Backspace" && c.pos === 0 && c.fin === 0) {
      hecho();
      if (esTitulo(l)) { reemplazar(i, 1, [{ ...vacia(), letra: l.texto }]); ponerCursor(i, 0); return avisar(); }
      if (!i) return;
      if (esTitulo(ls[i - 1])) {
        if (l.letra || l.acordes.length) return ponerCursor(i - 1, contenido(ls[i - 1]).length);
        reemplazar(i, 1, []);
        ponerCursor(i - 1, contenido(ls[i - 1]).length);
        return avisar();
      }
      const u = unir(ls[i - 1], l, corte === i);
      corte = -1;
      reemplazar(i - 1, 2, [u.linea]);
      ponerCursor(i - 1, u.pos);
      avisar();
    } else if (e.key === "Delete" && c.pos === contenido(l).length && c.fin === c.pos) {
      hecho();
      if (esTitulo(l) || !ls[i + 1] || esTitulo(ls[i + 1])) return;
      const u = unir(l, ls[i + 1]);
      reemplazar(i, 2, [u.linea]);
      ponerCursor(i, c.pos);
      avisar();
    } else if ((e.key === "ArrowUp" || e.key === "ArrowDown") && !e.shiftKey) {
      // Cada línea es un campo aparte: en la primera o la última fila se pasa al de al lado.
      const abajo = e.key === "ArrowDown", caja = p.getBoundingClientRect();
      const alto = parseFloat(getComputedStyle(p).lineHeight) || 40;
      if (!c.rect || (abajo ? caja.bottom - c.rect.bottom : c.rect.top - caja.top) > alto) return; // le quedan filas a esta
      hecho();
      const otra = pDe(i + (abajo ? 1 : -1));
      if (!otra) return;
      otra.scrollIntoView({ block: "nearest" });
      const o = otra.getBoundingClientRect();
      const r = document.caretRangeFromPoint(c.rect.left, abajo ? o.top + alto / 2 : o.bottom - alto / 2);
      ponerCursor(lugarDe(otra), r && otra.contains(r.startContainer) && r.startContainer.nodeType === 3 ? r.startOffset : otra.textContent.length);
    } else if (e.key === "ArrowLeft" && c.pos === 0 && c.fin === 0 && i) { hecho(); ponerCursor(i - 1, contenido(ls[i - 1]).length); }
    else if (e.key === "ArrowRight" && c.pos === contenido(l).length && ls[i + 1]) { hecho(); ponerCursor(i + 1, 0); }
  });

  dibujar();
  let ancho = zona.clientWidth;
  const vigia = new ResizeObserver(() => { if (zona.clientWidth !== ancho) { ancho = zona.clientWidth; ls.forEach((_, i) => acordesEn(i)); } });
  vigia.observe(zona);
  document.fonts?.ready.then(() => { if (hoja.isConnected) ls.forEach((_, i) => acordesEn(i)); });

  return {
    // Agrega una parte («Coro») sobre la línea en que se está, lista para escribirle el nombre.
    agregarParte() {
      const activa = hoja.contains(document.activeElement) ? lugarDe(document.activeElement) : -1;
      const i = activa >= 0 ? activa : Math.min(ultima, ls.length - 1);
      ls.splice(i, 0, { tipo: "titulo", texto: "Coro" });
      hoja.insertBefore(crear(ls[i]), cajaDe(i));
      pDe(i).focus();
      getSelection().selectAllChildren(pDe(i));
      pDe(i).scrollIntoView({ block: "nearest" });
      avisar();
    },
    cerrar() { vigia.disconnect(); },
  };
}
