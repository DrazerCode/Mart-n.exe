// app.js: arranque de la interfaz. Lee la dirección (#/...), dibuja la barra
// lateral y la página que corresponde, y repite cada vez que cambia la dirección.
import { buscarArea } from "./areas.js";
import { dibujarBarraLateral, abrirArea } from "./barra-lateral.js";
import { leerRuta } from "./rutas.js";
import { aplicarModo } from "./modo.js";
import { aplicarAlcance } from "./tono.js";
import { llamar, escuchar } from "./go.js";
import { paginaInicioArea, activarInicioArea } from "./paginas/inicio-area.js";
import { paginaSeccion, activarPestanas } from "./paginas/seccion.js";
import { paginaDescubridor, activarDescubridor } from "./paginas/descubridor.js";
import { paginaAjustes, activarAjustes } from "./paginas/ajustes.js";
import { paginaColeccion, activarColeccion } from "./paginas/coleccion.js";
import { paginaSonido, activarSonido } from "./paginas/sonido.js";
import { paginaAgregar, activarAgregar } from "./paginas/agregar.js";
import { paginaMetadatos, activarMetadatos } from "./paginas/metadatos.js";
import { paginaArreglos, activarArreglos } from "./paginas/arreglos.js";
import { paginaMascota, activarMascota } from "./paginas/mascota.js";
import { paginaEnsayo, activarEnsayo } from "./paginas/ensayo.js";
import { paginaCatalogo, activarCatalogo } from "./paginas/catalogo.js";
import { paginaFisicos, activarFisicos } from "./paginas/fisicos.js";
import { paginaVitrina, activarVitrina } from "./paginas/vitrina.js";
import { sonido } from "./motor-audio/sonido.js";
import { montarBarraReproduccion } from "./barra-reproduccion.js";
import { reproductor } from "./motor-audio/reproductor.js";
import { avisar } from "./aviso.js";
import { llegaronCanciones } from "./mascota/mascota.js";
import { activarTeclado } from "./teclado/atajos.js";
import { mostrarNovedades } from "./novedades/ventana.js";
import { llegaronTerminados } from "./videojuegos/premio.js";
import "./remoto-puente.js";

aplicarModo();
aplicarAlcance();
montarBarraReproduccion();
activarTeclado(); // antes que el «hashchange» de abajo: así sabe que la página va a cambiar
reproductor.registrar = async (id) => {
  await llamar("musica.Servicio.RegistrarEscucha", id);
  window.dispatchEvent(new CustomEvent("escucha")); // la mascota lleva la cuenta (mascota/vida.js)
};
// Si se desconecta la salida de audio elegida (audífonos, USB), se vuelve a la de Windows.
sonido.addEventListener("salida-perdida", (e) => avisar(`${e.detail.nombre || "La salida elegida"} se desconectó: suena por la de Windows`));

// Música que llegó por la carpeta de entrada (se avisa esté donde esté). Lo cuenta la mascota, si puede hablar.
escuchar("musica:entrada", (r) => llegaronCanciones(r.movidas) || avisar(`${r.movidas} ${r.movidas === 1 ? "canción nueva" : "canciones nuevas"} en tu Colección`));
// Terminó algo de «Agregar»: se avisa si se está en otra sección (ahí mismo ya se ve).
escuchar("musica:agregar-fin", (r) => {
  if (r.pausa) return avisar("YouTube frenó las descargas: la cola quedó en pausa");
  if (leerRuta().seccion !== "agregar") avisar(r.problema ? `No se pudo agregar «${r.titulo || "un audio"}»` : `«${r.titulo}» ya está en tu Colección`);
});
// RetroArch dio por terminado un juego: suma en la Vitrina se esté donde se esté.
escuchar("videojuegos:logros", llegaronTerminados);
// Una canción escuchada entera sale sola de «Pendientes por escuchar».
reproductor.alTerminar = (c) => llamar("musica.Servicio.QuitarDePendientes", c.id)
  .then((quitada) => { if (quitada) avisar(`«${c.titulo}» salió de Pendientes`); })
  .catch(() => {});

let version = "";
llamar("app.Servicio.InfoVersion")
  .then((v) => { version = `v${v.version} · ${v.nombre}`; mostrar(); })
  .catch(() => {}); // fuera de Wails (por ejemplo, en un navegador) no hay versión

