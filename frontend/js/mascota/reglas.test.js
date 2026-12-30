import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { ALTO, ANCHO, ANIMACIONES, CUADROS, FILAS_HOJA, filaDe } from "./animaciones.js";
import { BAILES, COMIDAS } from "./catalogo.js";
import {
  REGLAS, alimentar, bautizar, buscarEn, completar, cuidar, ensayar, estadoNuevo, formaDe, oir, pasarDia, premiar, sortear, sumarDias,
} from "./reglas.js";

const HOY = "2026-12-30", T = { ahora: 1798654800, hoy: HOY };
const cero = () => 0; // «azar» fijo: sale la primera de la bolsa
const raciones = (e) => Object.values(e.despensa).reduce((a, b) => a + b, 0);
const tipos = (r) => r.sucesos.map((s) => s.tipo);
const veces = (n, f, e) => { for (let i = 0; i < n; i++) e = f(e).estado; return e; };
const nacida = (dia = HOY) => veces(REGLAS.cantos, (e) => oir(e, { ...T, hoy: dia }), pasarDia(estadoNuevo(cero), { hoy: dia }).estado);
// Pasan n días seguidos en que se abre la app.
const vivir = (e, n) => { for (let i = 0; i < n; i++) e = pasarDia(e, { hoy: sumarDias(e.dia, 1), azar: cero }).estado; return e; };

test("hay una hoja de dibujos para cada mascota, todas iguales", () => {
  for (const h of ["chucao", "mamerta", "bodoca"]) {
    const png = new URL(`../../img/mascota/${h}.png`, import.meta.url);
    assert.ok(existsSync(png), h);
    const b = readFileSync(png);
    assert.deepEqual([b.readUInt32BE(16), b.readUInt32BE(20)], [ANCHO * CUADROS, ALTO * FILAS_HOJA], h);
  }
  for (const b of Object.keys(BAILES)) assert.ok(ANIMACIONES[b], b);
});

test("qué fila se dibuja según la forma", () => {
  assert.equal(filaDe("rockero", "punk"), "punk");
  assert.equal(filaDe("huevo", "punk", 2), "huevo-2");
  assert.equal(filaDe("polluelo", "duerme"), "polluelo");
  assert.equal(filaDe("volanton", "come"), "volanton-musica");
  for (const f of ["huevo", "polluelo", "volanton", "chucao"]) for (const a of Object.keys(ANIMACIONES)) assert.ok(ANIMACIONES[filaDe(f, a)], `${f} ${a}`);
});

test("el huevo eclosiona con 5 canciones, y 10 minutos de ensayo valen una", () => {
  let e = estadoNuevo(cero), r;
  e = veces(3, (x) => oir(x, T), e);
  r = ensayar(e, 9 * 60, T);
  assert.deepEqual(tipos(r), []);
  r = ensayar(r.estado, -60, T);  // el tiempo de ensayo a veces descuenta
  r = ensayar(r.estado, 2 * 60, T);
  assert.deepEqual(r.sucesos, [{ tipo: "grieta", cantos: 4 }]);
  r = oir(r.estado, T);
  assert.deepEqual(tipos(r), ["nace"]);
  assert.deepEqual([r.estado.vida.dia, r.estado.vida.desde, r.estado.vida.nacio], [1, HOY, T.ahora]);
  assert.equal(raciones(r.estado), 0, "las canciones del huevo no dan comida");
});

test("la comida: 3 canciones, 10 minutos de ensayo, abrir la app y los topes por día", () => {
  let e = nacida();
  assert.equal(raciones(e), 1, "la de abrir la app");
  assert.equal(raciones(veces(3, (x) => oir(x, T), e)), 2);
  assert.equal(raciones(ensayar(e, 25 * 60, T).estado), 3);
  assert.equal(raciones(veces(9, (x) => premiar(x, "gusto"), e)), 1 + REGLAS.tope.gusto);
  let b = veces(2, (x) => buscarEn(x, 1), e); // el mismo arbusto, dos veces
  assert.equal(raciones(b), 2);
  b = buscarEn(buscarEn(buscarEn(b, 0).estado, 2).estado, 3).estado;
  assert.equal(raciones(b), 4, "hay tres arbustos");
  b = pasarDia(b, { hoy: sumarDias(HOY, 1) }).estado;
  assert.equal(raciones(buscarEn(b, 1).estado), 6, "al otro día se puede de nuevo");
  assert.deepEqual(Object.values(veces(3, (x) => oir(x, T), e).despensa).sort(), [0, 0, 1, 1], "va cambiando de comida");
});

