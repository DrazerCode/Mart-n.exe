// tablatura-ajustes.js: lo que se recuerda de las tablaturas (localStorage «tablaturas»):
//   lista: ¿se ve la lista?, abierta: id, metronomo y entrada: ¿encendidos al practicar?
// y cuánto sube la cejilla de la canción enlazada.
export function leerAjustes() {
  const fabrica = { lista: true, abierta: 0, metronomo: false, entrada: false };
  try { return { ...fabrica, ...JSON.parse(localStorage.getItem("tablaturas") || "{}") }; } catch { return fabrica; }
}
// Cambia solo lo que se le pasa.
export const guardarAjustes = (cambios) => localStorage.setItem("tablaturas", JSON.stringify({ ...leerAjustes(), ...cambios }));

// Los números se cuentan desde la cejilla, como las posturas del Cancionero: suena más agudo que lo
// escrito. El bajo no la usa, y una que vino de Guitar Pro con su propia cejilla ya la tiene sumada.
export const subeLaCejilla = (tablatura, cancion) => (tablatura.instrumento === "bajo" || /cejilla/.test(tablatura.afinacion || "") ? 0 : cancion?.cejilla || 0);
