// inicio.js: el Inicio de Música, lo que se ve al abrir la app: el banner con las portadas, los
// últimos discos agregados, los accesos rápidos y lo más escuchado.
import { iconos } from "./js/iconos.js";
import { duracionLarga } from "./js/formato.js";
import { abrirConexion, irA } from "./app.js";
import { aparato, estado } from "./estado.js";
import { $, avisar, cuenta, fondo, leer, leerDiscos, portadaURL, texto } from "./remoto/comun.js";
import { abrirDetalle, abrirDisco, clicEnFila, discosDeLaColeccion, filaCancion } from "./remoto/coleccion.js";

$("banner-icono").innerHTML = iconos.nota;

const ACCESOS = [
  { icono: iconos.ensayo, nombre: "Afinador", hacer: () => irA("ensayo", "afinador") },
  { icono: iconos.metronomo, nombre: "Metrónomo", hacer: () => irA("ensayo", "metronomo") },
  { icono: iconos.corazon, nombre: "Favoritas", hacer: abrirFavoritas },
  { icono: iconos.descargar, nombre: `En este ${aparato}`, hacer: () => irA("guardado") },
];
$("accesos").innerHTML = ACCESOS.map((a, i) => `<button data-acceso="${i}">${a.icono}<span>${a.nombre}</span></button>`).join("");
$("accesos").onclick = (e) => ACCESOS[e.target.closest("[data-acceso]")?.dataset.acceso]?.hacer();

async function abrirFavoritas() {
  try {
    const l = (await leer("listas")).find((x) => x.tipo === "favoritas");
    abrirDetalle({
      clave: `lista:${l.id}`, titulo: l.nombre, portadas: l.portadas, icono: iconos.corazon, lista: l,
      datos: (cs) => `${cuenta(cs.length)} · ${duracionLarga(cs.reduce((s, c) => s + (c.duracionMs || 0), 0))}`,
      cargar: async () => (await leer(`lista/${l.id}`)) || [],
    });
  } catch { avisar("No se pudieron leer las favoritas"); }
}

let masEscuchadas = [];
export async function mostrarInicio() {
  discosDeLaColeccion().catch(() => {}); // para que abrir un disco conozca los nuevos
  let discos = [];
  let canciones = [];
  try { [discos, canciones] = await Promise.all([leerDiscos(), leer("canciones")]); } catch { /* todavía no hay nada que mostrar */ }
  if (!discos?.length) {
    $("inicio-discos").innerHTML = estado.direccion ? "" : `<button class="conectar primario" id="conectar-ahora">Conectar con el PC</button>`;
    $("conectar-ahora")?.addEventListener("click", abrirConexion);
    return;
  }

  const ultimos = discos.slice().sort((a, b) => b.agregado - a.agregado).slice(0, 12);
  // El banner: los discos más escuchados (en el iPhone se ven los primeros 9).
  const vivos = discos.slice().sort((a, b) => b.escuchas - a.escuchas).filter((d) => d.portada).slice(0, 18);
  $("banner-tapas").innerHTML = vivos.map((d) => `<i ${fondo(portadaURL(d))}></i>`).join("");

  const carril = $("inicio-discos").querySelector(".carril")?.scrollLeft || 0;
  $("inicio-discos").innerHTML = `<section class="bloque"><h2>Últimos discos</h2><div class="carril">${ultimos.map((d) => `
    <button class="tarjeta" data-disco="${d.id}"><div class="tapa" ${fondo(portadaURL(d))}>${d.portada ? "" : iconos.nota}</div><b>${texto(d.titulo || "Sin título")}</b><span>${texto(d.artista)}</span></button>`).join("")}</div></section>`;
  $("inicio-discos").querySelector(".carril").scrollLeft = carril;

  masEscuchadas = (canciones || []).filter((c) => c.escuchas > 0).sort((a, b) => b.escuchas - a.escuchas).slice(0, 6);
  $("inicio-canciones").innerHTML = masEscuchadas.length
    ? `<section class="bloque"><h2>Lo más escuchado</h2><ol class="pistas">${masEscuchadas.map((c, i) => filaCancion(c, i)).join("")}</ol></section>` : "";
}
$("inicio-discos").addEventListener("click", (e) => {
  const d = e.target.closest("[data-disco]");
  if (d) abrirDisco(Number(d.dataset.disco));
});
$("inicio-canciones").addEventListener("click", (e) => clicEnFila(e, masEscuchadas));
