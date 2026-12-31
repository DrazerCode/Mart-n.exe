import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { ALTO, ANCHO, ANIMACIONES, CUADROS, FILAS_HOJA, filaDe } from "./animaciones.js";
import { ADORNOS, SITIOS, htmlDelante, htmlDetras, seMueve } from "./adornos.js";
import { ACCESORIOS, BAILES, COMIDAS, FORMAS, GRUPOS, HABITOS, LOGROS, MASCOTAS, TEXTOS } from "./catalogo.js";
import { hojasDe } from "./hojas.js";
import { generoSegun, generosPorArtista } from "./sin-genero.js";
import {
  REGLAS, alimentar, anotarArreglo, arreglosEntre, bautizar, buscarEn, canjear, compararHabitos, completar, cuidar, doradas, elegirForma, ensayar, estadoNuevo,
  etapaDe, formaDe, haciaDonde, lugarDe, obtenidas, oir, pasarDia, ponerAdorno, precioDe, premiar, revisarLogros, sortear, sumarDias, vaACrecer, vestir,
} from "./reglas.js";

const HOY = "2026-12-30", T = { ahora: 1798654800, hoy: HOY };
const cero = () => 0; // «azar» fijo: sale la primera de la bolsa
const raciones = (e) => Object.values(e.despensa).reduce((a, b) => a + b, 0);
const tipos = (r) => r.sucesos.map((s) => s.tipo);
const veces = (n, f, e) => { for (let i = 0; i < n; i++) e = f(e).estado; return e; };
const nacida = (dia = HOY) => veces(REGLAS.cantos, (e) => oir(e, { ...T, hoy: dia }), pasarDia(estadoNuevo(cero), { hoy: dia }).estado);
const crece = { forma: "rockero", habitos: {} };
// Pasan n días seguidos en que se abre la app.
const vivir = (e, n) => { for (let i = 0; i < n; i++) e = pasarDia(e, { hoy: sumarDias(e.dia, 1), crece, azar: cero }).estado; return e; };

// Lo que cuenta Go cuando todavía no hay nada.
const NADA = { generos: [], artistas: [], anime: 0, canciones: 0, ensayo: 0, racha: 0, discos: 0, total: 0, calificadas: 0, letras: 0, completos: 0, favoritas: 0, distintos: 0, dias: 0, decadas: [], hojas: 0, tablaturas: 0, traducidos: 0 };

test("hay una hoja de dibujos para cada mascota, forma y accesorio, todas iguales", () => {
  const hojas = new Set(["huevo", "polluelo", "volanton", ...Object.keys(FORMAS)].flatMap((forma) => MASCOTAS.flatMap((quien) =>
    [{}, ...Object.entries(ACCESORIOS).map(([a, { sitio }]) => ({ [sitio]: a }))].flatMap((ropa) => hojasDe({ quien, forma, ropa })))));
  assert.equal(hojas.size, 4 * 8 + 25 + 4 * 7 + 16); // formas, comunes, propias y las de la cabeza de Juanito
  for (const h of hojas) {
    const png = new URL(`../..${h}`, import.meta.url);
    assert.ok(existsSync(png), h);
    const b = readFileSync(png);
    assert.deepEqual([b.readUInt32BE(16), b.readUInt32BE(20)], [ANCHO * CUADROS, ALTO * FILAS_HOJA], h);
  }
  for (const q of MASCOTAS) assert.deepEqual(Object.keys(TEXTOS[q]), Object.keys(FORMAS));
  for (const b of Object.keys(BAILES)) assert.ok(ANIMACIONES[b], b);
});

