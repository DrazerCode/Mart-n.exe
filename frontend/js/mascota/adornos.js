// adornos.js: los adornos del rincón, que se canjean por comida (reglas.js: canjear y ponerAdorno). Solo
// datos y su HTML. Los dibuja maquetas/mascota/adornos.py y sus hojas están en img/adornos/, con los
// cuadros uno debajo del otro. Uno nuevo se agrega aquí, con su hoja; el precio va por sitio, en REGLAS.
//
// w y h: cuánto mide un cuadro, en puntos. x: dónde va en un rincón de 93 puntos (si no, al centro).
export const SITIOS = { suelo: "Para el suelo", fondo: "De fondo", colgado: "Colgados", ambiente: "Ambiente" };
export const ADORNOS = {
  ampli: { nombre: "Amplificador", sitio: "suelo", w: 20, h: 26, cuadros: 8 },
  tocadiscos: { nombre: "Tocadiscos", sitio: "suelo", w: 22, h: 24, cuadros: 8 },
  vinilos: { nombre: "Cajón de vinilos", sitio: "suelo", w: 20, h: 18, cuadros: 1 },
  guitarra: { nombre: "Guitarra en su atril", sitio: "suelo", w: 16, h: 30, cuadros: 1 },
  bateria: { nombre: "Batería", sitio: "suelo", w: 24, h: 24, cuadros: 8 },
  arcade: { nombre: "Máquina de arcade", sitio: "suelo", w: 16, h: 30, cuadros: 8 },
  consola: { nombre: "Tele con consola", sitio: "suelo", w: 22, h: 26, cuadros: 8 },
  letrero: { nombre: "Letrero de tocata", sitio: "suelo", w: 20, h: 26, cuadros: 1 },
  fogata: { nombre: "Fogata", sitio: "suelo", w: 16, h: 14, cuadros: 8 },
  casa: { nombre: "Casita de perro", sitio: "suelo", w: 24, h: 22, cuadros: 1 },
  sillon: { nombre: "Sillón para escuchar", sitio: "suelo", w: 22, h: 18, cuadros: 1 },
  farol: { nombre: "Farol", sitio: "suelo", w: 9, h: 30, cuadros: 8 },
  canon: { nombre: "Cañón de Ancud", sitio: "suelo", w: 24, h: 19, cuadros: 1 },
  curanto: { nombre: "Curanto en hoyo", sitio: "suelo", w: 26, h: 28, cuadros: 8 },
  pinguinos: { nombre: "Pingüinos de Puñihuil", sitio: "suelo", w: 22, h: 20, cuadros: 8 },
  campanil: { nombre: "El Campanil", sitio: "fondo", w: 16, h: 62, cuadros: 1, x: 74 },
  puente: { nombre: "Puente del Biobío", sitio: "fondo", w: 93, h: 30, cuadros: 8 },
  escenario: { nombre: "Escenario", sitio: "fondo", w: 84, h: 54, cuadros: 8 },
  araucaria: { nombre: "Araucaria", sitio: "fondo", w: 44, h: 66, cuadros: 1, x: 0 },
  carpa: { nombre: "Carpa", sitio: "fondo", w: 48, h: 28, cuadros: 1, x: 49 },
  palafitos: { nombre: "Palafitos de Castro", sitio: "fondo", w: 93, h: 40, cuadros: 8 },
  iglesia: { nombre: "Iglesia de Castro", sitio: "fondo", w: 42, h: 58, cuadros: 1, x: 52 },
  caleuche: { nombre: "El Caleuche", sitio: "fondo", w: 42, h: 40, cuadros: 8, x: 51, alto: true },
  luces: { nombre: "Guirnalda de luces", sitio: "colgado", w: 93, h: 14, cuadros: 8 },
  banderines: { nombre: "Banderines", sitio: "colgado", w: 93, h: 16, cuadros: 1 },
  disco: { nombre: "Bola disco", sitio: "colgado", w: 15, h: 28, cuadros: 8, x: 72 },
  faroles: { nombre: "Faroles de papel", sitio: "colgado", w: 93, h: 20, cuadros: 1 },
  lluvia: { nombre: "Lluvia penquista", sitio: "ambiente", w: 93, h: 78, cuadros: 8 },
  luciernagas: { nombre: "Luciérnagas", sitio: "ambiente", w: 93, h: 78, cuadros: 8 },
  nieve: { nombre: "Nieve", sitio: "ambiente", w: 93, h: 78, cuadros: 8 },
};
export const PUNTO = 4, MS_CUADRO = 220; // píxeles por punto en el rincón, y lo que dura cada cuadro
const ANCHO = 93, SUELO = 13, FONDO = 18; // a cuántos puntos del borde de abajo se apoyan

const dibujo = (id, lado, estilo = "", ancho = ADORNOS[id].w) => {
  const { w, h, cuadros } = ADORNOS[id];
  return `<i class="adorno ${cuadros > 1 ? "" : "fijo"}" style="--alto:${h * lado}px;width:${ancho * lado}px;background-image:url(/img/adornos/${id}.png);background-size:${w * lado}px ${h * cuadros * lado}px;${estilo}"></i>`;
};
// En su ficha, lo más grande que quepa. De lo que cruza todo el rincón se ve un pedazo.
export const htmlFicha = (id) => {
  const { w, h, sitio } = ADORNOS[id], pedazo = w === ANCHO ? 46 : w;
  const cabe = Math.min(4, Math.floor(184 / pedazo), sitio === "ambiente" ? 4 : Math.floor(132 / h));
  return `<span class="ad-foto">${dibujo(id, Math.max(1, cabe), "", pedazo)}</span>`;
};
// En el rincón: puestos = { fondo, colgado, izquierda, derecha, ambiente }. Lo del ambiente va delante de ella.
const LUGARES = ["fondo", "colgado", "izquierda", "derecha"];
const enSuLugar = (id, lugar) => {
  const { w, x, alto } = ADORNOS[id], px = (n) => `${n * PUNTO}px`;
  const lado = lugar === "izquierda" ? `left:${px(1)}` : lugar === "derecha" ? `right:${px(1)}`
    : x === 0 ? "left:0" : x ? `right:${px(ANCHO - x - w)}` : `left:calc(50% - ${px(w / 2)})`;
  const altura = lugar === "colgado" || lugar === "ambiente" ? "top:0" : alto ? `top:${px(1)}` : `bottom:${px(lugar === "fondo" ? FONDO : SUELO)}`;
  return dibujo(id, PUNTO, `${lado};${altura}`);
};
export const htmlDetras = (puestos) => LUGARES.filter((l) => ADORNOS[puestos[l]]).map((l) => enSuLugar(puestos[l], l)).join("");
export const htmlDelante = ({ ambiente }) => (ADORNOS[ambiente] ? enSuLugar(ambiente, "ambiente") : "");
export const seMueve = (puestos) => Object.values(puestos).some((id) => ADORNOS[id]?.cuadros > 1);
