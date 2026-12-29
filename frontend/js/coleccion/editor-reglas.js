// editor-reglas.js: crear o editar una lista inteligente (Colección › Listas).
//
// Se dibuja dentro del panel derecho. Mientras se editan las reglas, una vista
// previa cuenta las canciones que daría (musica.Servicio.ProbarReglas, sin guardar).
// Los campos y operaciones vienen de Go (CamposInteligentes), así están en un solo lugar.
import { llamar } from "../go.js";
import { texto, numero, duracionLarga } from "../formato.js";
import { iconos } from "../iconos.js";

export const ORDENES_INTELIGENTES = {
  artista: "artista y disco",
  escuchas: "más escuchadas",
  menos: "menos escuchadas",
  estrellas: "mejor calificadas",
  recientes: "agregadas hace poco",
  antiguas: "agregadas hace más tiempo",
  ultimaVez: "escuchadas hace poco",
  titulo: "título",
  azar: "al azar",
};

let campos = null; // se piden a Go una vez

// Texto corto de una regla: «Género es Rock», «Año está entre 2000 y 2009», «Calificación es al menos ★★★★».
export function describirRegla(g, listaCampos = campos || []) {
  const c = listaCampos.find((x) => x.campo === g.campo);
  if (!c) return "";
  const valor = c.tipo === "estrellas" ? "★".repeat(Number(g.valor) || 0)
    : c.tipo === "dias" ? `${g.valor} ${Number(g.valor) === 1 ? "día" : "días"}`
    : g.valor;
  if (g.op === "está entre") return `${c.nombre} ${g.op} ${g.valor} y ${g.hasta}`;
  if (g.op === "sin calificar" || g.op === "nunca") return `${c.nombre}: ${g.op}`;
  return `${c.nombre} ${g.op} ${valor}`;
}

export function describirReglas(r) {
  const partes = r.reglas.map((g) => describirRegla(g)).filter(Boolean);
  return partes.join(r.modo === "cualquiera" ? " o " : " · ");
}

export async function cargarCampos() {
  campos ??= await llamar("musica.Servicio.CamposInteligentes").catch(() => []);
  return campos;
}

// sinValor: operaciones que no piden valor.
const sinValor = (op) => op === "sin calificar" || op === "nunca";

// ¿La regla está completa?
function completa(g, c) {
  if (sinValor(g.op)) return true;
  if (!String(g.valor ?? "").trim()) return false;
  if (c.tipo === "numero" || c.tipo === "dias") {
    if (!/^\d+$/.test(String(g.valor).trim())) return false;
    if (g.op === "está entre" && !/^\d+$/.test(String(g.hasta ?? "").trim())) return false;
  }
  return true;
}

