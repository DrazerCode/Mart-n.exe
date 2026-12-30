"""Juanito, el chancho de Chancho en Piedra: mascota secreta. Mismas filas, accesorios y tamaño que el chucao (sprites.py).

    python3 juanito.py <carpeta de salida>

Números = colores propios: 1 piel, 2 luz, 3 sombra, 6 hoyitos de la nariz, 7 jardinera, 8 costura."""
import os, sys
import sprites as s, perras as p
from sprites import pon, lienzo, sobre, correr, inclinar, espejo, OX, OY, SUELO
COLORES = {'1': '#F0D653', '2': '#FBF0A4', '3': '#C9A22E', '6': '#9A4B35', '@': '#F2A88C', '7': '#D8443F', '8': '#F0806C', '9': '#A32C30', '4': '#2F7350', '5': '#1E4A37', '0': '#86C78F'}
CABEZA = """
.....2................
.....12...........11..
.....113.111111112111.
.....1131111111111133.
.....311111111111113..
......1111111111111...
.....11111111111111...
.....21111111111111...
.....11111111111111...
.....3111111111111....
......33111111111....."""
JOCKEY = [("....55...\n..444444.\n.40444444\n.44444444\n...0000000", 9, -3, 'cabeza')]
TRONCO = """
.
.
.
.
.
.
.
.
.
.......777777777......
......87711111778.....
.....1177111111771....
....11187111111187....
....111a71111111771...
....77777777777777....
....87777777777777....
....77777777777777....
.....777777777777....."""
PANUELO = [("444.444\n4445444\n.44544.\n.44.44.\n.4...4.", 10, 10, 'cuerpo')]
BRAZO = {'abajo': (2, 11, "..11\n.111\n1113\n.112\n..22"), 'media': (5, 11, "11...\n1112.\n.3122"), 'arriba': (0, 5, "22...\n211..\n.111.\n..111\n...11")}
PATAS = {'normal': "777777.77777\n77777..77777\n22122..22122", 'paso1': "777777.77777\n77777..22122\n22122.......", 'paso2': "777777.77777\n22122..77777\n.......22122", 'salto': "777777.77777\n77777..77777\n22122..22122", 'abiertas': "777777.777777\n77777...77777\n22122...22122"}
COLA = ".11.\n1..1\n.1.1\n..11"
NARIZ = "3@@@@\n3@6@6\n33@@@"
BOCA = {'cerrado': (14, 9, "33"), 'abierto': (13, 9, "KKKK\n.Kss"), 'cantando': (13, 8, "KKKKK\nKKsss\n.Kss.")}
OJOS = {**s.OJOS, 'normal': (12, 3, ".uu.\nuuKK\nuuKK\n.uu."), 'pestaneo': (12, 5, "KKKK"), 'arriba': (12, 2, ".KK.\nuKKu\nuuuu\n.uu.")}

# Lo que va en la cabeza y la cara lleva hoja propia: al agacharse, su cabeza baja menos que las otras.
# El gorro verde también, para poder sacárselo cuando lleva otra cosa ahí («gorro» no es un accesorio que se gane).
s.ROPA['gorro'], s.SITIO['gorro'] = JOCKEY, 'cabeza'
PROPIA = [r for r in s.ROPA if r in s.POR_MASCOTA or s.SITIO[r] in ('cabeza', 'cara')]

def juanito(ojo='normal', pico='cerrado', ala='abajo', patas='normal', cola=(0, 0), cabeza=(0, 0), cuerpo=0, alto=0, ladeo=0, gira=False, fx=(), lleva=(), ropa=None, forma=None, fondo=()):
    def capa(m, dx=0, dy=0): return pon(lienzo(), m, OX+dx, OY+dy)
    b = cuerpo; hx, hy = cabeza; hy = min(hy, 5)
    pegado = lambda piezas: [capa(m, dx+(hx if d == 'cabeza' else 0), dy+b+(hy if d == 'cabeza' else 0)) for m, dx, dy, d in piezas]
    puesto = s.ocupa(lleva)
    if ropa is not None:
        r = lienzo()
        if lleva and s.SITIO[ropa] in puesto: return r
        if ropa in s.MANO_DE and cabeza[1] >= 4: return r  # come o baja la cabeza: lo deja a un lado
        r = sobre(r, *pegado(p.AL_HOCICO(ropa, 1, 1)))
        if ropa == 'guitarra': r = sobre(r, capa("..11\n.112\n22..", 9, 11+b+(ala == 'media')))
        if ropa in s.MANO_DE: m, dx, dy = s.MANO_DE[ropa]; r = sobre(r, capa(m.replace('n', '1').replace('N', '2'), dx, dy+b))
    else:
        x, y, m = OJOS[ojo]; bx, by, bm = BOCA[pico]; ax, ay, am = BRAZO[ala or 'abajo']
        f = s.FORMAS[forma] if forma else None
        rasgo = [q for q in (f['rasgo'] if f else ()) if q[3] == 'cabeza']
        r = sobre(capa(COLA, min(cola[0], 0), 12+cola[1]+b), capa(PATAS[patas], 5, 17), capa(TRONCO, 0, b), *([] if 'cuello' in puesto else pegado(PANUELO)),
                  *([capa(am, ax, ay+b)] if ala != 'arriba' else []), capa(CABEZA, hx, hy+b), *([capa(am, ax, ay+b)] if ala == 'arriba' else []), *([capa("KK", 12+hx, 2+hy+b)] if ojo in ('normal', 'arriba', 'duda') else []),
                  capa(m, x+hx, y+hy+b), capa(NARIZ, 16+hx, 5+hy+b), capa(bm, bx+hx, by+hy+b), *pegado(rasgo), *pegado(p.BAJA_HOCICO(lleva)))
    if ladeo: r = inclinar(r, ladeo, SUELO)
    if alto: r = correr(r, 0, -alto)
    if gira: r = espejo(r)
    return s.con_fondo(r, fondo, fx) if ropa is None else r

