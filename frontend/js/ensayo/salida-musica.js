// salida-musica.js: por dónde suenan las tablaturas: la salida y el volumen de la música, o el motor
// si está en un parlante de red (lo mismo que hace el Metrónomo).
import { reproductor } from "../motor-audio/reproductor.js";

export function salidaDeMusica() {
  const { motor } = reproductor;
  return {
    dispositivo: () => motor.salida || "",
    volumen: () => motor.nivel ** 2,
    porMotor: () => (motor.remoto ? (crear) => motor.tocarSonido(crear) : null),
    // El parlante de red guarda un par de segundos: si no hay música, que los bote.
    alParar: () => { if (!motor.sonando) motor.remoto?.vaciar(); },
  };
}
