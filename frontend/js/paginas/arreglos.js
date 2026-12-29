// Página Arreglo automático (#/musica/metadatos/automatico), v0.6 (0.5.5).
//
// Todo lo que el arreglo automático hizo: discos para revisar (con «Revisar uno
// por uno», que abre el asistente) y discos arreglados, cada uno con «Deshacer».
import { llamar, escuchar } from "../go.js";
import { iconos } from "../iconos.js";
import { numero } from "../formato.js";
import { confirmar } from "../aviso.js";
import { ir } from "../rutas.js";
import { filaMejora, conectarMejoras, htmlAvancePortadas } from "../coleccion/portadas.js";
import { filaArreglado, filaRevisar, conectarFilas, htmlAvance, seguirArreglo } from "../coleccion/arreglos.js";

export function paginaArreglos() {
  return `
    <button class="volver" id="ar-volver">${iconos.volver}Volver a Música</button>
    <header class="cabecera-coleccion">
      <div>
        <h2 class="titulo-pagina">Metadatos</h2>
        <p class="apagado" id="ar-sub"></p>
      </div>
    </header>
    <div id="ar-avance"></div>
    <section class="panel inicio-bloque" id="ar-bloque-revisar" hidden>
      <div class="bloque-cabecera"><h2 class="titulo-bloque">Para revisar <span class="apagado" id="ar-n-revisar"></span></h2>
        <button class="boton chico principal" id="ar-uno-por-uno">${iconos.varita}Revisar uno por uno</button></div>
      <div class="lista-top" id="ar-revisar"></div>
    </section>
    <section class="panel inicio-bloque" id="ar-bloque-arreglados" hidden>
      <h2 class="titulo-bloque">Arreglados <span class="apagado" id="ar-n-arreglados"></span></h2>
      <div class="lista-top" id="ar-arreglados"></div>
    </section>
    <section class="panel inicio-bloque" id="ar-bloque-portadas" hidden>
      <h2 class="titulo-bloque">Portadas mejoradas <span class="apagado" id="ar-n-portadas"></span></h2>
      <div id="ar-avance-portadas"></div>
      <div class="lista-top" id="ar-portadas"></div>
    </section>
    <p class="apagado vacio" id="ar-vacio" hidden>Todavía no hay discos revisados.</p>`;
}

export function activarArreglos(raiz) {
  const $ = (id) => raiz.querySelector("#" + id);
  let salio = false; // ya se pasó a otra página: lo que llegue tarde de Go no se dibuja
  let estado = null;
  $("ar-volver").onclick = () => ir("#/musica");
  $("ar-uno-por-uno").onclick = (e) => { confirmar(e.currentTarget); ir("#/musica/metadatos/arreglar"); };

  async function pintar(pedirLista = true) {
    if (!estado) estado = await llamar("musica.Servicio.EstadoArregloAutomatico").catch(() => null);
    const r = pedirLista ? await llamar("musica.Servicio.Arreglos").catch(() => null) : null;
    if (salio) return;
    $("ar-avance").innerHTML = htmlAvance(estado, r);
    if (!r) return;
    $("ar-sub").textContent = `${numero(r.revisados)} de ${numero(r.total)} discos revisados`;
    $("ar-bloque-revisar").hidden = !r.revisar.length;
    $("ar-n-revisar").textContent = numero(r.revisar.length);
    $("ar-revisar").innerHTML = r.revisar.map(filaRevisar).join("");
    $("ar-bloque-arreglados").hidden = !r.arreglados.length;
    $("ar-n-arreglados").textContent = numero(r.arreglados.length);
    $("ar-arreglados").innerHTML = r.arreglados.map(filaArreglado).join("");
    $("ar-vacio").hidden = !!(r.revisar.length || r.arreglados.length || $("ar-portadas").children.length);
    conectarFilas(raiz, () => pintar());
  }

  let estadoPortadas = null;
  async function pintarPortadas(pedirLista = true) {
    if (!estadoPortadas) estadoPortadas = await llamar("musica.Servicio.EstadoPortadas").catch(() => null);
    const lista = pedirLista ? await llamar("musica.Servicio.Mejoras").catch(() => null) : null;
    if (salio) return;
    $("ar-avance-portadas").innerHTML = htmlAvancePortadas(estadoPortadas);
    if (!lista) {
      $("ar-bloque-portadas").hidden = !estadoPortadas?.andando && $("ar-portadas").children.length === 0;
      return;
    }
    $("ar-bloque-portadas").hidden = !lista.length && !estadoPortadas?.andando;
    $("ar-n-portadas").textContent = numero(lista.length);
    $("ar-portadas").innerHTML = lista.map(filaMejora).join("");
    if (lista.length) $("ar-vacio").hidden = true;
    conectarMejoras($("ar-portadas"), () => pintarPortadas());
  }

  pintar();
  pintarPortadas();
  const fuera = seguirArreglo(escuchar, (e, lista) => { estado = e; pintar(lista); });
  let reloj = null;
  const fueraPortadas = escuchar("musica:portadas", (e) => {
    const terminó = estadoPortadas?.andando && !e.andando;
    const cambió = e.mejoradas !== estadoPortadas?.mejoradas;
    estadoPortadas = e;
    pintarPortadas(false);
    if (terminó || cambió) {
      clearTimeout(reloj);
      reloj = setTimeout(() => pintarPortadas(true), terminó ? 0 : 1500);
    }
  });
  return () => { salio = true; fuera?.(); fueraPortadas?.(); clearTimeout(reloj); };
}
