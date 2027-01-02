// sagas.js: el fondo y la letra del lomo dibujado, según cómo suelen ser las cajas de cada saga.
// Manda la primera que calza con el título (sin tildes ni mayúsculas), así que lo más específico va
// antes. Un juego que no está aquí usa su portada o un color fijo que sale de su nombre.
import { plano } from "../formato.js";

const SAGAS = [
  [/zelda.*(skyward|awakening)/, "#4E8FC4", "#FFFFFF"], [/zelda.*(ocarina|majora|between)/, "#7A5A1E", "#FFE9A8"], [/zelda/, "#1F5F50", "#F6E7B4"],
  [/mario kart/, "#1E6FC8", "#FFFFFF"], [/mario.*(party|golf|tennis|strikers)/, "#1F8F4C", "#FFFFFF"], [/mario.*(rpg|luigi)/, "#2C7D3A", "#FFF3C4"], [/luigi/, "#1D4B2C", "#D8F5B0"],
  [/paper mario/, "#F2E9D6", "#7A1F1A"], [/mario/, "#D8202A", "#FFFFFF"],
  [/smash bros/, "#1B1B22", "#FFFFFF"], [/donkey kong/, "#F0B323", "#4A1E06"], [/metroid/, "#2B1D4F", "#FFB25A"], [/kirby/, "#F29BB8", "#5B1631"], [/pikmin/, "#6FAE3A", "#FFFFFF"],
  [/splatoon/, "#E7F03A", "#20124D"], [/animal crossing/, "#8FD0A8", "#5A3A1C"], [/fire emblem/, "#1F2A5A", "#F2D58A"], [/xenoblade/, "#1D4E80", "#E8F6FF"], [/advance wars/, "#C9472B", "#FFF1CF"],
  [/astral chain/, "#12203A", "#58D3F2"], [/bayonetta/, "#17171F", "#E9C15B"],
  [/pokemon.*(scarlet|escarlata|sword|espada.*roj|red|ruby|omega)/, "#C4232C", "#FFFFFF"], [/pokemon.*(violet|violeta)/, "#6B3FA0", "#FFFFFF"], [/pokemon.*(shield|sapphire|blue|diamond|diamante)/, "#1F5FB4", "#FFFFFF"],
  [/pokemon.*(pearl|perla)/, "#E7A9C0", "#4B2038"], [/pokemon.*(sun|gold|heart)/, "#E58A1F", "#FFFFFF"], [/pokemon.*(moon|luna)/, "#3A3F8F", "#FFFFFF"], [/pokemon.*(soulsilver|silver|white)/, "#DCE2EA", "#25324A"],
  [/pokemon.*(black|negr)/, "#1B1B1F", "#FFFFFF"], [/pokemon/, "#F3C91F", "#1F3F86"],
  [/persona 5/, "#D4121A", "#FFFFFF"], [/persona 4/, "#F6CF1B", "#1A1A1A"], [/persona 3/, "#2A7FC8", "#FFFFFF"], [/shin megami/, "#16161C", "#E0B04A"],
  [/final fantasy/, "#F1F2F4", "#26344A"], [/dragon quest/, "#2D7FC0", "#FFF3B8"], [/dragon ball/, "#F08A1D", "#FFFFFF"], [/digimon/, "#1C4E9C", "#FFD84A"], [/naruto/, "#F07C1E", "#FFFFFF"],
  [/octopath/, "#2A1D14", "#EBC98A"], [/bravely/, "#EFE7D6", "#7D2733"], [/monster hunter/, "#3A3326", "#EFD08A"], [/trails/, "#3E86C6", "#FFFFFF"], [/rune factory/, "#79B86A", "#FFFFFF"],
  [/god of war/, "#6E1713", "#F3E3C3"], [/uncharted/, "#1E1A16", "#E8D3A4"], [/last of us/, "#151813", "#EDE8D8"], [/horizon/, "#14505A", "#FFE3B0"], [/spider-?man/, "#C4161C", "#FFFFFF"],
  [/ratchet/, "#2F62B4", "#FFD34A"], [/days gone/, "#54452F", "#F2E6CC"], [/bloodborne/, "#14181C", "#D4CBB6"], [/(dark|demon'?s) souls|elden ring/, "#17140F", "#E2A65A"],
  [/witcher/, "#1B1B1D", "#D9D6CE"], [/elder scrolls|skyrim/, "#232629", "#E4E6E8"], [/dragon age/, "#1B3A30", "#CDE8A8"], [/assassin.?s creed/, "#EDEAE2", "#8E1A1D"], [/call of duty/, "#15191A", "#9CCB5A"],
  [/grand theft auto/, "#1F1F1F", "#FFFFFF"], [/shadow of/, "#1C1714", "#E6A24E"], [/resident evil/, "#101012", "#E23A33"], [/guardians of the galaxy/, "#3B2A73", "#FFC94D"], [/no man.?s sky/, "#C8372D", "#FFFFFF"],
  [/h(og|o)wart/, "#1E2438", "#E3C377"], [/darkest dungeon/, "#1A0F0F", "#D8403A"], [/sea of stars/, "#1D3B73", "#FFE08A"], [/sonic/, "#1B55C4", "#FFFFFF"], [/minecraft/, "#4F7F34", "#FFFFFF"],
];
export function colorDeSaga(titulo) {
  const t = plano(titulo), s = SAGAS.find(([re]) => re.test(t));
  return s ? { fondo: s[1], tinta: s[2] } : null;
}
