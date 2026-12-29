// Página de inicio de un área: banner con el color y el nombre del área.
// Música agrega (datos de musica.Servicio.Inicio):
//   - en el banner: saludo, «Seguir escuchando», «Aleatorio», tres cifras y un abanico de
//     portadas al estilo Cover Flow (al centro el último disco escuchado; clic = abrir el disco)
//   - Escuchado últimamente: los últimos discos que sonaron
//   - Agregados recientemente: los discos más nuevos de la colección
//   - Lo más escuchado: las canciones que más sonaron en 30 días
//   - Las más ensayadas (0.10.1): las del Cancionero con más tiempo en 30 días
// Las cifras de ensayo (semana y racha) van en el banner. Lo que no tiene datos no se muestra.
// Clic en una portada abre el disco en Colección; su botón ▶ lo hace sonar.
import { opcionKaraoke } from "../coleccion/preparar-karaoke.js";
import { llamar, escuchar } from "../go.js";
import { filaArreglado, filaRevisar, conectarFilas, htmlAvance, seguirArreglo } from "../coleccion/arreglos.js";
import { numero, texto, hace, horas, duracionLarga } from "../formato.js";
import { iconos } from "../iconos.js";
import { reproductor } from "../motor-audio/reproductor.js";
import { paraReproducir, reloj } from "../coleccion/canciones.js";
import { confirmar, menuContextual } from "../aviso.js";
import { opcionesDeListas } from "../coleccion/agregar-a-lista.js";
import { htmlCorazon } from "../favoritos.js";
import { ir } from "../rutas.js";
import { abrirHoja } from "../ensayo/abrir-cancionero.js";
import { tiempoEnsayo } from "../ensayo/tiempo-ensayo.js";

// Dibujo de fondo del banner de Música (como en las maquetas): un vinilo con sus surcos
// asomando por la derecha, barras de ecualizador y una nota. Va en el color del texto del
// banner, muy suave, detrás del abanico.
const corchea = (x, y, k = 1) => `
  <g transform="translate(${x} ${y}) scale(${k})">
    <ellipse cx="0" cy="0" rx="13" ry="9.5" transform="rotate(-22)"/>
    <path d="M11 -3V-62c6 10 22 14 22 32" fill="none" stroke="currentColor" stroke-width="5.5" stroke-linecap="round"/>
  </g>`;
const corcheas = (x, y, k = 1) => `
  <g transform="translate(${x} ${y}) scale(${k})">
    <ellipse cx="0" cy="0" rx="13" ry="9.5" transform="rotate(-22)"/>
    <ellipse cx="44" cy="-8" rx="13" ry="9.5" transform="rotate(-22 44 -8)"/>
    <path d="M11 -3V-60M55 -11V-68" fill="none" stroke="currentColor" stroke-width="5.5" stroke-linecap="round"/>
    <path d="M9 -64L57 -72V-58L9 -50Z"/>
  </g>`;
const FONDO_MUSICA = `
  <svg class="banner-fondo" viewBox="0 0 1000 260" preserveAspectRatio="xMaxYMid meet" aria-hidden="true">
    <g fill="none" stroke="currentColor" stroke-width="2.5">
      <circle cx="905" cy="130" r="250"/><circle cx="905" cy="130" r="212"/><circle cx="905" cy="130" r="174"/>
      <circle cx="905" cy="130" r="136"/><circle cx="905" cy="130" r="100"/>
    </g>
    <circle cx="905" cy="130" r="56" fill="currentColor"/>
    <circle cx="905" cy="130" r="7" class="vinilo-hoyo"/>
    <g fill="currentColor">
      <rect x="392" y="196" width="11" height="64" rx="5.5"/><rect x="414" y="160" width="11" height="100" rx="5.5"/>
      <rect x="436" y="214" width="11" height="46" rx="5.5"/><rect x="458" y="138" width="11" height="122" rx="5.5"/>
      <rect x="480" y="182" width="11" height="78" rx="5.5"/>
      ${corcheas(520, 96, 1.1)}
      ${corchea(350, 120, 0.9)}
      ${corchea(610, 236, 0.75)}
      ${corcheas(250, 236, 0.7)}
    </g>
  </svg>`;

