// Página Editar metadatos (#/musica/metadatos/<disco>), v0.6.
//
// A la izquierda las canciones del disco (se eligen una o varias); a la derecha
// los datos del disco (valen para todas sus canciones) y los de la canción o
// canciones elegidas. Nada se escribe hasta pulsar «Guardar»: la barra de abajo
// cuenta los cambios pendientes y permite deshacerlos.
//
// Las etiquetas se leen y escriben en Go (internal/metadatos); aquí solo se editan.
import { llamar } from "../go.js";
import { iconos } from "../iconos.js";
import { texto } from "../formato.js";
import { avisar, confirmar, preguntar } from "../aviso.js";
import { htmlEstrellas, conectarEstrellas } from "../estrellas.js";
import { ir } from "../rutas.js";
import { faltantes, valorComun, contarCambios, CAMPOS_DISCO, CAMPOS_CANCION } from "../coleccion/metadatos.js";

const ESTADOS = {
  completa: "Completa",
  incompleta: "Incompleta",
  sinPortada: "Sin portada",
};

export function paginaMetadatos() {
  return `
    <button class="volver" id="md-volver">${iconos.volver}Volver a la Colección</button>
    <header class="cabecera-coleccion">
      <div>
        <h2 class="titulo-pagina">Editar metadatos</h2>
        <p class="apagado" id="md-sub"></p>
      </div>
    </header>
    <div class="metadatos" id="md-cuerpo"><p class="apagado">Leyendo las canciones…</p></div>
    <div class="md-barra" id="md-barra" hidden>
      <span id="md-pendientes"></span>
      <button class="boton con-icono" id="md-deshacer">${iconos.restablecer}Deshacer</button>
      <button class="boton principal con-icono" id="md-guardar">${iconos.guardar}Guardar en los archivos</button>
    </div>`;
}

// Un campo de texto. «varios» = las canciones elegidas tienen valores distintos.
function campo(c, valor, clase = "", bloqueado = false) {
  const v = valor === undefined ? "" : valor === 0 ? "" : valor;
  return `<label class="md-campo ${clase}"><span>${c.nombre}</span>
    <input type="text" data-campo="${c.clave}" value="${texto(String(v))}" ${c.numero ? 'inputmode="numeric" maxlength="4"' : ""}
      placeholder="${valor === undefined ? "Varios" : ""}" spellcheck="false" autocomplete="off" ${bloqueado ? "disabled" : ""}></label>`;
}

