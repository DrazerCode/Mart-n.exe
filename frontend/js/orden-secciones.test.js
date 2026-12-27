import test from "node:test";
import assert from "node:assert/strict";
import { enOrden } from "./orden-secciones.js";

const s = ["coleccion", "descubridor", "ensayo", "agregar"].map((id) => ({ id }));
const ids = (l) => l.map((x) => x.id).join(" ");

test("enOrden respeta lo guardado y deja al final las secciones nuevas", () => {
  assert.equal(ids(enOrden(s, ["agregar", "ensayo", "coleccion", "descubridor"])), "agregar ensayo coleccion descubridor");
  assert.equal(ids(enOrden(s, ["ensayo", "ya-no-existe", "coleccion"])), "ensayo coleccion descubridor agregar");
  assert.equal(ids(enOrden(s, undefined)), "coleccion descubridor ensayo agregar");
  assert.equal(ids(enOrden(s, "dañado")), "coleccion descubridor ensayo agregar");
});