test("qué fila se dibuja según la forma", () => {
  assert.equal(filaDe("rockero", "punk"), "punk");
  assert.equal(filaDe("huevo", "punk", 2), "huevo-2");
  assert.equal(filaDe("polluelo", "duerme"), "polluelo");
  assert.equal(filaDe("volanton", "come"), "volanton-musica");
  assert.deepEqual(["punk", "urbano", "ska", "jazz", "bailable"].map((b) => filaDe("polluelo", b)), ["polluelo-rock", "polluelo-ritmo", "polluelo-fiesta", "polluelo-calma", "polluelo-musica"]);
  assert.equal(filaDe("volanton", "rock-chileno"), "volanton-rock");
  for (const b of ["rock-argentino", "grunge"]) assert.equal(filaDe("polluelo", b), "polluelo-rock");
  assert.equal(filaDe("huevo", "punk"), "huevo-musica");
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
  assert.deepEqual([formas.filter((f) => f === "polluelo").length, formas.filter((f) => f === "volanton").length, formas.filter((f) => f === "rockero").length], [4, 5, 12]);
  assert.deepEqual([e.vida.barriga, e.vida.animo, e.vida.limpieza], [0, 0, 0], "baja, pero no pasa nada más");
  const quien = e.vida.quien, r = pasarDia(e, { hoy: sumarDias(e.dia, 1), azar: cero });
  assert.deepEqual(tipos(r), ["adios", "racion"]);
  assert.deepEqual(r.estado.vidas, [{ quien, forma: "rockero", desde: HOY, hasta: sumarDias(HOY, 20), bien: 0 }]);
  assert.equal(r.estado.vida.dia, 0);
  assert.notEqual(r.estado.vida.quien, quien, "no repite la última");
  assert.ok(obtenidas(r.estado, quien).has("rockero"));
});

test("los días sin abrir la app no cuentan; a los 6 meses se va y no se pierde nada", () => {
  const e = revisarLogros(vivir(nacida(), 11), { ...NADA, discos: 100 }, HOY).estado;
  const casi = pasarDia(e, { hoy: sumarDias(e.dia, REGLAS.ausencia - 1) });
  assert.equal(casi.estado.vida.dia, e.vida.dia + 1);
  const r = pasarDia(e, { hoy: sumarDias(e.dia, REGLAS.ausencia) });
  assert.deepEqual(tipos(r), ["ausencia", "racion"]);
  assert.equal(r.estado.nota, e.vida.quien);
  assert.equal(r.estado.vidas[0].forma, "rockero");
  assert.ok(r.estado.logros.lentes);
  assert.equal(veces(5, (x) => oir(x, T), r.estado).nota, "", "al nacer la otra, la nota se guarda");
  const h = pasarDia(pasarDia(estadoNuevo(), { hoy: HOY }).estado, { hoy: sumarDias(HOY, 400) });
  assert.deepEqual(tipos(h), ["racion"], "un huevo espera lo que sea");
});

test("si se atrasa el reloj del PC no pasa un día ni se queda pegada", () => {
  const e = vivir(nacida(), 3), r = pasarDia(e, { hoy: HOY });
  assert.equal(r.estado.vida.dia, 4);
  assert.equal(pasarDia(r.estado, { hoy: sumarDias(HOY, 1) }).estado.vida.dia, 5);
});

test("cuándo hay que decidir su forma", () => {
  const e = vivir(nacida(), 8); // día 9
  assert.ok(!vaACrecer(e, e.dia));
  assert.ok(vaACrecer(e, sumarDias(e.dia, 1)));
  assert.ok(!vaACrecer(e, sumarDias(e.dia, 200)), "ya se habrá ido");
  assert.equal(etapaDe(pasarDia(e, { hoy: sumarDias(e.dia, 1), crece }).estado.vida.dia), "adulto");
});

test("azar con memoria: no repite la última y todas terminan saliendo", () => {
  for (let i = 0; i < 50; i++) assert.notEqual(sortear(["maqui", "bodoca"]), "bodoca");
  const n = { maqui: 0, mamerta: 0, bodoca: 0 };
  for (let i = 0; i < 100; i++) n[sortear(["maqui", "bodoca"], () => i / 100)]++;
  assert.ok(n.mamerta > n.maqui, "la que nunca ha salido pesa más");
});

const h = (generos, ensayo = 0, dias = 9, cuidados = 0) => ({ generos: Object.entries(generos).map(([genero, x]) => ({ genero, noche: 0, nuevas: 0, ...(typeof x === "number" ? { veces: x } : x) })), ensayo, dias, cuidados });

