// Descubridor (v0.8, etapa 1 «Tus gustos»). Los datos los calcula Go
// (biblioteca/gustos.go → musica.Servicio.Descubrir):
//   - Redescubre: discos de tu colección que casi no suenan y se parecen a lo que más escuchas
//   - Para arriesgarse: discos de tu colección fuera de tu zona
//   - Favoritas olvidadas: canciones que sonaron mucho y hace meses que no
// La elección cambia cada día; «Actualizar» pide otra (se recuerda hasta que cambia el día).
import { llamar, escuchar } from "../go.js";
import { iconos } from "../iconos.js";
import { texto, numero } from "../formato.js";
import { reproductor } from "../motor-audio/reproductor.js";
import { paraReproducir, reloj } from "../coleccion/canciones.js";
import { confirmar, menuContextual } from "../aviso.js";
import { opcionesDeListas, agregarAPendientes } from "../coleccion/agregar-a-lista.js";
import { opcionKaraoke } from "../coleccion/preparar-karaoke.js";
import { ir } from "../rutas.js";

// «hace 4 meses», «hace más de un año»
function haceTiempo(unix) {
  const meses = Math.floor((Date.now() / 1000 - unix) / (30 * 86400));
  if (meses >= 12) return meses >= 24 ? `hace ${Math.floor(meses / 12)} años` : "hace más de un año";
  return meses <= 1 ? "hace un mes" : `hace ${meses} meses`;
}

const hoy = () => new Date().toDateString();
function vuelta() {
  const v = JSON.parse(localStorage.getItem("descubridor.vuelta") || "null");
  return v?.dia === hoy() ? v.n : 0;
}
const otraVuelta = () => localStorage.setItem("descubridor.vuelta", JSON.stringify({ dia: hoy(), n: vuelta() + 1 }));

export function paginaDescubridor() {
  return `
    <div class="cabecera-descubridor">
      <div>
        <h2 class="titulo-pagina">Descubridor</h2>
        <p class="apagado" id="desc-gustos"></p>
      </div>
      <button class="boton" id="desc-actualizar">${iconos.actualizar}Actualizar</button>
    </div>
    <section class="inicio-bloque" id="desc-bloque-seguras" hidden>
      <h2 class="titulo-bloque titulo-icono"><span class="icono-bloque seguro">${iconos.escudo}</span>Redescubre <span class="apagado">En tu colección, muy cerca de lo que escuchas</span></h2>
      <div class="rejilla-descubre" id="desc-seguras"></div>
    </section>
    <section class="inicio-bloque" id="desc-bloque-arriesgar" hidden>
      <h2 class="titulo-bloque titulo-icono"><span class="icono-bloque arriesgado">${iconos.dado}</span>Para arriesgarse <span class="apagado">En tu colección, fuera de tu zona</span></h2>
      <div class="rejilla-descubre tres" id="desc-arriesgar"></div>
    </section>
    <section class="inicio-bloque panel" id="desc-bloque-olvidadas" hidden>
      <h2 class="titulo-bloque titulo-icono"><span class="icono-bloque">${iconos.recuerdo}</span>Favoritas olvidadas <span class="apagado">Sonaron mucho y hace meses que no</span></h2>
      <div class="lista-top" id="desc-olvidadas"></div>
    </section>
    <p class="apagado vacio" id="desc-vacio" hidden>Agrega tu carpeta de música en <a href="#/ajustes"><u>Ajustes</u></a>.</p>`;
}

const portada = (x) => x.portada
  ? `<img src="/medios/portada/${x.portada}/300" alt="" loading="lazy">`
  : `<div class="sin-portada" style="background:${x.color || "var(--soft)"}">${iconos.nota}</div>`;

// El motivo con el nombre importante en negrita.
function motivo(r) {
  const m = texto(r.motivo);
  if (!r.motivoFuerte) return m;
  const f = texto(r.motivoFuerte);
  return m.replace(f, `<strong>${f}</strong>`);
}

function tarjeta(r, i, tipo) {
  const info = `${tipo === "segura" ? "Segura" : "Arriesgada"} · ${r.afinidad}% afinidad`;
  return `
    <article class="tarjeta-descubre panel" data-i="${i}">
      <span class="info" tabindex="0" aria-label="${info}">${iconos.info}<span class="globo" role="tooltip">${info}</span></span>
      <div class="descubre-cabeza" data-abrir>
        <div class="descubre-portada">${portada(r)}</div>
        <div class="descubre-textos">
          <div class="fila-titulo">${texto(r.titulo)}</div>
          <div class="apagado">${texto(r.artista)}${r.anio ? ` · ${r.anio}` : ""}</div>
          <span class="chip">${texto(r.etiqueta)}</span>
        </div>
      </div>
      <p class="descubre-motivo">${motivo(r)}</p>
      <div class="descubre-botones">
        <button class="boton" data-tocar>${iconos.reproducir}Reproducir</button>
        <button class="boton-redondo" data-guardar title="Guardar en Pendientes">${iconos.pendiente}</button>
      </div>
    </article>`;
}

