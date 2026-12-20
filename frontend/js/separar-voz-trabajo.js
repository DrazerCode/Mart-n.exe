// separar-voz-trabajo.js: el trabajador (Web Worker) que separa la voz con IA.
// Corre aparte para que la pantalla no se trabe mientras calcula.
//
// Recibe { id, izq, der } (Float32Array a 44,1 kHz) y devuelve la pista sin voz
// (original − voz) en 16 bits estéreo intercalado, lista para mandar a Go.
import { DemucsProcessor } from "./vendor/demucs/processor.js";

let procesador = null;
let ort = null;

async function preparar() {
  if (procesador) return;
  ort = await import("/medios/ia/ort.webgpu.bundle.min.mjs");
  ort.env.wasm.wasmPaths = "/medios/ia/";
  ort.env.wasm.numThreads = 1; // sin «aislamiento de origen» no hay hilos; con WebGPU no hacen falta
  procesador = new DemucsProcessor({
    ort,
    onProgress: (p) => postMessage({ tipo: "avance", avance: p.progress }),
    onLog: () => {},
  });
  await procesador.loadModel("/medios/ia/htdemucs_embedded.onnx");
}

self.onmessage = async ({ data }) => {
  const { id, izq, der } = data;
  try {
    postMessage({ tipo: "cargando" });
    await preparar();
    const gpu = !!(await self.navigator.gpu?.requestAdapter().catch(() => null));
    postMessage({ tipo: "avance", avance: 0, gpu });
    const { vocals } = await procesador.separate(izq, der);
    const pcm = new Int16Array(izq.length * 2);
    for (let i = 0; i < izq.length; i++) {
      const l = Math.max(-1, Math.min(1, izq[i] - vocals.left[i]));
      const r = Math.max(-1, Math.min(1, der[i] - vocals.right[i]));
      pcm[2 * i] = l * 32767;
      pcm[2 * i + 1] = r * 32767;
    }
    postMessage({ tipo: "listo", id, pcm }, [pcm.buffer]);
  } catch (e) {
    postMessage({ tipo: "error", id, mensaje: e?.message || String(e) });
  }
};