test("la forma sale de lo que se hace más que de costumbre, no de lo que más se hace", () => {
  const siempre = h({ Punk: 700, Rap: 100, Cumbia: 200 }, 90 * 600, 90);
  const forma = (a) => haciaDonde(compararHabitos(a, siempre));
  assert.equal(forma(h({ Punk: 70, Rap: 10, Cumbia: 20 }, 9 * 600)), "chucao", "lo de siempre");
  assert.equal(forma(h({ Punk: 50, Rap: 40, Cumbia: 10 }, 9 * 600)), "bailarin", "aunque suene más punk");
  assert.equal(forma(h({ Punk: 70, Rap: 10, Cumbia: 20 }, 9 * 2400)), "trovador");
  assert.equal(forma(h({ Punk: 70, Rap: 10, Cumbia: 20 }, 9 * 600, 9, 40)), "guardian");
  assert.equal(forma(h({ Punk: { veces: 70, noche: 40 }, Rap: 10, Cumbia: 20 }, 9 * 600)), "nocturno");
  assert.equal(forma(h({ Punk: 70, Rap: 10, Cumbia: { veces: 20, nuevas: 20 } }, 9 * 600)), "explorador");
  assert.equal(forma(h({ Rap: 1, Punk: 1 }, 9 * 600)), "chucao", "dos canciones no dicen nada");
  for (const f of HABITOS) assert.equal(compararHabitos(h({}, 0, 0), h({}, 0, 0))[f], 0.5, "sin datos, todo igual");
});

test("la Dorada sale cuando ya están las otras siete de esa mascota", () => {
  const e = nacida(), { quien } = e.vida;
  const vidas = Object.keys(FORMAS).filter((f) => f !== "dorado").map((forma) => ({ quien, forma }));
  const igual = compararHabitos(h({}), h({}));
  assert.equal(elegirForma({ ...e, vidas: vidas.slice(1) }, igual), "chucao");
  assert.equal(elegirForma({ ...e, vidas }, igual), "dorado");
  assert.equal(elegirForma({ ...e, vidas: [...vidas, { quien, forma: "dorado" }] }, igual), "chucao");
});

test("la forma es la más suya entre las que faltan", () => {
  const e = nacida(), { quien } = e.vida, con = (...formas) => ({ ...e, vidas: formas.map((forma) => ({ quien, forma })) });
  const h = { rockero: 0.7, bailarin: 0.65, trovador: 0.5, explorador: 0.3, guardian: 0.4, nocturno: 0.2 };
  assert.equal(elegirForma(e, h), "rockero");
  assert.equal(elegirForma(con("rockero"), h), "bailarin", "la segunda que más subió");
  assert.equal(elegirForma(con("rockero", "bailarin"), h), "chucao", "ninguna de las que faltan subió");
  assert.equal(elegirForma(con("rockero", "bailarin", "chucao"), h), "trovador", "la que más se acerca");
  assert.equal(elegirForma({ ...e, vidas: [{ quien: "otra", forma: "rockero" }] }, h), "rockero", "cada mascota lleva las suyas");
  // Ocho vidas llenan el álbum de una, sin repetir y con la Dorada al final.
  let x = con();
  for (let i = 0; i < 8; i++) x = { ...x, vidas: [...x.vidas, { quien, forma: elegirForma(x, h) }] };
  assert.equal(new Set(x.vidas.map((v) => v.forma)).size, 8);
  assert.equal(x.vidas.at(-1).forma, "dorado");
  assert.equal(elegirForma(x, h), "rockero", "con el álbum lleno, manda lo que haces");
});

test("a quien siempre escucha rock también le sale Rockero", () => {
  const habitos = compararHabitos(h({ Rock: 100 }), h({ Rock: 800, Cumbia: 200 })), e = nacida();
  assert.ok(habitos.rockero < REGLAS.habito);
  assert.equal(elegirForma({ ...e, vidas: [{ quien: e.vida.quien, forma: "chucao" }] }, habitos), "rockero");
});

