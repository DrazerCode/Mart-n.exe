// agregar-audio.js: el botón «Agregar audio» de la Colección (0.10.6).
//
// Un enlace de YouTube o un video del PC → revisar título, artista y disco → queda en la Colección.
// El trabajo lo hace Go (internal/musica/extraer.go). Si se cierra la ventana mientras se agrega, sigue
// en segundo plano y avisa al terminar; «Cancelar» sí lo corta. Al volver a abrirla se ve cómo va.
import { llamar, escuchar } from "../go.js";
import { texto } from "../formato.js";
import { iconos } from "../iconos.js";
import { avisar, ventana } from "../aviso.js";
import { reloj } from "./canciones.js";
import { yaEsta } from "./repetida.js";

const FASES = {
  herramientas: "Descargando las herramientas",
  mirando: "Mirando el video",
  bajando: "Bajando el audio",
  convirtiendo: "Convirtiendo a MP3",
  guardando: "Guardando en la Colección",
};
const go = (metodo, ...datos) => llamar(`musica.Servicio.${metodo}`, ...datos);
const mensaje = (e) => { const m = String(e?.message || e); return m.charAt(0).toUpperCase() + m.slice(1); };
const cancelado = (e) => /cancelado/.test(String(e?.message || e));

let agregando = null; // la promesa de lo que se está agregando

function agregar(datos) {
  agregando = go("AgregarAudio", datos)
    .then(() => avisar(`«${datos.titulo}» ya está en tu Colección`))
    .finally(() => { agregando = null; });
  return agregando;
}

