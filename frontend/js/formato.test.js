import { test } from "node:test";
import assert from "node:assert/strict";
import { duracionLarga } from "./formato.js";

test("duración de una lista", () => {
  assert.equal(duracionLarga(0), "0 min");
  assert.equal(duracionLarga(44 * 60000), "44 min");
  assert.equal(duracionLarga(60 * 60000), "1 h");
  assert.equal(duracionLarga(72 * 60000 + 20000), "1 h 12 min");
});