// abrirEditor(caja, { id, nombre, reglas, alTerminar(idGuardado | null) })
export async function abrirEditor(caja, { id = null, nombre = "", reglas = null, alTerminar }) {
  await cargarCampos();
  const discos = await llamar("musica.Servicio.Discos").catch(() => []);
  const valores = {
    genero: [...new Set(discos.map((d) => d.genero).filter(Boolean))].sort((a, b) => a.localeCompare(b, "es")),
    artista: [...new Set(discos.map((d) => d.artista))].sort((a, b) => a.localeCompare(b, "es")),
    disco: [...new Set(discos.map((d) => d.titulo))].sort((a, b) => a.localeCompare(b, "es")),
  };
  const marcas = (await llamar("musica.Servicio.MarcasDe", []).catch(() => [])).map((m) => m.nombre);
  const porDefecto = (c) => ({ estrellas: "4", marca: marcas[0] || "" })[c.tipo] ?? "";
  const estado = reglas
    ? structuredClone(reglas)
    : { modo: "todas", reglas: [{ campo: "genero", op: "es", valor: "" }], limite: 0, orden: "artista" };
  let limite = estado.limite || 50;
  let conLimite = estado.limite > 0;

  caja.innerHTML = `
    <div class="editor-reglas">
      <div class="etiqueta-lista">${id ? "Editar lista inteligente" : "Nueva lista inteligente"}</div>
      <input class="nombre-lista" id="er-nombre" maxlength="80" placeholder="Nombre de la lista" value="${texto(nombre)}" spellcheck="false" aria-label="Nombre de la lista">
      <div class="er-frase">Incluir canciones que cumplan
        <select id="er-modo" aria-label="Cuántas reglas">
          <option value="todas" ${estado.modo !== "cualquiera" ? "selected" : ""}>todas</option>
          <option value="cualquiera" ${estado.modo === "cualquiera" ? "selected" : ""}>cualquiera</option>
        </select> estas reglas:</div>
      <div class="er-reglas" id="er-reglas"></div>
      <button class="boton con-icono" id="er-agregar">${iconos.mas}Agregar regla</button>
      <div class="er-frase er-limite">
        <label><input type="checkbox" id="er-con-limite" ${conLimite ? "checked" : ""}> Limitar a</label>
        <input type="number" id="er-limite" min="1" max="9999" value="${limite}" ${conLimite ? "" : "disabled"} aria-label="Cantidad de canciones"> canciones
        <span class="er-sep"></span>ordenadas por
        <select id="er-orden" aria-label="Orden">${Object.entries(ORDENES_INTELIGENTES).map(([k, v]) => `<option value="${k}" ${k === estado.orden ? "selected" : ""}>${v}</option>`).join("")}</select>
      </div>
      <div class="er-pie">
        <span class="apagado" id="er-vista"></span>
        <span class="espacio"></span>
        <button class="boton" id="er-cancelar">Cancelar</button>
        <button class="boton principal" id="er-guardar" disabled>Guardar</button>
      </div>
      ${Object.entries(valores).map(([k, l]) => `<datalist id="er-valores-${k}">${l.map((v) => `<option value="${texto(v)}">`).join("")}</datalist>`).join("")}
    </div>`;
  const $ = (x) => caja.querySelector("#" + x);

  function pintarReglas() {
    $("er-reglas").innerHTML = estado.reglas.map((g, i) => {
      const c = campos.find((x) => x.campo === g.campo) || campos[0];
      return `<div class="er-regla" data-i="${i}">
        <select data-parte="campo" aria-label="Campo">${campos.map((x) => `<option value="${x.campo}" ${x.campo === c.campo ? "selected" : ""}>${x.nombre}</option>`).join("")}</select>
        <select data-parte="op" aria-label="Condición">${c.ops.map((o) => `<option ${o === g.op ? "selected" : ""}>${o}</option>`).join("")}</select>
        <span class="er-valor">${controlValor(g, c)}</span>
        <button class="br-boton chico" data-quitar title="Quitar regla" ${estado.reglas.length === 1 ? "disabled" : ""}>${iconos.quitar}</button>
      </div>`;
    }).join("");
    $("er-reglas").querySelectorAll(".er-regla").forEach((fila) => {
      const g = estado.reglas[Number(fila.dataset.i)];
      fila.querySelector('[data-parte="campo"]').onchange = (e) => {
        const c = campos.find((x) => x.campo === e.target.value);
        Object.assign(g, { campo: c.campo, op: c.ops[0], valor: porDefecto(c), hasta: "" });
        pintarReglas(); revisar();
      };
      fila.querySelector('[data-parte="op"]').onchange = (e) => {
        g.op = e.target.value;
        const c = campos.find((x) => x.campo === g.campo);
        if (c?.tipo === "estrellas" && !g.valor) g.valor = "4";
        pintarReglas(); revisar();
      };
      fila.querySelectorAll("[data-valor]").forEach((x) => {
        x.oninput = () => { g[x.dataset.valor] = x.value; revisar(); };
      });
      fila.querySelector("[data-quitar]").onclick = () => { estado.reglas.splice(Number(fila.dataset.i), 1); pintarReglas(); revisar(); };
    });
  }

  function controlValor(g, c) {
    if (sinValor(g.op)) return "";
    const v = texto(g.valor ?? "");
    switch (c.tipo) {
      case "texto":
        return `<input type="text" data-valor="valor" value="${v}" list="er-valores-${c.campo}" placeholder="${c.nombre.toLowerCase()}" spellcheck="false" aria-label="Valor">`;
      case "estrellas":
        return `<select data-valor="valor" aria-label="Estrellas">${[1, 2, 3, 4, 5].map((k) => `<option value="${k}" ${String(k) === String(g.valor) ? "selected" : ""}>${"★".repeat(k)}</option>`).join("")}</select>`;
      case "marca": // si la marca de la regla ya no existe, se muestra igual
        return `<select data-valor="valor" aria-label="Marca" ${marcas.length || g.valor ? "" : "disabled"}>${[...new Set([...(g.valor ? [g.valor] : []), ...marcas])].map((m) => `<option ${m === g.valor ? "selected" : ""}>${texto(m)}</option>`).join("") || "<option>Sin marcas</option>"}</select>`;
      case "dias":
        return `<input type="number" min="1" data-valor="valor" value="${v}" aria-label="Días"> días`;
      default:
        return g.op === "está entre"
          ? `<input type="number" data-valor="valor" value="${v}" aria-label="Desde"> y <input type="number" data-valor="hasta" value="${texto(g.hasta ?? "")}" aria-label="Hasta">`
          : `<input type="number" data-valor="valor" value="${v}" aria-label="Valor">`;
    }
  }

  // Vista previa (espera a que se deje de escribir).
  let espera = null;
  let pedido = 0;
  function revisar() {
    estado.modo = $("er-modo").value;
    estado.orden = $("er-orden").value;
    conLimite = $("er-con-limite").checked;
    $("er-limite").disabled = !conLimite;
    limite = Math.max(1, Number($("er-limite").value) || 50);
    estado.limite = conLimite ? limite : 0;
    const listas = estado.reglas.every((g) => completa(g, campos.find((x) => x.campo === g.campo)));
    $("er-guardar").disabled = !listas || !$("er-nombre").value.trim();
    clearTimeout(espera);
    if (!listas) { $("er-vista").textContent = "Completa las reglas"; return; }
    espera = setTimeout(async () => {
      const yo = ++pedido;
      try {
        const r = await llamar("musica.Servicio.ProbarReglas", estado);
        if (yo !== pedido) return;
        const ms = r.reduce((s, c) => s + c.duracionMs, 0);
        $("er-vista").textContent = r.length ? `${numero(r.length)} ${r.length === 1 ? "canción" : "canciones"} · ${duracionLarga(ms)}` : "Ninguna canción cumple las reglas";
      } catch (e) {
        if (yo === pedido) $("er-vista").textContent = String(e?.message || e);
      }
    }, 250);
  }

  $("er-modo").onchange = revisar;
  $("er-orden").onchange = revisar;
  $("er-con-limite").onchange = revisar;
  $("er-limite").oninput = revisar;
  $("er-nombre").oninput = revisar;
  $("er-agregar").onclick = () => {
    estado.reglas.push({ campo: "calificacion", op: "es al menos", valor: "4" });
    pintarReglas(); revisar();
  };
  $("er-cancelar").onclick = () => alTerminar(null);
  $("er-guardar").onclick = async () => {
    const nombreNuevo = $("er-nombre").value.trim();
    try {
      if (id) {
        await llamar("musica.Servicio.CambiarReglas", id, estado);
        if (nombreNuevo !== nombre) await llamar("musica.Servicio.RenombrarLista", id, nombreNuevo);
        alTerminar(id);
      } else {
        alTerminar(await llamar("musica.Servicio.CrearListaInteligente", nombreNuevo, estado));
      }
    } catch (e) {
      $("er-vista").textContent = String(e?.message || e);
    }
  };

  pintarReglas();
  revisar();
  if (!id) setTimeout(() => $("er-nombre").focus(), 0);
}
