import test from "node:test";
import assert from "node:assert/strict";
import { periodo, recienTerminado } from "./periodos.js";

const seg = (a, m, d = 1) => new Date(a, m - 1, d) / 1000;

test("mes, semestre y año de calendario", () => {
  const hoy = new Date(2026, 11, 31, 23, 59);
  assert.deepEqual(periodo("mes", 0, hoy), { desde: seg(2026, 12), hasta: seg(2027, 1), nombre: "Diciembre 2026" });
  assert.deepEqual(periodo("semestre", 0, hoy), { desde: seg(2026, 7), hasta: seg(2027, 1), nombre: "Julio a diciembre 2026" });
  assert.deepEqual(periodo("anio", 0, hoy), { desde: seg(2026, 1), hasta: seg(2027, 1), nombre: "2026" });
});

test("hacia atrás cruza el año, y un período empieza donde termina el otro", () => {
  const enero = new Date(2027, 0, 1);
  assert.equal(periodo("mes", 1, enero).nombre, "Diciembre 2026");
  assert.equal(periodo("mes", 13, enero).nombre, "Diciembre 2025");
  assert.equal(periodo("semestre", 1, enero).nombre, "Julio a diciembre 2026");
  assert.equal(periodo("semestre", 2, enero).nombre, "Enero a junio 2026");
  for (const t of ["mes", "semestre", "anio"]) for (let k = 0; k < 15; k++) assert.equal(periodo(t, k + 1, enero).hasta, periodo(t, k, enero).desde);
});

test("lo que acaba de terminar: el año en enero y el semestre en julio", () => {
  assert.equal(recienTerminado(new Date(2027, 0, 2)).nombre, "2026");
  assert.equal(recienTerminado(new Date(2027, 6, 31)).nombre, "Enero a junio 2027");
  for (const mes of [1, 5, 7, 11]) assert.equal(recienTerminado(new Date(2027, mes, 1)), null);
});
