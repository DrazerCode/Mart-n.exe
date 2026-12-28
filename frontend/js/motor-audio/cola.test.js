// Pruebas de la cola. Se corren con:  cd frontend/js/motor-audio && node --test
import { test } from "node:test";
import assert from "node:assert/strict";
import { Cola } from "./cola.js";

const canciones = (n) => Array.from({ length: n }, (_, i) => ({ id: i + 1 }));
const ids = (cola) => cola.lista().map((c) => c.id);

// Reproduce hasta que la cola se acaba (o hasta `tope`) y devuelve los ids que sonaron.
function escuchar(cola, tope = 1000) {
  const sonaron = [cola.actual().id];
  while (sonaron.length < tope) {
    const c = cola.siguiente({ automatico: true });
    if (!c) break;
    sonaron.push(c.id);
  }
  return sonaron;
}

test("una cola de 20 suena completa y en orden", () => {
  const cola = new Cola();
  cola.reemplazar(canciones(20));
  assert.deepEqual(escuchar(cola), Array.from({ length: 20 }, (_, i) => i + 1));
  assert.equal(cola.siguiente({ automatico: true }), null, "después de la última no hay más");
});

test("empezar desde una pista del medio", () => {
  const cola = new Cola();
  assert.equal(cola.reemplazar(canciones(5), 2).id, 3);
  assert.deepEqual(escuchar(cola), [3, 4, 5]);
});

test("aleatorio: suenan las 20, cada una una sola vez, empezando por la elegida", () => {
  const cola = new Cola();
  cola.ponerAleatorio(true);
  cola.reemplazar(canciones(20), 7);
  const sonaron = escuchar(cola);
  assert.equal(sonaron[0], 8);
  assert.equal(sonaron.length, 20);
  assert.deepEqual([...sonaron].sort((a, b) => a - b), Array.from({ length: 20 }, (_, i) => i + 1));
});