export function paginaInicioArea(area) {
  const hora = new Date().getHours();
  const saludo = hora < 6 ? "Buenas noches" : hora < 12 ? "Buenos días" : hora < 20 ? "Buenas tardes" : "Buenas noches";
  if (area.id !== "musica") {
    return `
      <section class="banner" style="--color-area:${area.color};--sobre-area:${area.sobreColor}">
        <h1>${area.nombre}</h1>
        <p>${saludo}, Martin.</p>
      </section>`;
  }
  return `
    <section class="banner banner-musica" style="--color-area:${area.color};--sobre-area:${area.sobreColor}">
      ${FONDO_MUSICA}
      <div class="banner-texto">
        <h1>${area.nombre}</h1>
        <p id="saludo">${saludo}, Martin.</p>
        <div class="banner-botones">
          <button class="boton-banner lleno" id="seguir" hidden>${iconos.reproducir}Seguir escuchando</button>
          <button class="boton-banner" id="aleatorio" hidden>${iconos.aleatorio}Aleatorio</button>
        </div>
        <div class="cifras" id="cifras"></div>
      </div>
      <div class="abanico" id="abanico" aria-label="Discos recientes"></div>
    </section>
    <section class="inicio-bloque" id="bloque-recientes" hidden>
      <h2 class="titulo-bloque">Escuchado últimamente</h2>
      <div class="fila-portadas" id="recientes"></div>
    </section>
    <section class="inicio-bloque" id="bloque-agregados" hidden>
      <h2 class="titulo-bloque">Agregados recientemente</h2>
      <div class="fila-portadas" id="agregados"></div>
    </section>
    <div class="inicio-pareja">
      <section class="inicio-bloque panel" id="bloque-top" hidden>
        <h2 class="titulo-bloque">Lo más escuchado <span class="apagado">últimos 30 días</span></h2>
        <div class="lista-top" id="top"></div>
      </section>
      <section class="inicio-bloque panel" id="bloque-ensayadas" hidden>
        <h2 class="titulo-bloque">Las más ensayadas <span class="apagado">últimos 30 días</span></h2>
        <div class="lista-top" id="ensayadas"></div>
      </section>
    </div>
    <section class="inicio-bloque panel" id="bloque-arreglar" hidden>
      <div class="bloque-cabecera"><h2 class="titulo-bloque">Metadatos <span class="apagado" id="arreglar-resumen"></span></h2>
        <button class="boton chico" id="arreglar-todo">Ver todo</button></div>
      <div id="arreglar-avance"></div>
      <div class="lista-top" id="arreglar"></div>
    </section>
    <p class="apagado vacio" id="sin-musica" hidden>Agrega tu carpeta de música en <a href="#/ajustes"><u>Ajustes</u></a>.</p>`;
}