export async function agregarAudio() {
  const estado = await go("EstadoExtraccion").catch(() => ({ listo: false, fase: "" }));
  let listo = estado.listo;
  let dejar = null;
  let abierta = true;
  await ventana(`<h3>Agregar audio</h3><div class="ag-cuerpo"></div><button type="button" data-cancelar hidden></button>`, (d, cerrar) => {
    d.classList.add("ag-ventana");
    const cuerpo = d.querySelector(".ag-cuerpo");
    const $ = (s) => cuerpo.querySelector(s);
    let mirando = false;
    d.addEventListener("close", () => { abierta = false; if (mirando) go("CancelarAudio").catch(() => {}); });

    // 1. De dónde sale.
    function pedir(enlace = "", problema = "") {
      cuerpo.innerHTML = `
        <form>
          <label>Enlace de YouTube<input type="url" autocomplete="off" spellcheck="false" value="${texto(enlace)}"></label>
          <p class="ag-problema" role="alert">${texto(problema)}</p>
          ${listo ? "" : `<p class="apagado">La primera vez se descargan las herramientas: unos 155 MB.</p>`}
          <div class="botones">
            <button type="button" class="boton con-icono" data-video>${iconos.video}Video del PC</button>
            <span class="separa"></span>
            <button type="button" class="boton" data-salir>Cancelar</button>
            <button type="submit" class="boton principal" disabled>${listo ? "Seguir" : "Descargar y seguir"}</button>
          </div>
        </form>`;
      const campo = $("input");
      const revisar = () => { $("[type=submit]").disabled = !campo.value.trim(); };
      campo.oninput = () => { $(".ag-problema").textContent = ""; revisar(); };
      revisar();
      $("[data-salir]").onclick = () => cerrar(null);
      $("form").noValidate = true;
      $("form").onsubmit = (e) => { e.preventDefault(); if (campo.value.trim()) mirar(campo.value.trim()); };
      $("[data-video]").onclick = () => mirar("");
      setTimeout(() => campo.focus(), 0);
    }

    // 2. Mirar el video y proponer los datos. Sin enlace, se elige un archivo.
    async function mirar(enlace) {
      mirando = true;
      esperar();
      try {
        if (!listo) { await go("PrepararExtractor"); listo = true; }
        const a = enlace ? await go("MirarEnlace", enlace) : await go("ElegirVideo");
        mirando = false;
        if (!abierta) return;
        if (a.enlace || a.ruta) revisarDatos(a, enlace);
        else pedir();
      } catch (e) {
        mirando = false;
        if (abierta) pedir(enlace, cancelado(e) ? "" : mensaje(e));
      }
    }

    function esperar() {
      cuerpo.innerHTML = `
        <p class="ag-fase" role="status">Un momento</p>
        <div class="ag-barra" role="progressbar" aria-label="Avance" aria-valuemin="0" aria-valuemax="100"><i></i></div>
        <div class="botones"><button type="button" class="boton" data-cortar>Cancelar</button></div>`;
      $("[data-cortar]").onclick = () => go("CancelarAudio").catch(() => {});
      $("[data-cortar]").focus();
      go("EstadoExtraccion").then(avance).catch(() => {});
    }

    function avance(e) {
      const barra = $(".ag-barra");
      if (!barra || !e.fase) return;
      const sabe = e.fase !== "mirando" && e.fase !== "guardando";
      const pct = Math.round(e.avance * 100);
      const dice = FASES[e.fase] || "";
      if ($(".ag-fase").textContent !== dice) $(".ag-fase").textContent = dice;
      barra.classList.toggle("sin-medida", !sabe);
      barra.firstElementChild.style.width = sabe ? `${pct}%` : "";
      if (sabe) barra.setAttribute("aria-valuenow", pct); else barra.removeAttribute("aria-valuenow");
    }

    // 3. Revisar los datos.
    async function revisarDatos(a, enlace, problema = "") {
      const campo = (id, nombre) => `<label>${nombre}<input type="text" data-campo="${id}" maxlength="200" autocomplete="off" spellcheck="false" value="${texto(a[id])}"></label>`;
      cuerpo.innerHTML = `
        <form>
          <div class="ag-datos">
            <div class="ag-portada">${a.portada ? `<img src="${a.portada}" alt="">` : iconos.video}<span class="mono apagado">${a.duracionMs ? reloj(a.duracionMs) : ""}</span></div>
            <div class="ag-campos">${campo("titulo", "Título")}${campo("artista", "Artista")}${campo("disco", "Disco")}</div>
          </div>
          <p class="ag-problema" role="alert">${texto(problema)}</p>
          <div class="botones">
            <button type="button" class="boton" data-atras>Atrás</button>
            <span class="separa"></span>
            <button type="submit" class="boton principal">Agregar</button>
          </div>
        </form>`;
      let canciones = [];
      const leer = () => { const r = { ...a }; cuerpo.querySelectorAll("[data-campo]").forEach((c) => { r[c.dataset.campo] = c.value.trim(); }); return r; };
      const revisar = () => {
        const r = leer();
        $("[type=submit]").disabled = !r.titulo;
        $(".ag-problema").textContent = yaEsta(canciones, r) ? "Ya tienes una canción con ese título y artista" : "";
      };
      const form = $("form");
      form.oninput = revisar;
      $("[data-atras]").onclick = () => pedir(enlace);
      form.onsubmit = (e) => {
        e.preventDefault();
        const datos = leer();
        if (!datos.titulo) return;
        esperar();
        seguir(agregar(datos), (p) => revisarDatos(datos, enlace, p));
      };
      $("[data-campo=titulo]").focus();
      canciones = await go("TodasLasCanciones").catch(() => []) || [];
      if (form.isConnected && !problema) revisar();
    }

    // 4. Esperar a que termine, con la ventana abierta o cerrada.
    function seguir(promesa, alFallar) {
      promesa.then(() => { if (abierta) cerrar(true); }).catch((e) => {
        if (abierta) alFallar(cancelado(e) ? "" : mensaje(e));
        else if (!cancelado(e)) avisar(mensaje(e));
      });
    }

    dejar = escuchar("musica:extraccion", avance);
    if (agregando) { esperar(); seguir(agregando, (p) => pedir("", p)); }
    else pedir();
  });
  dejar?.();
}