test("la música sin género cuenta como la baila", () => {
  const porArtista = generosPorArtista([{ artista: "Metálica", genero: "Metal", canciones: 9 }, { artista: "Metálica", genero: "Pop", canciones: 2 }, { artista: "Metálica", genero: "", canciones: 50 }]);
  const segun = (g) => generoSegun({ genero: "", artista: "", marcas: null, ...g }, porArtista);
  assert.deepEqual([segun({ artista: "metalica" }), segun({ artista: "Metálica", genero: "Jazz" }), segun({ artista: "Metálica", marcas: ["En vivo", "Anime"] }), segun({ artista: "Otro" })], ["Metal", "Jazz", "Anime", ""]);
  const generos = [{ genero: segun({ artista: "metalica" }), artista: "metalica", veces: 50 }, { genero: "", artista: "Chancho en Piedra", veces: 50 }];
  assert.deepEqual(revisarLogros(estadoNuevo(cero), { ...NADA, generos }, HOY).sucesos[0].nuevos, ["tachas", "afro"], "y el artista con baile propio también");
});

test("los adornos: cada uno con su hoja, a la medida", () => {
  for (const [id, a] of Object.entries(ADORNOS)) {
    const b = readFileSync(new URL(`../../img/adornos/${id}.png`, import.meta.url));
    assert.deepEqual([b.readUInt32BE(16), b.readUInt32BE(20)], [a.w, a.h * a.cuadros], id);
    assert.ok(SITIOS[a.sitio] && precioDe(id) > 0 && [1, 8].includes(a.cuadros), id);
  }
});

test("los adornos se canjean por la comida que más hay y quedan para siempre", () => {
  const e = { ...nacida(), despensa: { croqueta: 30, maqui: 10, hueso: 5, sandia: 0 } };
  let r = canjear(e, "campanil", HOY);
  assert.deepEqual([r.sucesos, r.estado.adornos], [[], {}], "no alcanza");
  r = canjear(e, "ampli", HOY);
  assert.deepEqual(r.sucesos, [{ tipo: "adorno", id: "ampli" }]);
  assert.equal(raciones(r.estado), 15);
  assert.ok(r.estado.despensa.hueso >= 4, "sale de la que más hay");
  assert.deepEqual(r.estado.puestos, { izquierda: "ampli" }, "se pone solo");
  assert.equal(raciones(canjear({ ...r.estado, despensa: e.despensa }, "ampli", HOY).estado), 45, "no se paga dos veces");
  const otra = vivir(r.estado, REGLAS.vida);
  assert.ok(otra.adornos.ampli && otra.puestos.izquierda === "ampli" && otra.vidas.length, "sigue en la vida siguiente");
});

test("poner adornos: uno por sitio, y los del suelo pasan por los dos lados", () => {
  let e = { ...nacida(), adornos: { ampli: HOY, fogata: HOY, casa: HOY, campanil: HOY, puente: HOY, lluvia: HOY } };
  const pon = (id) => { e = ponerAdorno(e, id).estado; return e.puestos; };
  assert.deepEqual(pon("ampli"), { izquierda: "ampli" });
  assert.deepEqual(pon("ampli"), { derecha: "ampli" });
  assert.deepEqual(pon("fogata"), { derecha: "ampli", izquierda: "fogata" });
  assert.deepEqual(pon("fogata"), { izquierda: "ampli", derecha: "fogata" }, "se cambian de lado");
  assert.deepEqual(pon("casa"), { izquierda: "casa", derecha: "fogata" }, "lleno: reemplaza");
  assert.deepEqual(pon("fogata"), { izquierda: "casa" });
  pon("campanil");
  assert.equal(pon("puente").fondo, "puente");
  assert.equal(lugarDe(e, "campanil"), "");
  assert.ok(seMueve(e.puestos));
  assert.equal(pon("puente").fondo, undefined);
  assert.ok(!seMueve(e.puestos), "la casa no gasta reloj");
  pon("lluvia");
  assert.match(htmlDelante(e.puestos), /lluvia/);
  assert.doesNotMatch(htmlDetras(e.puestos), /lluvia/);
  assert.deepEqual(ponerAdorno(e, "disco").estado.puestos, e.puestos, "no lo tiene");
  assert.deepEqual(completar({ version: 1 }).puestos, {}, "un estado de antes");
});