export function activarMetadatos(raiz, ruta) {
  let disco = Number(ruta.detalle);
  let ficha = null;
  let original = [];  // etiquetas como están en los archivos
  let editado = [];   // etiquetas con los cambios de la pantalla
  let elegidas = new Set();
  let portadaNueva = null; // { datos (base64), tipo, ancho, alto }
  let guardando = false;
  let vivo = true;

  const $ = (sel) => raiz.querySelector(sel);
  $("#md-volver").onclick = () => salirSiSePuede(() => ir(`#/musica/coleccion`));

  const editables = () => ficha.canciones.map((c, i) => ({ c, i })).filter(({ c }) => c.editable);
  const indicesElegidos = () => editables().filter(({ c }) => elegidas.has(c.id)).map(({ i }) => i);
  const todos = () => editables().map(({ i }) => i);

  async function cargar(id, mantenerElegidas = false) {
    try {
      ficha = await llamar("musica.Servicio.FichaDisco", id);
    } catch (e) {
      if (vivo) $("#md-cuerpo").innerHTML = `<p class="apagado">No se pudo abrir el disco: ${texto(e?.message || String(e))}</p>`;
      return;
    }
    if (!vivo) return;
    disco = ficha.id;
    original = ficha.canciones.map((c) => ({ ...c.etiquetas }));
    editado = ficha.canciones.map((c) => ({ ...c.etiquetas }));
    portadaNueva = null;
    const ids = new Set(ficha.canciones.filter((c) => c.editable).map((c) => c.id));
    if (!mantenerElegidas) elegidas = new Set();
    elegidas = new Set([...elegidas].filter((x) => ids.has(x)));
    if (!elegidas.size && ids.size) elegidas.add(ficha.canciones.find((c) => c.editable).id);
    dibujar();
  }

  function dibujar() {
    $("#md-cuerpo").innerHTML = `
      <section class="panel md-canciones">
        <div class="panel-cabecera"><h3>Canciones</h3><button class="boton chico" id="md-todas"></button></div>
        <div class="md-lista" id="md-lista"></div>
        <div class="md-leyenda">${Object.entries(ESTADOS).map(([k, n]) => `<span><i class="md-punto ${k}"></i>${n}</span>`).join("")}</div>
      </section>
      <div class="md-lado">
        <section class="panel md-disco">
          <div class="panel-cabecera"><h3>Disco</h3></div>
          <div class="md-disco-cuerpo">
            <div class="md-portada">
              <div class="md-portada-img" id="md-portada"></div>
              <button class="boton chico" id="md-cambiar-portada">${iconos.editar}Cambiar portada</button>
              <span class="apagado md-portada-info" id="md-portada-info"></span>
            </div>
            <div class="md-campos" id="md-campos-disco"></div>
          </div>
        </section>
        <section class="panel md-cancion">
          <div class="panel-cabecera"><h3 id="md-titulo-cancion"></h3><span id="md-estrellas"></span></div>
          <div class="md-faltan apagado" id="md-faltan"></div>
          <div class="md-campos" id="md-campos-cancion"></div>
          <div class="apagado md-archivo" id="md-archivo"></div>
        </section>
      </div>`;
    $("#md-todas").onclick = (e) => {
      const ids = editables().map(({ c }) => c.id);
      elegidas = elegidas.size === ids.length ? new Set(ids.slice(0, 1)) : new Set(ids);
      confirmar(e.currentTarget);
      pintarLista();
      pintarCancion();
    };
    $("#md-cambiar-portada").onclick = elegirPortada;
    pintarLista();
    pintarDisco();
    pintarCancion();
    pintarBarra();
  }

  function pintarLista() {
    const sub = `Colección · ${ficha.titulo} · ${ficha.artista} · ${elegidas.size} de ${ficha.canciones.length} ${ficha.canciones.length === 1 ? "canción elegida" : "canciones elegidas"}`;
    $("#md-sub").textContent = sub;
    const ids = editables().map(({ c }) => c.id);
    $("#md-todas").textContent = elegidas.size === ids.length && ids.length > 1 ? "Solo una" : "Todas";
    $("#md-lista").innerHTML = ficha.canciones.map((c, i) => {
      const e = editado[i];
      const { estado, faltan } = c.editable ? faltantes(e, portadaNueva) : { estado: "", faltan: [] };
      const sel = elegidas.has(c.id);
      const pista = e.pista || "";
      const titulo = c.editable ? (e.titulo || c.archivo) : c.archivo;
      const nota = c.editable ? (faltan.length ? `Falta: ${faltan.join(", ")}` : "Completa") : c.error;
      return `<label class="md-fila ${sel ? "elegida" : ""} ${c.editable ? "" : "bloqueada"}" title="${texto(nota)}">
        <input type="checkbox" data-id="${c.id}" ${sel ? "checked" : ""} ${c.editable ? "" : "disabled"} aria-label="Elegir ${texto(titulo)}">
        <span class="mono apagado md-num">${pista}</span>
        <span class="md-nombre">${texto(titulo)}${c.conFlac ? '<span class="marca-flac">FLAC</span>' : ""}</span>
        ${c.editable ? `<i class="md-punto ${estado}" aria-label="${ESTADOS[estado]}"></i>` : `<i class="md-punto bloqueo" aria-label="${texto(c.error)}"></i>`}
      </label>`;
    }).join("");
    $("#md-lista").querySelectorAll("input[type=checkbox]").forEach((ch) => {
      ch.onchange = () => {
        const id = Number(ch.dataset.id);
        if (ch.checked) elegidas.add(id);
        else if (elegidas.size > 1) elegidas.delete(id);
        else ch.checked = true; // siempre queda al menos una
        pintarLista();
        pintarCancion();
      };
    });
  }

  function pintarDisco() {
    const idx = todos();
    $("#md-campos-disco").innerHTML = CAMPOS_DISCO.map((c) => campo(c, valorComun(editado, idx, c.clave), c.ancho ? "ancho" : "")).join("");
    conectarCampos($("#md-campos-disco"), () => todos());
    pintarPortada();
  }

  function pintarPortada() {
    const caja = $("#md-portada");
    if (portadaNueva) {
      caja.innerHTML = `<img src="data:${portadaNueva.tipo};base64,${portadaNueva.datos}" alt="Portada nueva">`;
      $("#md-portada-info").textContent = `${portadaNueva.ancho} × ${portadaNueva.alto} · nueva, para ${todos().length} ${todos().length === 1 ? "canción" : "canciones"}`;
      return;
    }
    caja.innerHTML = ficha.portada
      ? `<img src="/medios/portada/${ficha.portada}/600" alt="Portada de ${texto(ficha.titulo)}">`
      : `<span class="md-sin-portada">${iconos.nota}</span>`;
    const con = editables().filter(({ i }) => original[i].portada);
    const conTam = con.find(({ i }) => original[i].portadaAncho);
    const tam = conTam ? `${original[conTam.i].portadaAncho} × ${original[conTam.i].portadaAlto} · ` : "";
    const total = editables().length;
    $("#md-portada-info").textContent = !con.length ? "Ninguna canción tiene portada"
      : con.length === total ? `${tam}incrustada en ${total === 1 ? "la canción" : `las ${total} canciones`}`
      : `${tam}incrustada en ${con.length} de ${total} canciones`;
  }

  function pintarCancion() {
    const idx = indicesElegidos();
    const una = idx.length === 1 ? ficha.canciones[idx[0]] : null;
    $("#md-titulo-cancion").textContent = una
      ? `Canción ${editado[idx[0]].pista || ""}${editado[idx[0]].pista ? " · " : ""}${editado[idx[0]].titulo || una.archivo}`
      : `${idx.length} canciones`;
    $("#md-estrellas").innerHTML = una ? htmlEstrellas({ id: una.id, calificacion: una.calificacion }) : "";
    if (una) conectarEstrellas($("#md-estrellas"));
    const faltan = una ? faltantes(editado[idx[0]], portadaNueva).faltan : [];
    $("#md-faltan").textContent = faltan.length ? `Falta: ${faltan.join(", ")}` : "";
    $("#md-campos-cancion").innerHTML = CAMPOS_CANCION.map((c) => campo(c, valorComun(editado, idx, c.clave), c.ancho ? "ancho" : c.corto ? "corto" : "", c.unaPorUna && idx.length > 1)).join("");
    $("#md-archivo").textContent = una ? `${una.archivo}${una.conFlac ? " · también se escribe en su gemelo FLAC" : ""}` : "";
    conectarCampos($("#md-campos-cancion"), indicesElegidos);
  }

  // Lo que se escribe en un campo va a las canciones que correspondan.
  function conectarCampos(caja, destino) {
    caja.querySelectorAll("input[data-campo]").forEach((inp) => {
      const def = [...CAMPOS_DISCO, ...CAMPOS_CANCION].find((c) => c.clave === inp.dataset.campo);
      inp.oninput = () => {
        let v = inp.value;
        if (def.numero) {
          v = v.replace(/\D/g, "");
          if (v !== inp.value) inp.value = v;
          v = Number(v) || 0;
        }
        for (const i of destino()) editado[i][def.clave] = v;
        pintarBarra();
        refrescarEstados();
      };
      inp.onkeydown = (e) => {
        if (e.key === "Enter") guardar();
        if (e.key === "Escape") inp.blur();
      };
    });
  }

  // Puntos de estado y textos que dependen de lo escrito, sin redibujar los campos (se perdería el foco).
  function refrescarEstados() {
    const filas = $("#md-lista").querySelectorAll(".md-fila");
    ficha.canciones.forEach((c, i) => {
      if (!c.editable) return;
      const { estado, faltan } = faltantes(editado[i], portadaNueva);
      const punto = filas[i].querySelector(".md-punto");
      punto.className = `md-punto ${estado}`;
      punto.setAttribute("aria-label", ESTADOS[estado]);
      filas[i].title = faltan.length ? `Falta: ${faltan.join(", ")}` : "Completa";
      filas[i].querySelector(".md-nombre").firstChild.textContent = editado[i].titulo || c.archivo;
      filas[i].querySelector(".md-num").textContent = editado[i].pista || "";
    });
    const idx = indicesElegidos();
    if (idx.length === 1) {
      const e = editado[idx[0]];
      $("#md-titulo-cancion").textContent = `Canción ${e.pista || ""}${e.pista ? " · " : ""}${e.titulo || ficha.canciones[idx[0]].archivo}`;
      const f = faltantes(e, portadaNueva).faltan;
      $("#md-faltan").textContent = f.length ? `Falta: ${f.join(", ")}` : "";
    }
  }

  function pintarBarra() {
    const n = contarCambios(original, editado) + (portadaNueva ? 1 : 0);
    $("#md-barra").hidden = n === 0;
    $("#md-pendientes").textContent = `${n} ${n === 1 ? "cambio" : "cambios"} sin guardar en «${ficha.titulo}»`;
    $("#md-guardar").disabled = guardando;
  }

  async function elegirPortada(e) {
    const boton = e.currentTarget;
    try {
      const p = await llamar("musica.Servicio.ElegirPortada");
      if (!p || !vivo) return;
      portadaNueva = p;
      confirmar(boton);
      pintarPortada();
      pintarBarra();
      refrescarEstados();
    } catch (err) {
      avisar(err?.message || "No se pudo usar esa imagen");
    }
  }

  async function guardar() {
    if (guardando || $("#md-barra").hidden) return;
    const cambios = ficha.canciones
      .map((c, i) => ({ c, i }))
      .filter(({ c, i }) => c.editable && (portadaNueva || contarCambios([original[i]], [editado[i]]) > 0))
      .map(({ c, i }) => ({ id: c.id, etiquetas: editado[i] }));
    if (!cambios.length) return;
    guardando = true;
    const boton = $("#md-guardar");
    boton.disabled = true;
    boton.lastChild.textContent = "Guardando…";
    try {
      const r = await llamar("musica.Servicio.GuardarMetadatos", disco, cambios, portadaNueva ? portadaNueva.datos : null);
      if (!vivo) return;
      if (r.errores?.length) avisar(r.errores[0]);
      else avisar(`${r.guardadas} ${r.guardadas === 1 ? "canción guardada" : "canciones guardadas"}`);
      if (r.disco && r.disco !== disco) history.replaceState(null, "", `#/musica/metadatos/${r.disco}`);
      await cargar(r.disco || disco, true);
    } catch (err) {
      avisar(err?.message || "No se pudo guardar");
    } finally {
      guardando = false;
      if (vivo && $("#md-guardar")) {
        $("#md-guardar").lastChild.textContent = "Guardar en los archivos";
        pintarBarra();
      }
    }
  }

  $("#md-guardar").onclick = guardar;
  $("#md-deshacer").onclick = (e) => {
    editado = original.map((x) => ({ ...x }));
    portadaNueva = null;
    confirmar(e.currentTarget, "Cambios deshechos");
    dibujar();
  };

  // Salir con cambios sin guardar: se pregunta antes.
  async function salirSiSePuede(seguir) {
    if ($("#md-barra").hidden) return seguir();
    if (await preguntar({ titulo: "¿Salir sin guardar?", texto: "Los cambios de este disco se perderán.", boton: "Salir sin guardar", peligro: true })) seguir();
  }

  cargar(disco);
  return () => { vivo = false; };
}
