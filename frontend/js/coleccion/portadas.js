// Portadas mejoradas (v0.7, 0.6.2): filas con antes → después y «Deshacer».
//
// Go revisa las portadas en segundo plano (internal/musica/portadas.go): si una
// mide menos de 600 px busca la original en grande y, si no hay, la agranda con
// IA en el PC. Avisa con el evento «musica:portadas». Aquí solo se muestra.
import { llamar } from "../go.js";
import { iconos } from "../iconos.js";
import { texto, hace } from "../formato.js";
import { avisar, confirmar } from "../aviso.js";

const viejas = new Map(); // id de la mejora → data: URL (o "" si no tenía)

async function portadaVieja(id) {
  if (!viejas.has(id)) {
    const p = await llamar("musica.Servicio.PortadaVieja", id).catch(() => null);
    viejas.set(id, p ? `data:${p.tipo};base64,${p.datos}` : "");
  }
  return viejas.get(id);
}

const vacia = `<div class="sin-portada" style="background:var(--soft)">${iconos.nota}</div>`;

export function filaMejora(m) {
  const lados = m.antesLado ? `${m.antesLado} → ${m.despuesLado} px` : `nueva · ${m.despuesLado} px`;
  const fuente = m.fuente === "IA" ? "agrandada con IA" : `original de ${m.fuente}`;
  return `<div class="fila-top fila-arreglo fila-mejora" data-mejora="${m.id}">
    <div class="antes-despues">
      <div class="mini-portada" data-vieja>${vacia}</div>
      <span class="apagado" aria-hidden="true">${iconos.flecha}</span>
      <div class="mini-portada">${m.portada ? `<img src="/medios/portada/${m.portada}/300" alt="" loading="lazy">` : vacia}</div>
    </div>
    <div class="fila-textos"><div class="fila-titulo">${texto(m.titulo)} <span class="apagado">· ${texto(m.artista)}</span></div>
      <div class="apagado">${texto([fuente, lados, hace(m.fecha)].join(" · "))}</div></div>
    <button class="boton chico" data-deshacer title="Volver a la portada de antes">${iconos.restablecer}Deshacer</button>
  </div>
  <div class="comparar-portadas" data-comparar="${m.id}" hidden>
    <figure><div data-grande-vieja></div><figcaption class="apagado">Antes${m.antesLado ? ` · ${m.antesLado} px` : ""}</figcaption></figure>
    <figure>${m.portada ? `<img src="/medios/portada/${m.portada}/600" alt="">` : vacia}<figcaption class="apagado">Ahora · ${m.despuesLado} px</figcaption></figure>
  </div>`;
}

// Conecta las filas: clic abre la comparación grande; «Deshacer» vuelve a la de antes.
export function conectarMejoras(caja, alCambiar) {
  caja.querySelectorAll(".fila-mejora").forEach(async (f) => {
    const id = Number(f.dataset.mejora);
    const comparar = caja.querySelector(`[data-comparar="${id}"]`);
    f.onclick = () => {
      comparar.hidden = !comparar.hidden;
      f.classList.toggle("abierta", !comparar.hidden);
    };
    f.querySelector("[data-deshacer]").addEventListener("click", async (e) => {
      e.stopPropagation();
      const b = e.currentTarget;
      b.disabled = true;
      try {
        const r = await llamar("musica.Servicio.DeshacerMejora", id);
        if (r.errores?.length) avisar(r.errores[0]);
        else confirmar(b, "Portada devuelta a como estaba");
        alCambiar();
      } catch (err) {
        avisar(err?.message || "No se pudo deshacer");
        b.disabled = false;
      }
    });
    const url = await portadaVieja(id);
    if (url) {
      f.querySelector("[data-vieja]").innerHTML = `<img src="${url}" alt="">`;
      comparar.querySelector("[data-grande-vieja]").innerHTML = `<img src="${url}" alt="">`;
    } else {
      comparar.querySelector("[data-grande-vieja]").innerHTML = vacia;
    }
  });
}

// Línea de avance de la búsqueda de portadas (vacía si no anda).
export function htmlAvancePortadas(e) {
  if (e?.andando && e.total) {
    const pct = Math.round(100 * e.hechos / e.total);
    return `<div class="arreglo-avance"><span class="md-girando" aria-hidden="true"></span>
      <span>Revisando portadas · ${e.hechos} de ${e.total}</span><i style="--avance:${pct}%"></i></div>`;
  }
  if (e?.problema) return `<div class="arreglo-avance"><span class="apagado">${texto(e.problema)}</span></div>`;
  return "";
}