let salirDePagina = null; // cada página puede devolver una función para "limpiar" al irse

function mostrar() {
  const ruta = leerRuta();
  const pagina = document.getElementById("pagina");
  if (salirDePagina) salirDePagina();
  salirDePagina = null;

  if (ruta.area === "ajustes") {
    pagina.innerHTML = paginaAjustes();
    salirDePagina = activarAjustes(pagina);
  } else if (ruta.area === "mascota") {
    pagina.innerHTML = paginaMascota();
    salirDePagina = activarMascota(pagina);
  } else {
    const area = buscarArea(ruta.area) || buscarArea("musica");
    ruta.area = area.id;
    abrirArea(area.id);
    const seccion = area.secciones.find((s) => s.id === ruta.seccion);
    if (area.id === "musica" && ruta.seccion === "sonido") {
      // Sonido no está en la barra lateral: se abre desde la barra de reproducción.
      pagina.innerHTML = paginaSonido();
      salirDePagina = activarSonido(pagina);
    } else if (area.id === "musica" && ruta.seccion === "metadatos" && ruta.detalle === "automatico") {
      // Lo que hizo el arreglo automático de metadatos (v0.6).
      pagina.innerHTML = paginaArreglos();
      salirDePagina = activarArreglos(pagina);
    } else if (area.id === "musica" && ruta.seccion === "metadatos") {
      // Editar metadatos de un disco: se abre desde la Colección o desde «Por arreglar».
      pagina.innerHTML = paginaMetadatos();
      salirDePagina = activarMetadatos(pagina, ruta);
    } else if (area.id === "musica" && seccion?.id === "descubridor") {
      pagina.innerHTML = paginaDescubridor();
      salirDePagina = activarDescubridor(pagina);
    } else if (area.id === "musica" && seccion?.id === "agregar") {
      pagina.innerHTML = paginaAgregar();
      salirDePagina = activarAgregar(pagina, ruta);
    } else if (area.id === "musica" && seccion?.id === "ensayo") {
      pagina.innerHTML = paginaEnsayo();
      salirDePagina = activarEnsayo(pagina, ruta);
    } else if (area.id === "musica" && seccion?.id === "coleccion") {
      pagina.innerHTML = paginaColeccion(seccion);
      salirDePagina = activarColeccion(pagina, ruta);
    } else if (area.id === "videojuegos" && seccion?.id === "catalogo") {
      pagina.innerHTML = paginaCatalogo();
      salirDePagina = activarCatalogo(pagina);
    } else if (area.id === "videojuegos" && seccion?.id === "fisicos") {
      pagina.innerHTML = paginaFisicos();
      salirDePagina = activarFisicos(pagina);
    } else if (area.id === "videojuegos" && seccion?.id === "vitrina") {
      pagina.innerHTML = paginaVitrina();
      salirDePagina = activarVitrina(pagina);
    } else {
      pagina.innerHTML = seccion ? paginaSeccion(area, seccion) : paginaInicioArea(area);
      activarPestanas(pagina);
      if (!seccion) salirDePagina = activarInicioArea(pagina, area);
    }
  }
  dibujarBarraLateral(ruta, version);
  pagina.scrollTop = 0;
}

// Una página con cambios sin guardar puede pedir que se pregunte antes de salir, por donde sea que
// se salga (barra lateral, atajos, Alt + ←): su función de salida trae «antes», que devuelve null
// si no hay nada que perder, o una promesa con la respuesta. Mientras tanto la dirección vuelve a
// la de la página, y nadie más se entera del cambio.
let preguntando = false;
window.addEventListener("hashchange", (e) => {
  const espera = preguntando || (e.oldURL && salirDePagina?.antes?.());
  if (!espera) return;
  e.stopImmediatePropagation();
  const destino = location.hash;
  history.replaceState(null, "", new URL(e.oldURL).hash);
  if (preguntando) return;
  preguntando = true;
  espera.then((si) => {
    preguntando = false;
    if (!si) return;
    salirDePagina.antes = null;
    location.hash = destino;
  });
}, true);
window.addEventListener("hashchange", mostrar);
mostrar();
mostrarNovedades().catch(() => {}); // solo la primera vez que se abre una versión nueva
