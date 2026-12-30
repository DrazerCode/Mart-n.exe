// catalogo.js: quiénes son las mascotas, su comida y los nombres de sus bailes y edades.
// Solo datos: las reglas están en reglas.js.

export const MASCOTAS = ["maqui", "mamerta", "bodoca"];
export const NOMBRES = { maqui: "Maqui", mamerta: "Mamerta", bodoca: "Bodoca" };
const esPerra = (quien) => quien !== "maqui";

// «chucao» es la adulta. Las otras formas adultas llegan en la etapa que sigue.
const EDADES = { huevo: ["Huevo", "Huevo"], polluelo: ["Polluelo", "Cachorra"], volanton: ["Volantón", "Joven"], chucao: ["Adulto", "Adulta"] };
export const nombreForma = (quien, forma) => EDADES[forma][esPerra(quien) ? 1 : 0];

export const COMIDAS = {
  croqueta: { nombre: "Croqueta", una: "+1 croqueta" },
  maqui: { nombre: "Maqui", una: "+1 fruto de maqui" },
  hueso: { nombre: "Hueso", una: "+1 hueso" },
  sandia: { nombre: "Sandía", una: "+1 sandía" },
};

// Los bailes en el orden en que se muestran, con su nombre.
export const BAILES = {
  punk: "Punk y rock", metal: "Metal", rap: "Rap y hip hop", urbano: "Reguetón y urbano", bailable: "Cumbia y pop",
  folclor: "Folclor", electronica: "Electrónica", funk: "Funk", disco: "Disco", ska: "Ska y reggae", jazz: "Jazz y blues",
  clasica: "Clásica", anime: "Anime y J-pop", romantica: "Romántica", tranquila: "Tranquila",
};