export function activarInicioArea(raiz, area) {
  if (area.id !== "musica") return;
  const $ = (id) => raiz.querySelector("#" + id);
  let datos = null;

  const tarjeta = (d, detalle) => `
    <div class="tarjeta-disco" data-disco="${d.id}" title="${texto(d.titulo)} · ${texto(d.artista)}">
      <div class="tarjeta-portada">${portada(d)}
        <button class="boton-redondo acento tocar" data-tocar title="Reproducir ${texto(d.titulo)}">${iconos.reproducir}</button>
      </div>
      <div class="tarjeta-titulo">${texto(d.titulo)}</div>
      <div class="apagado">${texto(detalle)}</div>
    </div>`;

  function dibujar(r) {
    datos = r;
    const hay = r.canciones > 0;
    $("sin-musica").hidden = hay;
    $("aleatorio").hidden = !hay;
    $("seguir").hidden = !r.ultimaCancion;
    if (r.artistaSemana) $("saludo").textContent = `${$("saludo").textContent.split(".")[0]}. Esta semana sonó mucho ${r.artistaSemana}.`;

    const cifra = (valor, nombre) => `<div class="cifra"><strong>${valor}</strong><span>${nombre}</span></div>`;
    pintarAbanico([...(r.recientes || []), ...(r.agregados || [])]);
    const cifraEnsayo = (valor, nombre) => `<button class="cifra" data-ensayo title="Abrir Ensayo"><strong>${valor}</strong><span>${nombre}</span></button>`;
    $("cifras").innerHTML = (hay
      ? cifra(numero(r.canciones), "canciones") + cifra(numero(r.discos), "discos") + cifra(horas(r.segundosSemana), "escuchadas esta semana")
      : "") + (r.ensayoSemana >= 60 ? cifraEnsayo(horas(r.ensayoSemana), "de ensayo esta semana") : "")
      + (r.racha ? cifraEnsayo(`${r.racha} ${r.racha === 1 ? "día" : "días"}`, "de racha") : "");
    $("cifras").querySelectorAll("[data-ensayo]").forEach((b) => { b.onclick = () => ir("#/musica/ensayo"); });

    const recientes = r.recientes || [], agregados = r.agregados || [], top = r.masEscuchadas || [];
    $("bloque-recientes").hidden = !recientes.length;
    $("recientes").innerHTML = recientes.map((d) => tarjeta(d, hace(d.cuando))).join("");
    $("bloque-agregados").hidden = !agregados.length;
    $("agregados").innerHTML = agregados.map((d) => tarjeta(d, d.artista)).join("");
    $("bloque-top").hidden = !top.length;
    pintarEnsayadas(r.masEnsayadas || []);
    pintarTop();
    activarTarjetas([...recientes, ...agregados]);
  }

  // Abanico: hasta 7 discos (sin repetir). El más reciente al centro y los demás
  // alternando a derecha e izquierda, girados como en el Cover Flow de la Colección.
  function pintarAbanico(lista) {
    const vistos = new Set();
    const discos = lista.filter((d) => !vistos.has(d.id) && vistos.add(d.id)).slice(0, 7);
    const lugar = [0, 1, -1, 2, -2, 3, -3];
    $("abanico").innerHTML = discos.map((d, i) => {
      const k = lugar[i];
      const giro = k === 0 ? 0 : k < 0 ? 55 : -55;
      return `<button class="tapa-abanico ${k === 0 ? "centro" : ""} ${Math.abs(k) >= 2 ? "lejos" : ""}" data-disco="${d.id}" title="${texto(d.titulo)} · ${texto(d.artista)}"
        style="--x:${k * 62}px;--giro:${giro}deg;--z:${k === 0 ? 60 : 0}px;z-index:${10 - Math.abs(k)}">${portada(d)}</button>`;
    }).join("");
    $("abanico").querySelectorAll("[data-disco]").forEach((b) => {
      b.onclick = () => ir(`#/musica/coleccion/${b.dataset.disco}`);
    });
  }

  function pintarEnsayadas(lista) {
    $("bloque-ensayadas").hidden = !lista.length;
    $("ensayadas").innerHTML = lista.map((c, i) => `
      <div class="fila-top" data-i="${i}">
        <span class="num mono">${i + 1}</span>
        <div class="mini-portada">${portada(c)}</div>
        <div class="fila-textos"><div class="fila-titulo">${texto(c.titulo)}</div><div class="apagado">${texto(c.artista)}</div></div>
        <span class="apagado mono">${duracionLarga(c.segundos * 1000)}</span>
      </div>`).join("");
    $("ensayadas").querySelectorAll(".fila-top").forEach((f) => { f.onclick = () => abrirHoja(lista[Number(f.dataset.i)].hoja); });
  }

  function pintarTop() {
    const top = datos?.masEscuchadas || [];
    const sonando = reproductor.actual?.id;
    $("top").innerHTML = top.map((c, i) => `
      <div class="fila-top ${c.id === sonando ? "sonando" : ""}" data-i="${i}">
        <span class="num mono">${i + 1}</span>
        <div class="mini-portada">${portada(c)}</div>
        <div class="fila-textos"><div class="fila-titulo">${texto(c.titulo)}</div><div class="apagado">${texto(c.artista)} · ${texto(c.disco)}</div></div>
        ${c.id === sonando ? `<span class="etiqueta-sonando">Sonando</span>` : ""}
        ${htmlCorazon(c)}
        <span class="apagado mono">${numero(c.veces)} ${c.veces === 1 ? "vez" : "veces"}</span>
        <span class="apagado mono">${reloj(c.duracionMs)}</span>
        <button class="boton-redondo" data-tocar title="Reproducir">${iconos.reproducir}</button>
      </div>`).join("");
    $("top").querySelectorAll(".fila-top").forEach((f) => {
      const i = Number(f.dataset.i);
      // Suenan las del ranking en orden, desde la elegida.
      f.onclick = () => reproductor.reproducir(top, i);
      f.oncontextmenu = (e) => menuContextual(e, [
        { texto: "Reproducir ahora", icono: iconos.reproducir, accion: () => reproductor.reproducir(top, i) },
        { texto: "Reproducir a continuación", icono: iconos.aContinuacion, accion: () => { reproductor.reproducirAContinuacion([top[i]]); confirmar(f, `«${top[i].titulo}» sonará a continuación`); } },
        { texto: "Agregar al final de la cola", icono: iconos.alFinal, accion: () => { reproductor.agregarAlFinal([top[i]]); confirmar(f, `«${top[i].titulo}» agregada al final de la cola`); } },
        opcionKaraoke([top[i]], `«${top[i].titulo}»`, f),
        { texto: "Ver el disco", icono: iconos.coleccion, accion: () => ir(`#/musica/coleccion/${top[i].discoId}`) },
        ...opcionesDeListas(() => [top[i]], `«${top[i].titulo}»`, top[i]),
      ]);
    });
  }

  function activarTarjetas(discos) {
    raiz.querySelectorAll(".tarjeta-disco").forEach((t) => {
      const d = discos.find((x) => x.id === Number(t.dataset.disco));
      t.onclick = (e) => {
        if (e.target.closest("[data-tocar]")) return tocarDisco(d, 0);
        ir(`#/musica/coleccion/${d.id}`);
      };
      t.oncontextmenu = (e) => menuContextual(e, [
        { texto: "Reproducir disco", icono: iconos.reproducir, accion: () => tocarDisco(d, 0) },
        { texto: "Reproducir a continuación", icono: iconos.aContinuacion, accion: async () => { reproductor.reproducirAContinuacion(await cancionesDe(d)); confirmar(t, `«${d.titulo}» sonará a continuación`); } },
        { texto: "Agregar al final de la cola", icono: iconos.alFinal, accion: async () => { reproductor.agregarAlFinal(await cancionesDe(d)); confirmar(t, `«${d.titulo}» agregado al final de la cola`); } },
        opcionKaraoke(() => cancionesDe(d), `«${d.titulo}»`, t),
        { texto: "Ver el disco", icono: iconos.coleccion, accion: () => ir(`#/musica/coleccion/${d.id}`) },
        ...opcionesDeListas(() => cancionesDe(d), `«${d.titulo}»`),
      ]);
    });
  }

  const cancionesDe = async (d) => paraReproducir(await llamar("musica.Servicio.Canciones", d.id).catch(() => []), d);

  async function tocarDisco(d, inicio) {
    const lista = await cancionesDe(d);
    if (!lista.length) return;
    if (reproductor.aleatorio) reproductor.alternarAleatorio();
    reproductor.reproducir(lista, Math.min(inicio, lista.length - 1));
  }

  // Seguir escuchando: el disco de la última canción, desde la que venía después.
  $("seguir").onclick = async () => {
    if (!datos?.ultimoDisco) return;
    const disco = (await llamar("musica.Servicio.Discos").catch(() => [])).find((d) => d.id === datos.ultimoDisco);
    if (!disco) return;
    const lista = await cancionesDe(disco);
    const i = lista.findIndex((c) => c.id === datos.ultimaCancion);
    tocarDisco(disco, i < 0 || i + 1 >= lista.length ? Math.max(i, 0) : i + 1);
  };

  $("aleatorio").onclick = async () => {
    const todas = await llamar("musica.Servicio.TodasLasCanciones").catch(() => []);
    if (!todas.length) return;
    if (!reproductor.aleatorio) reproductor.alternarAleatorio();
    reproductor.reproducir(todas, Math.floor(Math.random() * todas.length));
  };

  // Metadatos (v0.6, 0.5.5): el arreglo automático revisa la colección solo. Aquí se ve
  // cómo va, los discos para revisar y los últimos arreglados (con «Deshacer»).
  let estadoArreglo = null;
  async function pintarArreglar(pedirLista = true) {
    if (!estadoArreglo) estadoArreglo = await llamar("musica.Servicio.EstadoArregloAutomatico").catch(() => null);
    if (pedirLista) {
      resumenArreglo = await llamar("musica.Servicio.Arreglos").catch(() => resumenArreglo);
      nPortadas = (await llamar("musica.Servicio.Mejoras").catch(() => null))?.length ?? nPortadas;
    }
    if (!raiz.isConnected || !$("bloque-arreglar")) return; // ya se pasó a otra página
    const r = resumenArreglo || { arreglados: [], revisar: [] };
    const avance = htmlAvance(estadoArreglo, r);
    $("bloque-arreglar").hidden = !(estadoArreglo?.andando || estadoArreglo?.problema || r.arreglados.length || r.revisar.length || nPortadas);
    $("arreglar-resumen").textContent = [
      r.arreglados.length && `${numero(r.arreglados.length)} ${r.arreglados.length === 1 ? "disco arreglado" : "discos arreglados"}`,
      r.revisar.length && `${numero(r.revisar.length)} para revisar`,
      nPortadas && `${numero(nPortadas)} ${nPortadas === 1 ? "portada mejorada" : "portadas mejoradas"}`,
    ].filter(Boolean).join(" · ");
    $("arreglar-avance").innerHTML = avance;
    if (!pedirLista) return;
    $("arreglar").innerHTML = [...r.revisar.slice(0, 3).map(filaRevisar), ...r.arreglados.slice(0, Math.max(2, 5 - r.revisar.length)).map(filaArreglado)].join("");
    conectarFilas($("arreglar"), () => pintarArreglar());
  }
  let resumenArreglo = null;
  let nPortadas = 0;
  $("arreglar-todo").onclick = (e) => { confirmar(e.currentTarget); ir("#/musica/metadatos/automatico"); };
  const dejarArreglo = seguirArreglo(escuchar, (e, lista) => { estadoArreglo = e; pintarArreglar(lista); });

  // Solo se redibuja si algo cambió de verdad: rehacer las portadas en cada aviso
  // (el arreglo automático manda uno por disco) trababa el desplazamiento.
  let ultimo = "";
  const cargar = () => {
    // Al venir de Ensayo, primero termina de guardarse el último tiempo.
    tiempoEnsayo.guardado.then(() => llamar("musica.Servicio.Inicio")).then((r) => {
      const json = JSON.stringify(r);
      if (json === ultimo || !raiz.isConnected) return;
      ultimo = json;
      dibujar(r);
    }).catch(() => {});
    pintarArreglar();
  };
  cargar();
  reproductor.addEventListener("cambio", pintarTop);
  const dejarDeEscuchar = escuchar("musica:cambio", cargar);
  return () => { reproductor.removeEventListener("cambio", pintarTop); dejarDeEscuchar?.(); dejarArreglo?.(); };
}

function portada(d) {
  return d.portada
    ? `<img src="/medios/portada/${d.portada}/300" alt="" loading="lazy">`
    : `<div class="sin-portada" style="background:${d.color || "var(--soft)"}">${iconos.nota}</div>`;
}