test("encender aleatorio a mitad no corta la canción, y apagarlo vuelve al orden del disco", () => {
  const cola = new Cola({ azar: () => 0.3 });
  cola.reemplazar(canciones(10), 4); // suena la 5
  cola.ponerAleatorio(true);
  assert.equal(cola.actual().id, 5);
  assert.equal(cola.pos, 0);
  cola.ponerAleatorio(false);
  assert.equal(cola.actual().id, 5);
  assert.deepEqual(ids(cola), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
  assert.equal(cola.siguiente().id, 6);
});

test("repetir todas da la vuelta; con aleatorio vuelve a mezclar sin repetir seguida la última", () => {
  const cola = new Cola();
  cola.ponerRepetir("todas");
  cola.reemplazar(canciones(20));
  const sonaron = escuchar(cola, 45);
  assert.equal(sonaron.length, 45);
  assert.deepEqual(sonaron.slice(20, 40), sonaron.slice(0, 20));

  const mezclada = new Cola();
  mezclada.ponerRepetir("todas");
  mezclada.ponerAleatorio(true);
  mezclada.reemplazar(canciones(20));
  const vueltas = escuchar(mezclada, 200);
  for (let i = 1; i < vueltas.length; i++) assert.notEqual(vueltas[i], vueltas[i - 1], "nunca la misma dos veces seguidas");
  for (let v = 0; v < 10; v++) {
    assert.equal(new Set(vueltas.slice(v * 20, v * 20 + 20)).size, 20, `vuelta ${v + 1} completa`);
  }
});

test("repetir una: al terminar sola se repite, pero el botón siguiente avanza", () => {
  const cola = new Cola();
  cola.ponerRepetir("una");
  cola.reemplazar(canciones(3));
  assert.equal(cola.siguiente({ automatico: true }).id, 1);
  assert.equal(cola.verSiguiente().id, 1);
  assert.equal(cola.siguiente().id, 2);
});

test("el botón de repetir pasa por no → todas → una → no", () => {
  const cola = new Cola();
  assert.deepEqual([cola.cambiarRepetir(), cola.cambiarRepetir(), cola.cambiarRepetir()], ["todas", "una", "no"]);
  assert.throws(() => cola.ponerRepetir("siempre"));
});

test("anterior se queda en la primera, salvo con repetir todas", () => {
  const cola = new Cola();
  cola.reemplazar(canciones(3));
  assert.equal(cola.anterior().id, 1);
  cola.ponerRepetir("todas");
  assert.equal(cola.anterior().id, 3);
  assert.equal(cola.anterior().id, 2);
});

test("reproducir a continuación y agregar al final", () => {
  const cola = new Cola();
  cola.reemplazar(canciones(3)); // 1 2 3, suena la 1
  cola.reproducirAContinuacion([{ id: 10 }, { id: 11 }]);
  cola.agregarAlFinal([{ id: 20 }]);
  assert.deepEqual(ids(cola), [1, 10, 11, 2, 3, 20]);
  assert.equal(cola.siguiente().id, 10);

  // También funciona con aleatorio, y al apagarlo siguen en su lugar.
  const mezclada = new Cola({ azar: () => 0.5 });
  mezclada.ponerAleatorio(true);
  mezclada.reemplazar(canciones(5), 0);
  mezclada.reproducirAContinuacion([{ id: 99 }]);
  assert.equal(mezclada.verSiguiente().id, 99);
  mezclada.ponerAleatorio(false);
  assert.deepEqual(ids(mezclada), [1, 99, 2, 3, 4, 5]);
});

test("la misma canción puede estar dos veces", () => {
  const cola = new Cola();
  const a = { id: 1 };
  cola.reemplazar([a]);
  cola.agregarAlFinal([a]);
  assert.deepEqual(escuchar(cola), [1, 1]);
});

test("cola vacía: agregar empieza a sonar desde la primera", () => {
  const cola = new Cola();
  assert.equal(cola.actual(), null);
  assert.equal(cola.siguiente(), null);
  assert.equal(cola.anterior(), null);
  cola.reproducirAContinuacion([{ id: 5 }]);
  assert.equal(cola.actual().id, 5);
});

test("quitar y saltar", () => {
  const cola = new Cola();
  cola.reemplazar(canciones(5), 2); // suena la 3
  assert.equal(cola.quitar(2), false, "no se quita la que suena");
  assert.equal(cola.quitar(0), true);
  assert.equal(cola.actual().id, 3);
  assert.deepEqual(ids(cola), [2, 3, 4, 5]);
  assert.equal(cola.irA(3).id, 5);
  assert.equal(cola.irA(9), null);
});

test("quitar una canción eliminada", () => {
  const cola = new Cola();
  cola.reemplazar([...canciones(4), { id: 2 }], 1); // 1 2 3 4 2, suena la 2
  assert.deepEqual(cola.quitarCancion(9), { quitada: false, sonaba: false, acabo: false });
  assert.deepEqual(cola.quitarCancion(2), { quitada: true, sonaba: true, acabo: false });
  assert.deepEqual(ids(cola), [1, 3, 4]);
  assert.equal(cola.actual().id, 3, "sigue la que venía");
  assert.deepEqual(cola.quitarCancion(1), { quitada: true, sonaba: false, acabo: false });
  assert.equal(cola.actual().id, 3, "la que suena no cambia");
  cola.irA(1);
  assert.deepEqual(cola.quitarCancion(4), { quitada: true, sonaba: true, acabo: true });
  assert.equal(cola.actual().id, 3);
  cola.quitarCancion(3);
  assert.equal(cola.vacia, true);
  assert.equal(cola.actual(), null);
  cola.ponerRepetir("todas");
  cola.reemplazar(canciones(3), 2);
  assert.deepEqual(cola.quitarCancion(3), { quitada: true, sonaba: true, acabo: false });
  assert.equal(cola.actual().id, 1, "con repetir todas, da la vuelta");
  cola.reemplazar(canciones(1));
  cola.quitarCancion(1);
  assert.equal(cola.actual(), null);
});
