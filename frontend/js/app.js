// app.js: arranque de la interfaz. Lee la dirección (#/...), dibuja la barra
// lateral y la página que corresponde, y repite cada vez que cambia la dirección.
import { buscarArea } from "./areas.js";
import { dibujarBarraLateral, abrirArea } from "./barra-lateral.js";
import { leerRuta } from "./rutas.js";
import { aplicarModo } from "./modo.js";
import { llamar } from "./go.js";
import { paginaInicioArea } from "./paginas/inicio-area.js";
import { paginaSeccion, activarPestanas } from "./paginas/seccion.js";
import { paginaAjustes, activarAjustes } from "./paginas/ajustes.js";

aplicarModo();

let version = "";
llamar("app.Servicio.InfoVersion")
  .then((v) => { version = `v${v.version} · ${v.nombre}`; mostrar(); })
  .catch(() => {}); // fuera de Wails (por ejemplo, en un navegador) no hay versión

function mostrar() {
  const ruta = leerRuta();
  const pagina = document.getElementById("pagina");

  if (ruta.area === "ajustes") {
    pagina.innerHTML = paginaAjustes();
    activarAjustes(pagina);
  } else {
    const area = buscarArea(ruta.area) || buscarArea("musica");
    ruta.area = area.id;
    abrirArea(area.id);
    const seccion = area.secciones.find((s) => s.id === ruta.seccion);
    pagina.innerHTML = seccion ? paginaSeccion(area, seccion) : paginaInicioArea(area);
    activarPestanas(pagina);
  }
  dibujarBarraLateral(ruta, version);
  pagina.scrollTop = 0;
}

window.addEventListener("hashchange", mostrar);
mostrar();