# ---------- La cría y el joven ----------
CHANCHITO = """
..2........1..
..12.111..113.
..1311111113..
...1111111111.
..111111111111
..111111111111
..111111111111
..31111111111.
...3111111113.
...111111111..
..11122221111.
..31112221113."""
def cria(ojo='normal', pico=0, ala=0, alto=0, abajo=0, ladeo=0, patas=1, gira=False, fx=(), x0=12, y0=None):
    y0 = SUELO-14 if y0 is None else y0; im = lienzo()
    pon(im, ["1.\n.1\n11", "11\n1.\n.1"][ala], x0, y0+8+abajo)
    if patas: pon(im, "11...11\n66...66", x0+4, y0+12)
    pon(im, CHANCHITO, x0, y0+abajo)
    x, y, m = {'normal': (8, 4, "uK\nuK"), 'pestaneo': (8, 5, "KK"), 'feliz': (7, 4, ".EE.\nE..E"), 'cerrado': (7, 4, "E..E\n.EE.")}[ojo]; pon(im, m, x0+x, y0+y+abajo)
    pon(im, "@@@@\n@6@6\n@@@@", x0+11, y0+5+abajo); pon(im, ["33", "KKK\n.ss"][pico], x0+9, y0+8+abajo)
    if ladeo: im = inclinar(im, ladeo, SUELO)
    if alto: im = correr(im, 0, -alto)
    if gira: im = espejo(im)
    for m, x, y in fx: im = pon(im, m, x, y)
    return im
JOVEN = """
.2...........1.
.12..1111...11.
.113111111.113.
..11111111113..
.111111111111..
.1111111111111.
.1111111111111.
.3111111111111.
..33111111111..
...7711111877..
..177111111771.
..117111111711.
..777777777777.
..877777777777.
..777777777777.
..77777.77777.."""
AL_REVES = "....55....\n..440444..\n.44044444.\n5444444444\n00........"
def joven(ojo='normal', pico=0, ala=0, alto=0, abajo=0, ladeo=0, patas=0, gira=False, fx=()):
    """Más chico, con el jockey al revés."""
    im = lienzo(); x0, y0 = OX+3, SUELO-17
    pon(im, COLA, x0-3, y0+10+abajo)
    pon(im, ["2212..22122", "2212...2212", ".2212.2212."][patas], x0+2, y0+16)
    pon(im, JOVEN, x0, y0+abajo); pon(im, "44.44\n44544\n.4.4.", x0+6, y0+9+abajo)
    pon(im, ["11\n11\n22", "22.\n111\n.11"][ala], x0+[1, -1][ala], y0+[11, 8][ala]+abajo)
    x, y, m = {'normal': (8, 3, ".uu\nuKK\nuKK"), 'pestaneo': (8, 5, "KKK"), 'feliz': (8, 4, ".EE.\nE..E"), 'cerrado': (8, 4, "E..E\n.EE.")}[ojo]; pon(im, m, x0+x, y0+y+abajo)
    pon(im, "@@@@\n@6@6\n3@@@", x0+11, y0+4+abajo); pon(im, ["33", "KKK\n.ss"][pico], x0+9, y0+7+abajo)
    pon(im, AL_REVES, x0+2, y0-3+abajo)
    if ladeo: im = inclinar(im, ladeo, SUELO)
    if alto: im = correr(im, 0, -alto)
    if gira: im = espejo(im)
    for m, x, y in fx: im = pon(im, m, x, y)
    return im
def hoja():
    a, v = s.polluelo, s.volanton
    h = {k: [juanito(**c) for c in x] for k, x in s.C.items()}
    s.polluelo, s.volanton = cria, joven
    try: h.update(s.crias())
    finally: s.polluelo, s.volanton = a, v
    return h
def ropa_de(forma):
    c = s.FORMAS[forma]['color']
    return {**COLORES, '7': c['b'], '8': c['T'], '9': c['n'], **{l: c[l] for l in 'tT'}}
def main(sal):
    os.makedirs(sal, exist_ok=True)
    s.guardar(hoja(), f'{sal}/juanito.png', COLORES)
    for f in s.FORMAS: s.guardar({k: [juanito(**c, forma=f) for c in x] for k, x in s.C.items()}, f'{sal}/juanito-{f}.png', ropa_de(f))
    for r in PROPIA: s.guardar({k: [juanito(**c, ropa=r) for c in x] for k, x in s.C.items()}, f'{sal}/juanito-{r}.png', COLORES)
if __name__ == '__main__': main(sys.argv[1])
