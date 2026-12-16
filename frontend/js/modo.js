// modo.js: modo claro, oscuro o el que use Windows ("sistema"). Se recuerda entre sesiones.
const sistemaOscuro = matchMedia("(prefers-color-scheme: dark)");

export const modoGuardado = () => localStorage.getItem("modo") || "oscuro";

export function aplicarModo(modo = modoGuardado()) {
  localStorage.setItem("modo", modo);
  const real = modo === "sistema" ? (sistemaOscuro.matches ? "oscuro" : "claro") : modo;
  document.documentElement.dataset.modo = real;
}

sistemaOscuro.addEventListener("change", () => aplicarModo());
