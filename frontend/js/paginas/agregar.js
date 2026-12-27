// Página Agregar (#/musica/agregar, 0.10.7): enlaces de YouTube y archivos del PC que pasan a la Colección.
//
// Aquí solo se muestra. La cola la lleva Go (internal/musica/agregar.go) y sigue corriendo aunque se
// cambie de sección; por eso la página, al abrirse, pide cómo va y después escucha tres avisos:
//   musica:agregar          cambió la cola o el historial: se pide y se dibuja de nuevo
//   musica:agregar-avance   el porcentaje de uno: solo se mueve su barra
//   musica:agregar-fin      terminó uno (lo escucha app.js, para avisar en cualquier sección)
import { llamar, escuchar, copiar } from "../go.js";
import { texto, hace, peso } from "../formato.js";
import { iconos } from "../iconos.js";
import { avisar, confirmar, ventana } from "../aviso.js";
import { reproductor } from "../motor-audio/reproductor.js";
import { reloj } from "../coleccion/canciones.js";
import { conectarDiscos } from "../coleccion/elegir-disco.js";
import { rutaMetadatos } from "../coleccion/editar-cancion.js";
import { ir } from "../rutas.js";

const go = (metodo, ...datos) => llamar(`musica.Servicio.${metodo}`, ...datos);
const mensaje = (e) => { const m = String(e?.message || e); return m.charAt(0).toUpperCase() + m.slice(1); };
const cuantos = (n, uno, varios) => `${n} ${n === 1 ? uno : varios}`;

const FASES = {
  herramientas: "Descargando las herramientas",
  mirando: "Mirando el video",
  bajando: "Descargando",
  convirtiendo: "Convirtiendo a MP3",
  guardando: "Guardando en la Colección",
};
const conMedida = (fase) => fase !== "mirando" && fase !== "guardando";

export function paginaAgregar() {
  return `
    <h2 class="titulo-pagina">Agregar audio</h2>
    <div class="panel ag-para" id="ag-para" hidden></div>
    <form class="ag-pedir" id="ag-form">
      <label class="buscador ag-enlace">${iconos.enlace}<input id="ag-enlace" type="text" placeholder="Pega uno o varios enlaces de YouTube" aria-label="Enlaces de YouTube" autocomplete="off" spellcheck="false"></label>
      <button type="button" class="boton con-icono" id="ag-archivos">${iconos.carpeta}Archivos del PC</button>
      <button type="submit" class="boton principal con-icono" id="ag-agregar">${iconos.mas}Agregar</button>
    </form>
    <p class="apagado ag-primera" id="ag-primera" hidden>La primera vez se descargan las herramientas: unos 155 MB.</p>
    <p class="ag-problema" id="ag-problema" role="alert"></p>
    <section id="ag-cola"></section>
    <section id="ag-historial"></section>`;
}