test("un día está bien cuidado con las tres barras en 3, y cuenta una vez", () => {
  let r = alimentar(nacida(), Object.keys(COMIDAS)[0]);
  assert.deepEqual(r.sucesos, [{ tipo: "cuidado", gesto: "come" }, { tipo: "bien", dias: 1 }]);
  assert.deepEqual(tipos(cuidar(r.estado, "bano")), ["cuidado"]);
  assert.deepEqual(tipos(alimentar(r.estado, Object.keys(COMIDAS)[0])), [], "sin comida no pasa nada");
  r = cuidar(cuidar(r.estado, "juega").estado, "juega");
  assert.deepEqual([r.estado.vida.animo, r.estado.vida.limpieza], [5, 1]);
  assert.deepEqual(tipos(cuidar(estadoNuevo(cero), "carino")), [], "a un huevo no se lo cuida");
});

test("una vida: cría, joven, adulta, 21 días y otro huevo", () => {
  let e = nacida();
  const formas = [formaDe(e.vida)];
  for (let d = 2; d <= REGLAS.vida; d++) { e = vivir(e, 1); formas.push(formaDe(e.vida)); }
  assert.deepEqual([formas.filter((f) => f === "polluelo").length, formas.filter((f) => f === "volanton").length, formas.filter((f) => f === "chucao").length], [4, 5, 12]);
  assert.deepEqual([e.vida.barriga, e.vida.animo, e.vida.limpieza], [0, 0, 0], "baja, pero no pasa nada más");
  const quien = e.vida.quien, r = pasarDia(e, { hoy: sumarDias(e.dia, 1), azar: cero });
  assert.deepEqual(tipos(r), ["adios", "racion"]);
  assert.deepEqual(r.estado.vidas, [{ quien, forma: "chucao", desde: HOY, hasta: sumarDias(HOY, 20), bien: 0 }]);
  assert.equal(r.estado.vida.dia, 0);
  assert.notEqual(r.estado.vida.quien, quien, "no repite la última");
});

test("los días sin abrir la app no cuentan; a los 6 meses se va y no se pierde nada", () => {
  const e = bautizar(vivir(nacida(), 11), "maqui", "Pepe").estado;
  const casi = pasarDia(e, { hoy: sumarDias(e.dia, REGLAS.ausencia - 1) });
  assert.equal(casi.estado.vida.dia, e.vida.dia + 1);
  const r = pasarDia(e, { hoy: sumarDias(e.dia, REGLAS.ausencia) });
  assert.deepEqual(tipos(r), ["ausencia", "racion"]);
  assert.equal(r.estado.nota, e.vida.quien);
  assert.equal(r.estado.vidas[0].forma, "chucao");
  assert.deepEqual(r.estado.apodos, { maqui: "Pepe" });
  assert.equal(veces(5, (x) => oir(x, T), r.estado).nota, "", "al nacer la otra, la nota se guarda");
  const h = pasarDia(pasarDia(estadoNuevo(), { hoy: HOY }).estado, { hoy: sumarDias(HOY, 400) });
  assert.deepEqual(tipos(h), ["racion"], "un huevo espera lo que sea");
});

test("si se atrasa el reloj del PC no pasa un día ni se queda pegada", () => {
  const e = vivir(nacida(), 3), r = pasarDia(e, { hoy: HOY });
  assert.equal(r.estado.vida.dia, 4);
  assert.equal(pasarDia(r.estado, { hoy: sumarDias(HOY, 1) }).estado.vida.dia, 5);
});

test("azar con memoria: no repite la última y todas terminan saliendo", () => {
  for (let i = 0; i < 50; i++) assert.notEqual(sortear(["maqui", "bodoca"]), "bodoca");
  const n = { maqui: 0, mamerta: 0, bodoca: 0 };
  for (let i = 0; i < 100; i++) n[sortear(["maqui", "bodoca"], () => i / 100)]++;
  assert.ok(n.mamerta > n.maqui, "la que nunca ha salido pesa más");
});

test("nombre y estados de versiones anteriores", () => {
  const e = estadoNuevo(cero);
  assert.equal(bautizar(e, "bodoca", "  Bodo ").estado.apodos.bodoca, "Bodo");
  assert.deepEqual(bautizar(bautizar(e, "bodoca", "Bodo").estado, "bodoca", " ").estado.apodos, {});
  assert.deepEqual(completar({ version: 1, apodos: { maqui: "M" } }).vidas, []);
  assert.deepEqual(Object.keys(completar({ apodos: { maqui: "M" } }).apodos), ["maqui"]);
});

test("ninguna regla cambia el estado que recibe", () => {
  const e = Object.freeze(nacida()), antes = JSON.stringify(e);
  oir(e, T); ensayar(e, 900, T); premiar(e, "aviso"); buscarEn(e, 0); cuidar(e, "juega"); pasarDia(e, { hoy: "2027-01-01" });
  assert.equal(JSON.stringify(e), antes);
});
