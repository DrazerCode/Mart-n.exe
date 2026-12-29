import { test } from "node:test";
import assert from "node:assert/strict";
import { subeLaCejilla } from "./tablatura-ajustes.js";

test("la cejilla sube guitarra y ukelele, no el bajo", () => {
  assert.equal(subeLaCejilla({ instrumento: "guitarra" }, { cejilla: 2 }), 2);
  assert.equal(subeLaCejilla({ instrumento: "ukelele" }, { cejilla: 3 }), 3);
  assert.equal(subeLaCejilla({ instrumento: "bajo" }, { cejilla: 2 }), 0);
  assert.equal(subeLaCejilla({ instrumento: "guitarra" }, undefined), 0);
});