export function activarAgregar(raiz, ruta) {
  const $ = (id) => raiz.querySelector("#" + id);
  let vivo = true;
  let datos = { cola: [], historial: [], activos: [], listo: true, pausada: false };

  // ---------- Para una recomendación del Descubridor (#/musica/agregar/<id>) ----------
  // Lo que se agregue lleva su artista, disco, año y portada (y el título, si es una canción).
  let para = null;
  function soltarPara() {
    para = null;
    $("ag-para").hidden = true;
    history.replaceState(null, "", "#/musica/agregar");
  }
  if (Number(ruta?.detalle)) {
    go("Descubrimiento", Number(ruta.detalle)).then((d) => {
      if (!vivo) return;
      para = d;
      const quien = [d.artista, d.tipo === "disco" ? "disco" : d.disco, d.anio || ""].filter(Boolean).join(" · ");
      $("ag-para").innerHTML = `
        <span class="ag-foto">${d.portada ? `<img src="${texto(d.portada)}" alt="" referrerpolicy="no-referrer">` : iconos.nota}</span>
        <div class="ag-datos"><div class="ag-nombre">Para ${d.enlaces?.youtube ? `<button type="button" class="ag-copiar" title="Copiar el enlace de YouTube Music">«${texto(d.titulo)}»${iconos.copiar}</button>` : `«${texto(d.titulo)}»`}</div><div class="ag-detalle">${texto(quien)}</div></div>
        <button type="button" class="br-boton chico" title="Agregar otra cosa">${iconos.quitar}</button>`;
      $("ag-para").querySelector(".br-boton").onclick = soltarPara;
      const nombre = $("ag-para").querySelector(".ag-copiar");
      // Es el mismo enlace del Descubridor: una búsqueda en YouTube Music, no un video.
      if (nombre) nombre.onclick = () => copiar(d.enlaces.youtube)
        .then(() => confirmar(nombre, "Enlace de búsqueda copiado"))
        .catch(() => avisar("No se pudo copiar el enlace"));
      $("ag-para").hidden = false;
    }).catch(() => { if (vivo) soltarPara(); });
  }

  // ---------- Pedir ----------
  const campo = $("ag-enlace");
  campo.oninput = () => { $("ag-problema").textContent = ""; };
  // Un campo de una línea junta los renglones al pegar: se separan antes con un espacio.
  campo.onpaste = (e) => {
    const pegado = e.clipboardData?.getData("text/plain") || "";
    if (!pegado.includes("\n")) return;
    e.preventDefault();
    campo.setRangeText(pegado.trim().replace(/\s+/g, " "), campo.selectionStart, campo.selectionEnd, "end");
  };
  async function agregar(pedido, boton) {
    $("ag-problema").textContent = "";
    try {
      const r = await pedido;
      if (!vivo) return r;
      if (r.agregados && para?.tipo === "cancion") soltarPara(); // ya está: lo que siga es otra cosa
      if (r.agregados) confirmar(boton, cuantos(r.agregados, "audio a la cola", "audios a la cola"));
      $("ag-problema").textContent = [
        r.malos ? cuantos(r.malos, "enlace no es de un video de YouTube", "enlaces no son de un video de YouTube") : "",
        r.enCola ? cuantos(r.enCola, "ya estaba en la cola", "ya estaban en la cola") : "",
      ].filter(Boolean).join(" · ");
      return r;
    } catch (e) {
      if (vivo) $("ag-problema").textContent = mensaje(e);
      return null;
    }
  }
  $("ag-form").onsubmit = async (e) => {
    e.preventDefault();
    if (!campo.value.trim()) return campo.focus();
    if (/youtube\.com\/(search|results)\?/.test(campo.value)) {
      $("ag-problema").textContent = "Ese enlace es una búsqueda: ábrelo en el navegador y copia el de la canción";
      return;
    }
    const r = await agregar(go("AgregarEnlaces", campo.value, para?.id || 0), $("ag-agregar"));
    if (vivo && r && !r.malos) campo.value = "";
  };
  $("ag-archivos").onclick = (e) => agregar(go("ElegirArchivos", para?.id || 0), e.currentTarget);

  // ---------- Cola ----------
  const foto = (a) => a.portada ? `<img src="/medios/portada/${a.portada}/300" alt="">` : a.video ? iconos.nota : iconos.video;
  const nombre = (a) => a.titulo || (a.video ? `youtu.be/${a.video}` : a.ruta);
  const activo = (a) => datos.activos.find((x) => x.id === a.id);

  function estadoDe(a) {
    const x = activo(a);
    if (x) return [FASES[x.fase] || "Un momento", conMedida(x.fase) ? `${Math.round(x.avance * 100)} %` : ""].filter(Boolean).join(" · ");
    if (a.estado === "revisar") return a.problema;
    return datos.pausada ? "En pausa" : "En espera";
  }

  // Una canción que ya se tiene con ese nombre. Si además es del mismo artista, Go la deja para revisar.
  function aviso(a) {
    const c = datos.coincidencias?.[a.id];
    if (!c || !a.titulo || (c.misma && a.estado === "revisar")) return "";
    return `<div class="ag-detalle ag-ya">Ya tienes «${texto(c.titulo)}»${c.artista ? ` de ${texto(c.artista)}` : ""} · ${texto(c.disco)}</div>`;
  }

  function filaCola(a) {
    const x = activo(a);
    const quien = [a.artista, a.duracionMs ? reloj(a.duracionMs) : ""].filter(Boolean).map(texto).join(" · ");
    return `<li class="ag-fila ${a.estado === "revisar" ? "revisar" : ""}" data-id="${a.id}">
      <span class="ag-foto">${foto(a)}</span>
      <div class="ag-datos">
        <div class="ag-nombre">${texto(nombre(a))}</div>
        <div class="ag-detalle">${quien ? `<span class="apagado">${quien} · </span>` : ""}<span class="ag-estado">${texto(estadoDe(a))}</span></div>
        ${aviso(a)}
        ${x ? `<div class="ag-barra ${conMedida(x.fase) ? "" : "sin-medida"}"><i style="${conMedida(x.fase) ? `width:${Math.round(x.avance * 100)}%` : ""}"></i></div>` : ""}
      </div>
      ${a.estado === "revisar" ? `<button class="boton" data-editar>${a.titulo && a.artista ? "Revisar" : "Completar"}</button>`
        : a.estado === "espera" && x?.fase !== "guardando" ? `<button class="br-boton chico" data-editar title="Corregir los datos">${iconos.editar}</button>` : ""}
      <button class="br-boton chico" data-quitar title="Quitar de la cola">${iconos.quitar}</button>
    </li>`;
  }

  function filaHistorial(a) {
    const mal = a.estado === "error";
    return `<li class="ag-fila ${mal ? "mal" : ""}" data-id="${a.id}">
      <span class="ag-foto">${foto(a)}</span>
      <div class="ag-datos">
        <div class="ag-nombre">${texto(nombre(a))}</div>
        <div class="ag-detalle">${mal ? `<span class="ag-estado">${texto(mensaje(a.problema))}</span>` : `<span class="apagado">${texto([a.artista, a.duracionMs ? reloj(a.duracionMs) : "", peso(a.tamano), hace(a.fecha)].filter(Boolean).join(" · "))}</span>`}</div>
      </div>
      ${mal ? `<button class="boton" data-reintentar>Reintentar</button>` : a.cancion ? `<button class="boton con-icono" data-oir>${iconos.reproducir}Oír</button>
        <button class="br-boton chico" data-metadatos title="Editar metadatos">${iconos.editar}</button>` : ""}
      <button class="br-boton chico" data-quitar title="Quitar del historial">${iconos.quitar}</button>
    </li>`;
  }

  function dibujar() {
    $("ag-primera").hidden = datos.listo;
    const { cola, historial } = datos;
    $("ag-cola").innerHTML = !cola.length ? "" : `
      <div class="ag-cabeza"><h3>En cola · ${cola.length}</h3>
        <button class="boton chico" id="ag-pausar">${datos.pausada ? iconos.reproducir : iconos.pausa}${datos.pausada ? "Continuar" : "Pausar"}</button></div>
      <ul class="panel ag-lista">${cola.map(filaCola).join("")}</ul>`;
    $("ag-historial").innerHTML = !historial.length ? "" : `
      <div class="ag-cabeza"><h3>Historial</h3><button class="boton chico" id="ag-vaciar">Vaciar</button></div>
      <ul class="panel ag-lista">${historial.map(filaHistorial).join("")}</ul>`;
    if ($("ag-pausar")) $("ag-pausar").onclick = () => go("PausarCola", !datos.pausada);
    if ($("ag-vaciar")) $("ag-vaciar").onclick = () => go("VaciarHistorialAudio");
    const cada = (sel, hacer) => raiz.querySelectorAll(sel).forEach((b) => {
      const id = Number(b.closest("[data-id]").dataset.id);
      b.onclick = () => hacer([...cola, ...historial].find((a) => a.id === id), b);
    });
    cada("[data-quitar]", (a) => go("QuitarAudio", a.id));
    cada("[data-reintentar]", (a) => go("ReintentarAudio", a.id));
    cada("[data-editar]", editar);
    cada("[data-metadatos]", (a) => ir(rutaMetadatos(a.discoId, a.cancion, "agregar")));
    cada("[data-oir]", async (a) => {
      const c = (await go("TodasLasCanciones").catch(() => [])).find((x) => x.id === a.cancion);
      if (c) reproductor.reproducir([c], 0);
      else avisar("Esa canción ya no está en tu Colección");
    });
  }

  async function editar(a) {
    const campo = (id, rotulo) => `<label>${rotulo}<input type="text" data-campo="${id}" maxlength="200" autocomplete="off" spellcheck="false" value="${texto(a[id])}"></label>`;
    let elegido = a.discoId ? { id: a.discoId, titulo: a.disco } : null; // disco de la Colección
    const r = await ventana(`
      <form method="dialog" class="ag-campos">
        <h3>${texto(a.problema || "Corregir los datos")}</h3>
        ${campo("titulo", "Título")}${campo("artista", "Artista")}${campo("disco", "Disco")}
        <div class="botones">
          <button type="button" class="boton" data-cancelar>Cancelar</button>
          <button type="submit" class="boton principal">${a.estado === "revisar" ? "Agregar" : "Guardar"}</button>
        </div>
      </form>`, (d, cerrar) => {
      const de = (id) => d.querySelector(`[data-campo=${id}]`);
      const revisar = () => { d.querySelector("[type=submit]").disabled = !de("titulo").value.trim(); };
      de("titulo").oninput = revisar;
      revisar();
      d.querySelector("form").onsubmit = (e) => { e.preventDefault(); 
        const [titulo, artista, disco] = ["titulo", "artista", "disco"].map((id) => de(id).value.trim());
        cerrar([titulo, artista, disco, elegido?.titulo === disco ? elegido.id : 0]); // si después se escribió otro, no vale
      };
      conectarDiscos(de("disco"), () => go("Discos"), (x) => { de("disco").value = x.titulo; elegido = x; });
      setTimeout(() => (a.titulo && !a.artista ? de("artista") : de("titulo")).focus(), 0);
    });
    if (r) go("EditarAudio", a.id, ...r).catch((e) => avisar(mensaje(e)));
  }

  // ---------- Avisos de Go ----------
  let pidiendo = false, otraVez = false; // si llegan varios juntos, se pide una vez más al final
  async function cargar() {
    if (pidiendo) { otraVez = true; return; }
    pidiendo = true;
    do {
      otraVez = false;
      try { datos = await go("ColaAudio"); } catch { break; }
      if (!vivo) return;
      dibujar();
    } while (otraVez);
    pidiendo = false;
  }

  function avance(x) {
    const antes = datos.activos.find((y) => y.id === x.id);
    const a = datos.cola.find((y) => y.id === x.id);
    if (!antes || !a) return cargar();
    const cambio = antes.fase !== x.fase;
    Object.assign(antes, x);
    if (cambio) return dibujar();
    const fila = raiz.querySelector(`[data-id="${x.id}"]`);
    fila.querySelector(".ag-estado").textContent = estadoDe(a);
    if (conMedida(x.fase)) fila.querySelector(".ag-barra i").style.width = `${Math.round(x.avance * 100)}%`;
  }

  const dejar = [escuchar("musica:agregar", cargar), escuchar("musica:agregar-avance", avance), escuchar("musica:cambio", cargar)];
  cargar();
  return () => { vivo = false; dejar.forEach((f) => f?.()); };
}