export function activarDescubridor(raiz) {
  const $ = (id) => raiz.querySelector("#" + id);
  let datos = null;
  let ultimo = "";

  const cancionesDe = async (d) => paraReproducir(await llamar("musica.Servicio.Canciones", d.id).catch(() => []), d);
  async function tocarDisco(d) {
    const lista = await cancionesDe(d);
    if (!lista.length) return;
    if (reproductor.aleatorio) reproductor.alternarAleatorio();
    reproductor.reproducir(lista, 0);
  }

  function activarTarjetas(caja, lista) {
    caja.querySelectorAll(".tarjeta-descubre").forEach((t) => {
      const d = lista[Number(t.dataset.i)];
      t.querySelector("[data-abrir]").onclick = () => ir(`#/musica/coleccion/${d.id}`);
      t.querySelector("[data-tocar]").onclick = (e) => { confirmar(e.currentTarget); tocarDisco(d); };
      t.querySelector("[data-guardar]").onclick = (e) => { confirmar(e.currentTarget); agregarAPendientes(() => cancionesDe(d), `«${d.titulo}»`); };
      t.oncontextmenu = (e) => menuContextual(e, [
        { texto: "Reproducir disco", icono: iconos.reproducir, accion: () => tocarDisco(d) },
        { texto: "Reproducir a continuación", icono: iconos.aContinuacion, accion: async () => { reproductor.reproducirAContinuacion(await cancionesDe(d)); confirmar(t, `«${d.titulo}» sonará a continuación`); } },
        { texto: "Agregar al final de la cola", icono: iconos.alFinal, accion: async () => { reproductor.agregarAlFinal(await cancionesDe(d)); confirmar(t, `«${d.titulo}» agregado al final de la cola`); } },
        opcionKaraoke(() => cancionesDe(d), `«${d.titulo}»`, t),
        { texto: "Ver el disco", icono: iconos.coleccion, accion: () => ir(`#/musica/coleccion/${d.id}`) },
        ...opcionesDeListas(() => cancionesDe(d), `«${d.titulo}»`),
      ]);
    });
  }

  function pintarOlvidadas() {
    const l = datos?.olvidadas || [];
    const sonando = reproductor.actual?.id;
    $("desc-bloque-olvidadas").hidden = !l.length;
    $("desc-olvidadas").innerHTML = l.map((c, i) => `
      <div class="fila-top ${c.id === sonando ? "sonando" : ""}" data-i="${i}">
        <div class="mini-portada">${portada(c)}</div>
        <div class="fila-textos"><div class="fila-titulo">${texto(c.titulo)}</div><div class="apagado">${texto(c.artista)} · ${texto(c.disco)}</div></div>
        ${c.id === sonando ? `<span class="etiqueta-sonando">Sonando</span>` : ""}
        <span class="apagado">${numero(c.veces)} veces · ${haceTiempo(c.ultimaVez)}</span>
        <span class="apagado mono">${reloj(c.duracionMs)}</span>
        <button class="boton-redondo" data-tocar title="Reproducir">${iconos.reproducir}</button>
      </div>`).join("");
    $("desc-olvidadas").querySelectorAll(".fila-top").forEach((f) => {
      const i = Number(f.dataset.i);
      f.onclick = () => reproductor.reproducir(l, i);
      f.oncontextmenu = (e) => menuContextual(e, [
        { texto: "Reproducir ahora", icono: iconos.reproducir, accion: () => reproductor.reproducir(l, i) },
        { texto: "Reproducir a continuación", icono: iconos.aContinuacion, accion: () => { reproductor.reproducirAContinuacion([l[i]]); confirmar(f, `«${l[i].titulo}» sonará a continuación`); } },
        { texto: "Agregar al final de la cola", icono: iconos.alFinal, accion: () => { reproductor.agregarAlFinal([l[i]]); confirmar(f, `«${l[i].titulo}» agregada al final de la cola`); } },
        opcionKaraoke([l[i]], `«${l[i].titulo}»`, f),
        { texto: "Ver el disco", icono: iconos.coleccion, accion: () => ir(`#/musica/coleccion/${l[i].discoId}`) },
        ...opcionesDeListas(() => [l[i]], `«${l[i].titulo}»`),
      ]);
    });
  }

  function dibujar(r) {
    datos = r;
    const generos = (r.generos || []).slice(0, 4).map((g) => texto(g.nombre));
    $("desc-gustos").textContent = generos.length ? `Según tu colección: ${generos.join(" · ")}` : "";
    const seguras = r.redescubre || [], arriesgar = r.arriesgar || [];
    $("desc-bloque-seguras").hidden = !seguras.length;
    $("desc-seguras").innerHTML = seguras.map((x, i) => tarjeta(x, i, "segura")).join("");
    activarTarjetas($("desc-seguras"), seguras);
    $("desc-bloque-arriesgar").hidden = !arriesgar.length;
    $("desc-arriesgar").innerHTML = arriesgar.map((x, i) => tarjeta(x, i, "arriesgada")).join("");
    activarTarjetas($("desc-arriesgar"), arriesgar);
    pintarOlvidadas();
    $("desc-vacio").hidden = !!(seguras.length || arriesgar.length || r.olvidadas?.length);
  }

  const cargar = () => llamar("musica.Servicio.Descubrir", vuelta()).then((r) => {
    const json = JSON.stringify(r);
    if (json === ultimo || !raiz.isConnected) return;
    ultimo = json;
    dibujar(r);
  }).catch(() => {});

  $("desc-actualizar").onclick = (e) => { confirmar(e.currentTarget); otraVuelta(); cargar(); };
  cargar();
  reproductor.addEventListener("cambio", pintarOlvidadas);
  const dejar = escuchar("musica:cambio", cargar);
  return () => { reproductor.removeEventListener("cambio", pintarOlvidadas); dejar?.(); };
}
