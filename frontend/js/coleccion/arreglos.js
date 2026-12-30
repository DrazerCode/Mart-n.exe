// Arreglo automático de metadatos (v0.6, 0.5.5): filas y acciones comunes al
// bloque del inicio de Música y a la página #/musica/metadatos/automatico.
//
// Go revisa la colección en segundo plano (internal/musica/arreglo.go) y avisa con
// el evento «musica:arreglo». Aquí solo se muestra y se deshace.
import { llamar } from "../go.js";
import { iconos } from "../iconos.js";
import { texto, hace } from "../formato.js";
import { avisar, confirmar } from "../aviso.js";
import { ir } from "../rutas.js";

const OTRO_ARTISTA = "Según el archivo: "; // NotaOtroArtista, en internal/biblioteca/nombres.go
const ETIQUETA = { dudoso: "Dudoso", sin_resultado: "No encontrado" };

function miniPortada(a) {
  return a.portada
    ? `<img src="/medios/portada/${a.portada}/300" alt="" loading="lazy">`
    : `<div class="sin-portada" style="background:var(--soft)">${iconos.nota}</div>`;
}

// Fila de un disco arreglado: cómo quedó, cómo se llamaba antes y «Deshacer».
export function filaArreglado(a) {
  const cambioNombre = a.antesTitulo && (a.antesTitulo !== a.titulo || a.antesArtista !== a.artista);
  const detalle = [
    cambioNombre ? `antes: ${a.antesTitulo} · ${a.antesArtista}` : "",
    `${a.cambios} ${a.cambios === 1 ? "cambio" : "cambios"}${a.portadaCambiada ? " · portada nueva" : ""}${a.nota ? ` · ${a.nota}` : ""}`,
    hace(a.fecha),
  ].filter(Boolean).join(" · ");
  return `<div class="fila-top fila-arreglo" data-disco="${a.disco}" data-arreglo="${a.id}">
    <div class="mini-portada">${miniPortada(a)}</div>
    <div class="fila-textos"><div class="fila-titulo">${texto(a.titulo)} <span class="apagado">· ${texto(a.artista)}</span></div>
      <div class="apagado">${texto(detalle)}</div></div>
    <button class="boton chico" data-deshacer title="Volver a como estaba">${iconos.restablecer}Deshacer</button>
  </div>`;
}

// Fila de un disco para revisar: «Revisar» abre el editor; ✕ lo quita de la lista.
export function filaRevisar(a) {
  return `<div class="fila-top fila-arreglo" data-disco="${a.disco}" data-arreglo="${a.id}">
    <div class="mini-portada">${miniPortada(a)}</div>
    <div class="fila-textos"><div class="fila-titulo">${texto(a.titulo)} <span class="apagado">· ${texto(a.artista)}</span></div>
      <div class="apagado">${texto(a.nota?.startsWith(OTRO_ARTISTA) ? `¿Es de «${a.nota.slice(OTRO_ARTISTA.length)}»? Lo dice el nombre del archivo` : a.estado === "dudoso" && a.nota ? `¿Será «${a.nota}»? · ${a.coincidencia} %` : "MusicBrainz no lo conoce")}</div></div>
    <span class="etiqueta-falta">${ETIQUETA[a.estado] || ""}</span>
    <button class="boton chico" data-revisar>${iconos.editar}Revisar</button>
    <button class="md-revertir" data-ignorar title="Quitar de la lista" aria-label="Quitar ${texto(a.titulo)} de la lista">${iconos.quitar}</button>
  </div>`;
}

// Conecta los botones de las filas de una caja. alCambiar: volver a pedir la lista.
export function conectarFilas(caja, alCambiar) {
  caja.querySelectorAll(".fila-arreglo").forEach((f) => {
    const id = Number(f.dataset.arreglo);
    f.onclick = () => ir(`#/musica/metadatos/${f.dataset.disco}`);
    f.querySelector("[data-deshacer]")?.addEventListener("click", async (e) => {
      e.stopPropagation();
      const b = e.currentTarget;
      b.disabled = true;
      try {
        const r = await llamar("musica.Servicio.DeshacerArreglo", id);
        if (r.errores?.length) avisar(r.errores[0]);
        else confirmar(b, "Disco devuelto a como estaba");
        alCambiar();
      } catch (err) {
        avisar(err?.message || "No se pudo deshacer");
        b.disabled = false;
      }
    });
    f.querySelector("[data-revisar]")?.addEventListener("click", (e) => {
      e.stopPropagation();
      confirmar(e.currentTarget);
      ir(`#/musica/metadatos/${f.dataset.disco}`);
    });
    f.querySelector("[data-ignorar]")?.addEventListener("click", async (e) => {
      e.stopPropagation();
      await llamar("musica.Servicio.IgnorarArreglo", id).catch(() => {});
      window.dispatchEvent(new CustomEvent("arreglo-a-mano")); // la mascota: hábito «Cuidar la colección»
      confirmar(null, "Quitado de la lista");
      alCambiar();
    });
  });
}

// Texto y barra del avance. e: EstadoArreglo de Go.
export function htmlAvance(e, resumen) {
  if (e?.andando && e.total) {
    const pct = Math.round(100 * e.hechos / e.total);
    return `<div class="arreglo-avance"><span class="md-girando" aria-hidden="true"></span>
      <span>Arreglando la colección · ${e.hechos} de ${e.total}${e.actual ? ` · <span class="apagado">${texto(e.actual)}</span>` : ""}</span>
      <i style="--avance:${pct}%"></i></div>`;
  }
  if (e?.problema) return `<div class="arreglo-avance"><span class="apagado">${texto(e.problema)}</span></div>`;
  if (e && !e.activo) return `<div class="arreglo-avance"><span class="apagado">El arreglo automático está apagado (Ajustes).</span></div>`;
  if (resumen && resumen.total && resumen.revisados >= resumen.total) return `<div class="arreglo-avance"><span class="apagado">Toda la colección está revisada.</span></div>`;
  return "";
}

// Escucha los avisos de Go y llama a pintar(estado, cambioLista) sin pedir la lista a cada rato.
export function seguirArreglo(escuchar, pintar) {
  let reloj = null;
  let antes = null;
  return escuchar("musica:arreglo", (e) => {
    const terminó = antes?.andando && !e.andando;
    const cambioLista = terminó || e.hechos !== antes?.hechos || (e.cambio && !antes?.cambio);
    antes = e;
    pintar(e, false);
    if (cambioLista) {
      clearTimeout(reloj);
      reloj = setTimeout(() => pintar(e, true), terminó ? 0 : 1500);
    }
  });
}
