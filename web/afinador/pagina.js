// pagina.js: arranca el Afinador del Remoto en su página propia.
import { activarAfinador } from "./remoto/afinador.js";
import { leerPlantillas } from "./js/ensayo/afinaciones.js";

const oscuro = matchMedia("(prefers-color-scheme: dark)");
const aplicarModo = () => { document.documentElement.dataset.modo = oscuro.matches ? "oscuro" : "claro"; };
aplicarModo();
oscuro.addEventListener("change", aplicarModo);

// Las plantillas propias llegan en la dirección (#plantillas=…) desde el Remoto. Se revisan,
// se guardan en el teléfono y se borran de la dirección.
const datos = new URLSearchParams(location.hash.slice(1)).get("plantillas");
if (datos) {
  const plantillas = leerPlantillas(datos);
  if (plantillas.length) localStorage.setItem("afinador.plantillas", JSON.stringify(plantillas));
  history.replaceState(null, "", location.pathname);
}

// Aquí no suena música. El micrófono se abre con un toque: iOS lo pide así para el audio.
let apagar = null;
const encender = () => { apagar ??= activarAfinador(document.getElementById("ensayo"), { sonando: () => false, pausar: () => {} }, { abrirSolo: false }); };
encender();
// Al salir de la página se suelta el micrófono; al volver, espera otro toque.
document.addEventListener("visibilitychange", () => {
  if (!document.hidden) return encender();
  apagar?.();
  apagar = null;
});
