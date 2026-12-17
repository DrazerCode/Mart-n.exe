import { test } from "node:test";
import assert from "node:assert/strict";
import { elegirTono } from "./tono.js";

const imagen = (colores) => {
  // colores: [[r,g,b,cantidad], ...] → píxeles RGBA
  const px = [];
  for (const [r, g, b, n] of colores) for (let i = 0; i < n; i++) px.push(r, g, b, 255);
  return px;
};
const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));

test("portada roja con mucho negro: gana el rojo, no un marrón", () => {
  const [r, g, b] = rgb(elegirTono(imagen([[0, 0, 0, 1200], [200, 30, 30, 400]])));
  assert.ok(r > 150 && g < 80 && b < 80, `${r},${g},${b}`);
});

test("el color saturado gana al apagado aunque ocupe menos", () => {
  const [r, g, b] = rgb(elegirTono(imagen([[120, 110, 100, 1000], [30, 90, 220, 300]])));
  assert.ok(b > r && b > g, `${r},${g},${b}`);
});

test("portada en blanco y negro: queda gris", () => {
  const [r, g, b] = rgb(elegirTono(imagen([[20, 20, 20, 800], [230, 230, 230, 800]])));
  assert.ok(Math.abs(r - g) < 4 && Math.abs(g - b) < 4, `${r},${g},${b}`);
});
