// elegir-lomo.js: ventanita para ponerle a un juego físico su lomo real. La imagen se pega, se
// arrastra o se elige; Go la endereza y, si es la carátula completa, saca la franja del lomo
// (internal/juegos/lomos.go). Devuelve true si cambió.
import { llamar } from "../go.js";
import { ventana } from "../aviso.js";
import { texto } from "../formato.js";
import { iconos } from "../iconos.js";
import { formaLomo } from "./fisicos.js";
import { consolaDe } from "./vitrina.js";

// La imagen viaja a Go en base64.
const enBase64 = (archivo) => new Promise((listo, mal) => {
  const l = new FileReader();
  l.onload = () => listo(String(l.result).split(",")[1] || "");
  l.onerror = () => mal(l.error);
  l.readAsDataURL(archivo);
});
const imagenDe = (datos) => [...(datos?.files || [])].find((a) => a.type.startsWith("image/"));

export function elegirLomo(f) {
  // La búsqueda se abre en el navegador: elegir y copiar la imagen es cosa de Martin.
  const buscar = `https://duckduckgo.com/?iax=images&ia=images&q=${encodeURIComponent(`${f.titulo} ${consolaDe(f.consola)?.nombre || ""} full cover spine`)}`;
  return ventana(`
    <form method="dialog">
      <h3>El lomo de ${texto(f.titulo)}</h3>
      <div class="pegar-lomo">
        <p>Pega aquí la imagen con <b>Ctrl + V</b>, o arrástrala</p>
        <label class="boton">Elegir archivo<input type="file" accept="image/png,image/jpeg,image/webp" hidden></label>
        <p class="apagado">Sirve el lomo solo o la carátula completa extendida</p>
      </div>
      <p role="alert"></p>
      <div class="botones">
        <a class="boton" href="${texto(buscar)}" target="_blank" rel="noopener">Buscar en internet</a>
        ${f.lomo ? `<button type="button" class="boton" data-quitar>Quitar lomo</button>` : ""}
        <button type="button" class="boton" data-cancelar>Cancelar</button>
      </div>
    </form>`, (d, cerrar) => {
    const zona = d.querySelector(".pegar-lomo"), problema = d.querySelector("[role=alert]"), archivo = d.querySelector("[type=file]");
    let ocupado = false;
    async function poner(imagen) {
      if (ocupado) return;
      if (!imagen) { problema.textContent = "Ahí no hay una imagen"; return; }
      ocupado = true;
      problema.textContent = "";
      try { await llamar("videojuegos.Servicio.PonerLomo", f.id, await enBase64(imagen), formaLomo(f.consola)); cerrar(true); }
      catch (e) { problema.textContent = e?.message || "No se pudo usar esa imagen."; }
      ocupado = false;
    }
    d.addEventListener("paste", (e) => { e.preventDefault(); poner(imagenDe(e.clipboardData)); });
    archivo.onchange = () => { if (archivo.files[0]) poner(archivo.files[0]); archivo.value = ""; };
    zona.ondragover = (e) => { e.preventDefault(); zona.classList.add("encima"); };
    zona.ondragleave = () => zona.classList.remove("encima");
    zona.ondrop = (e) => { e.preventDefault(); zona.classList.remove("encima"); poner(imagenDe(e.dataTransfer)); };
    const quitar = d.querySelector("[data-quitar]");
    if (quitar) quitar.onclick = () => llamar("videojuegos.Servicio.PonerLomo", f.id, "", 0).then(() => cerrar(true)).catch(() => { problema.textContent = "No se pudo quitar"; });
  });
}