test("los accesorios se ganan una vez y va uno por sitio", () => {
  const metas = { generos: [{ genero: "Hip-Hop", veces: 60 }, { genero: "Rap", veces: 40 }, { genero: "Trap", veces: 99 }], artistas: [], canciones: 1000, ensayo: 0, racha: 6, discos: 5, decadas: [] };
  const r = revisarLogros(estadoNuevo(cero), metas, HOY);
  assert.deepEqual(r.sucesos[0], { tipo: "logro", nuevos: ["audifonos", "gorra"] });
  assert.deepEqual(tipos(revisarLogros(r.estado, metas, HOY)), []);
  let e = vestir(vestir(r.estado, "audifonos").estado, "gorra").estado;
  assert.deepEqual(e.ropa, { cabeza: "gorra" });
  assert.deepEqual(vestir(e, "boina").estado.ropa, { cabeza: "gorra" }, "no la tiene");
  assert.deepEqual(vestir(e, "gorra").estado.ropa, {});
});

const oidas = (...artistas) => ({ ...NADA, artistas: artistas.map(([artista, veces, disco = artista]) => ({ artista, disco, veces })) });

test("los accesorios de bandas: 30 canciones, también en compilados y con el guion raro", () => {
  const r = revisarLogros(estadoNuevo(cero), oidas(["Los Jaivas", 20], ["Los Jaivas feat. Otro", 10, "Varios"], ["blink\u2010182", 30], ["Pearl Jam", 29]), HOY);
  assert.deepEqual(r.sucesos, [{ tipo: "logro", nuevos: ["skate", "poncho", "zampona"] }]);
  const mas = revisarLogros(estadoNuevo(cero), oidas(["Candelabro, Matías Ávila", 30], ["Mago de Oz", 30], ["Digimon Adventure", 12], ["Wada Kouji", 18, "Varios"], ["Kendrick Lamar", 29], ["The Beatles", 30]), HOY);
  assert.deepEqual(mas.sucesos, [{ tipo: "logro", nuevos: ["pepper", "candelabro", "violin", "antiparras"] }]);
});

test("Juanito: a las 300 de Chancho en Piedra, el huevo siguiente lo trae y después sale al azar", () => {
  const casi = oidas(["Chancho en Piedra", 299]), ya = oidas(["Chancho en Piedra", 300]);
  assert.ok(!revisarLogros(nacida(), casi, HOY).estado.logros.juanito);
  let e = nacida();
  const primera = e.vida.quien;
  let r = revisarLogros(e, ya, HOY);
  assert.deepEqual(r.sucesos.at(-1), { tipo: "secreta", quien: "juanito" });
  assert.deepEqual(tipos(revisarLogros(r.estado, ya, HOY)), [], "se gana una vez");
  assert.equal(r.estado.vida.quien, primera, "no cambia a la que ya nació");
  e = vivir(r.estado, REGLAS.vida);
  assert.equal(e.vida.quien, "juanito");
  assert.equal(revisarLogros(estadoNuevo(cero), ya, HOY).estado.vida.quien, "juanito", "si hay un huevo, es ese");
  for (let i = 0; i < 40; i++) assert.notEqual(sortear(["maqui"], () => i / 40), "juanito", "sin ganarlo no sale");
  const salen = new Set(Array.from({ length: 40 }, (_, i) => sortear(["juanito", "maqui"], () => i / 40, { juanito: HOY })));
  assert.deepEqual([...salen].sort(), ["bodoca", "juanito", "mamerta"]);
});

test("qué hojas lleva puestas", () => {
  const h = (quien, forma, ropa) => hojasDe({ quien, forma, ropa }).map((x) => x.match(/([\w-]+)\.png/)[1]);
  assert.deepEqual(h("mamerta", "chucao", { cuello: "poncho", manos: "zampona" }), ["mamerta", "poncho", "mamerta-zampona"]);
  assert.deepEqual(h("juanito", "chucao", { cabeza: "espinas", cuello: "pepper", manos: "violin" }), ["juanito", "pepper", "juanito-violin", "juanito-espinas"]);
  assert.deepEqual(h("maqui", "dorado", { manos: "trompeta" }), ["dorado", "trompeta"]);
  assert.deepEqual(h("juanito", "chucao", {}), ["juanito", "juanito-gorro"]);
  assert.deepEqual(h("juanito", "chucao", { cabeza: "boina" }), ["juanito", "juanito-boina"], "se saca el gorro");
  assert.deepEqual(h("juanito", "dorado", {}), ["juanito-dorado"], "ya lleva corona");
  assert.deepEqual(h("bodoca", "polluelo", { cabeza: "boina" }), ["bodoca"], "las crías no se visten");
});

test("nombre, arreglos y estados de versiones anteriores", () => {
  const e = estadoNuevo(cero);
  assert.equal(bautizar(e, "bodoca", "  Bodo ").estado.apodos.bodoca, "Bodo");
  assert.deepEqual(bautizar(bautizar(e, "bodoca", "Bodo").estado, "bodoca", " ").estado.apodos, {});
  let a = anotarArreglo(anotarArreglo(e, "2026-01-01").estado, HOY).estado;
  a = anotarArreglo(a, HOY).estado;
  assert.deepEqual(a.cuidados, { [HOY]: 2 }, "los viejos se olvidan");
  assert.equal(arreglosEntre(a, HOY, sumarDias(HOY, 1)), 2);
  assert.equal(arreglosEntre(a, sumarDias(HOY, -9), HOY), 0);
  assert.deepEqual(completar({ version: 1, apodos: { maqui: "M" } }).logros, {});
  assert.deepEqual(Object.keys(completar({ apodos: { maqui: "M" } }).apodos), ["maqui"]);
});

test("ninguna regla cambia el estado que recibe", () => {
  const e = Object.freeze(nacida()), antes = JSON.stringify(e);
  oir(e, T); ensayar(e, 900, T); premiar(e, "aviso"); buscarEn(e, 0); cuidar(e, "juega"); pasarDia(e, { hoy: "2027-01-01" });
  assert.equal(JSON.stringify(e), antes);
});

test("la comida predilecta llena el doble", () => {
  const con = (quien, comida) => {
    const e = estadoNuevo(() => 0);
    Object.assign(e.vida, { quien, dia: 3, barriga: 1 });
    e.despensa[comida] = 1;
    return alimentar(e, comida).estado.vida.barriga;
  };
  assert.deepEqual([con("bodoca", "croqueta"), con("mamerta", "hueso"), con("maqui", "maqui"), con("juanito", "sandia")], [3, 3, 3, 3]);
  assert.equal(con("bodoca", "hueso"), 2);
});

test("los logros: niveles, comida por los primeros y medalla dorada por el último", () => {
  const e = estadoNuevo(cero), hay = (x) => Object.values(x.despensa).reduce((a, b) => a + b, 0);
  let r = revisarLogros(e, { ...NADA, calificadas: 24 }, HOY);
  assert.deepEqual(r.sucesos, []);
  r = revisarLogros(e, { ...NADA, calificadas: 120 }, HOY); // dos niveles de una vez
  assert.deepEqual(r.sucesos, [{ tipo: "medallas", ganados: [{ id: "puntuar", nivel: 0, meta: 25 }, { id: "puntuar", nivel: 1, meta: 100 }], raciones: 9 }]);
  assert.equal(hay(r.estado), hay(e) + 9);
  assert.deepEqual(revisarLogros(r.estado, { ...NADA, calificadas: 120 }, HOY).sucesos, [], "se gana una vez");
  assert.deepEqual(revisarLogros(r.estado, NADA, HOY).estado.medallas.puntuar.length, 2, "no se pierde si después baja");
  r = revisarLogros(r.estado, { ...NADA, calificadas: 500 }, HOY);
  assert.deepEqual([r.sucesos[0].raciones, doradas(r.estado)], [0, ["puntuar"]]);
  const letras = (n, total) => revisarLogros(e, { ...NADA, letras: n, total }, HOY).estado.medallas.letras.length;
  assert.deepEqual([letras(2200, 2347), letras(2346, 2347), letras(2347, 2347)], [2, 2, 3], "la última es toda la Colección");
  const epocas = (...decadas) => revisarLogros(e, { ...NADA, decadas }, HOY).estado.medallas.decadas.length;
  assert.deepEqual([epocas(1950, 1960, 1970, 1980, 1990, 2000, 2010), epocas(1960, 1970, 1980, 1990, 2000, 2010, 2020)], [0, 1]);
  assert.ok(Object.values(LOGROS).every((l) => GRUPOS[l.grupo] && l.metas.length <= 3));
});
