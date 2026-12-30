"""Dibuja al chucao cuadro por cuadro y arma las hojas de sprites (PNG).

Cada animación es una FILA de 8 cuadros de 40×34 píxeles. La hoja «chucao.png» trae el pájaro y
cada accesorio tiene su propia hoja con los mismos cuadros, para ponerse encima.
Los dibujos son los mapas de letras de más abajo: una letra = un píxel de color (ver COLOR).

    python3 sprites.py <carpeta de salida>        (pide numpy y pillow)
"""
import sys, os, json, math
import numpy as np
from PIL import Image

W, H, N = 40, 34, 8
COLOR = {
 't': '#6E4B30', 'T': '#573A25',                                   # cola
 'b': '#8A6240', 'B': '#A47C54', 'd': '#6F4D31',                    # lomo: base, luz, sombra
 'n': '#5A3D27', 'N': '#7A5636',                                   # ala
 'c': '#E9A15F', 'o': '#CF6A35', 'O': '#B35527',                    # ceja y pecho
 'w': '#EFE7D6', 'W': '#D8CDB6', 'g': '#6B6253',                    # panza y barras
 'y': '#8C7A60', 'z': '#66573F', 'r': '#A23B2E',                    # pico y boca
 'E': '#211A12', 'e': '#FFFFFF', 'l': '#C79A4A', 'L': '#A67E38',     # ojo y patas
 'f': '#9B8262', 'F': '#B79E7B', 'h': '#7C664A', 'p': '#D8C19A', 'k': '#E3A06B',  # plumón
 'q': '#F1E8D4', 'Q': '#D9CCB0', 'm': '#8FA262', 'M': '#6B7D42', 'u': '#FFFBF0',  # huevo
 'a': '#DAA339', 'A': '#B5820A', 'x': '#F4E5C5',                    # mostaza (notas, brillos)
 'v': '#A3B77B', 'V': '#4C5E2B', 'i': '#3A4557', 'I': '#5E6F88', 'j': '#8FA3BC',
 'R': '#C2412F', 's': '#E46A54', 'S': '#8E2C20', 'G': '#D9B66B', 'H': '#B98F45',
 'P': '#865988', 'D': '#B583B8', 'K': '#14110C', 'Z': '#A9C2D2',
}
RGBA = {k: tuple(int(v[i:i+2], 16) for i in (1, 3, 5)) + (255,) for k, v in COLOR.items()}

def lienzo(): return np.full((H, W), '.', dtype='<U1')
def pon(im, mapa, x=0, y=0):
    """Pinta un mapa de letras en (x, y). El punto es transparente."""
    for f, fila in enumerate(mapa.strip('\n').split('\n')):
        for c, l in enumerate(fila):
            if l not in '. ' and 0 <= y+f < H and 0 <= x+c < W: im[y+f, x+c] = l
    return im
def correr(im, dx=0, dy=0):
    r = lienzo()
    ys, xs = np.nonzero(im != '.')
    for y, x in zip(ys, xs):
        if 0 <= y+dy < H and 0 <= x+dx < W: r[y+dy, x+dx] = im[y, x]
    return r
def inclinar(im, k, base):
    """Se ladea: cada fila se corre más mientras más arriba está. k = píxeles en lo más alto."""
    r = lienzo()
    for y in range(H):
        d = round(k*(base-y)/20) if y < base else 0
        for x in range(W):
            if im[y, x] != '.' and 0 <= x+d < W: r[y, x+d] = im[y, x]
    return r
def espejo(im): return im[:, ::-1].copy()
def sobre(*capas):
    r = lienzo()
    for c in capas: r = np.where(c != '.', c, r)
    return r

# ---------- El adulto, por partes (rejilla de 22×20; se ubica en OX, OY) ----------
OX, OY, SUELO = 8, 13, 33
COLA = """
.t....................
tt....................
tTt...................
ttT...................
.ttT..................
.tTt..................
.ttTt.................
..tTt.................
..ttTt................
...tt................."""
CUERPO = """
.
.
.
.
.
.
.......bbbbbbbb.......
.....BBbbbbbbbbb......
...BBbbbbbbbbboooooO..
..BbbbbbbbbbooooooO...
..bbbbbbbbbbooooooO...
..bbbbbbbbbwwooooOw...
..dbbbbbbbbwgwgwgww...
...dbbbbbbwwwwwwwww...
...ddbbbwgwgwgwgwW....
....dddbwwwwwwwwW.....
......ddwgwgwgW......."""
CABEZA = """
.
...........BBBB.......
.........BBbbbbbb.....
.........bbbbccccb....
........bbbbcooooo....
........bbboooooooo...
........bbboooooooo...
.......bbbbooooooooo..
.......bbboooooooooO..
.........booooooOO...."""
ALA = """
.
.
.
.
.
.
.
.
.
.
..nNnnnn..............
..nnNNnnn.............
...nnnNNnn............
....nnnnnNn...........
......nnnn............"""
ALA_ARRIBA = """
.
.
.
..nn..................
.nNNnn................
..nnNNnn..............
...nnnNNnn............
....nnnnNNn...........
.....nnnnnnn..........
......nnnnnn..........
.......nnnn..........."""
ALA_MEDIA = """
.
.
.
.
.
.
.
.
nnnn..................
.nNNNnnnn.............
..nnnNNNnn............
....nnnnnnn...........
......nnnn............"""
PATAS = {'normal': "l...l\nl...l\nl...l\nLl..Ll".replace('\nl...l\nl...l\nl...l', '\nl...l\nl...l'),
 'paso1': "l...l\nl...Ll\nLl....", 'paso2': "l...l\nLl..l\n....Ll", 'salto': ".l...l\nl...l\n......", 'abiertas': "l....l\nl.....l\nLl....Ll"}
OJOS = {'normal': (14, 5, "Ee\nEE"), 'pestaneo': (14, 6, "EE"), 'feliz': (13, 5, ".EE.\nE..E"), 'cerrado': (13, 6, "E..E\n.EE."),
 'arriba': (14, 4, "eE\nEE"), 'duda': (14, 4, "eee\neEE\n"), 'rudo': (13, 4, "EE..\n.EEE\n.EeE"), 'medio': (13, 5, "EEEE\n.eE.")}
PICOS = {'cerrado': (18, 6, "yyy\nzz."), 'abierto': (18, 5, ".yyy\nyrr.\nzrr.\n.zz."), 'cantando': (18, 4, "..yy\nyyr.\nyrr.\nzrz.\n.zz.")}

def adulto(ojo='normal', pico='cerrado', ala='abajo', patas='normal', cola=(0, 0), cabeza=(0, 0), cuerpo=0, alto=0, ladeo=0, gira=False, fx=(), ropa=None):
    """Un cuadro. cuerpo = px que baja al agacharse; alto = px que salta; cabeza y cola = (dx, dy).
    Con ropa='nombre' devuelve solo ese accesorio, en la misma pose."""
    def capa(m, dx=0, dy=0): return pon(lienzo(), m, OX+dx, OY+dy)
    b = cuerpo; hx, hy = cabeza
    x, y, m = OJOS[ojo]; px, py, pm = PICOS[pico]
    alas = {'abajo': ALA, 'arriba': ALA_ARRIBA, 'media': ALA_MEDIA}
    tronco = CUERPO if hy < 4 else CUERPO.replace('o', 'b').replace('O', 'd').replace('bbwwbbbbdww', 'bbbbbbbbdww')
    piernas = capa(PATAS[patas], 9, 17)
    partes = [capa(COLA, cola[0], cola[1]+b), capa(tronco, 0, b), capa(CABEZA, hx, hy+b), capa(m, x+hx, y+hy+b), capa(pm, px+hx, py+hy+b)]
    la = [capa(alas[ala], 0, b)] if ala else []
    if ropa is None: r = sobre(piernas, *partes, *la)
    else:
        r = lienzo()
        for m2, dx, dy, donde in ROPA[ropa]:
            r = sobre(r, capa(m2, dx+(hx if donde == 'cabeza' else 0), dy+b+(hy if donde == 'cabeza' else 0)))
        if ropa == 'guitarra': r = sobre(r, capa(["..nn\n.nNn\nnNn.", "..nn\n..Nn\n.nN.\n.nn."][ala == 'media'], 9, 11+b))
        if ropa == 'bufanda' and ala == 'arriba': r = np.where(la[0] != '.', '.', r)
    if ladeo: r = inclinar(r, ladeo, SUELO)
    if alto: r = correr(r, 0, -alto)
    if gira: r = espejo(r)
    if ropa is None:
        for (m, x, y) in fx: r = pon(r, m, x, y)
    return r

# ---------- Accesorios: (mapa, x, y, a qué va pegado) sobre la rejilla del adulto ----------
ROPA = {
 'audifonos': [("..iiiII\n.iiI...\n.iI....", 9, 0, 'cabeza'), ("RRR\nRsRR\nRsRR\nRRRR\n.RR", 8, 3, 'cabeza')],
 'lentes': [("KKKKKKKKK\n..KjKKjKK\n..KKKKKKK\n...KK.KK.", 9, 4, 'cabeza')],
 'chupalla': [("....GGGGGG....\n....GxGGGH....\n....KKKKKK....\nGGxGGGGGGGGGHH\n.HHHHHHHHHHHH.", 5, -2, 'cabeza')],
 'cresta': [("......P..P...\n...P.DP.DP...\n.P.DPDPPDPP..\n.DPDPPPPPPDP.\nP.DPPPPPPPPD.\nDPPPP....PP..\n.DPP.........\nDPP..........", 6, -3, 'cabeza')],
 'bufanda': [("RRRRRRRRRR\nsRRsRRsRRs\n.SRRRRRRS.", 8, 8, 'cuerpo'), (".RRR\n.sRR\n.RRS\n.RsR\n.R.R", 8, 11, 'cuerpo')],
 'guitarra': [("................hH\n..............HHhH\n.............HH...\n............HH....\n....AAA...HHH.....\n...AaaaAAHHA......\n..AaaaKKaaaaA.....\n..AaaKKKKaaaA.....\n..AaaaKKaaaA......\n...AaaaaaAA.......\n....AAAAA.........", 5, 7, 'cuerpo')],
}
ROPA['guitarra'][0] = (ROPA['guitarra'][0][0].replace('h', 'N'), 5, 7, 'cuerpo')

NOTA = "..aa\n..a.\n..a.\naaa.\naa.."; NOTA2 = ".aaaa\n.a..a\n.a..a\naa.aa\naa.aa"; ZZ = "ZZZZ\n..Z.\n.Z..\nZZZZ"; Z1 = "ZZZ\n.Z.\nZZZ"
DUDA = ".aaa.\naa.aa\n...aa\n..aa.\n.....\n..aa."; GOTA = ".Z\nZZ\nZZ"; CHISPA = ".x.\nxax\n.x."; PUNTO = "a"
CORAZON = ".s.s.\nsesss\n.sss.\n..s.."; POLVO = "W.W\n.W."; RAYO = "..aa\n.aa.\naaaa\n..a.\n.a.."; LETRA = ["www\nwKw\nwww", "wwww\nwKKw\nwKKw\nwwww"]

A = adulto
C = {}  # animación → 8 cuadros (como parámetros, para poder dibujar los accesorios igual)
C['quieto'] = [dict(), dict(), dict(cuerpo=1), dict(cuerpo=1, ojo='pestaneo'), dict(), dict(cola=(1, 0)), dict(cola=(-1, 1)), dict()]
C['habla'] = [dict(pico='abierto', cabeza=(0, 0)), dict(), dict(pico='abierto', cola=(1, 0)), dict(cola=(1, 0)), dict(pico='cantando'), dict(pico='abierto'), dict(cuerpo=1), dict(cuerpo=1)]
C['duerme'] = [dict(ojo='cerrado', patas='normal', cuerpo=k, cola=(-1, 2), cabeza=(0, 1), fx=f) for k, f in
  [(2, ()), (2, [(Z1, 30, 14)]), (2, [(ZZ, 31, 11)]), (3, [(ZZ, 32, 9)]), (3, [(ZZ, 33, 7), (Z1, 30, 13)]), (3, [(ZZ, 34, 5), (ZZ, 31, 11)]), (2, [(ZZ, 32, 9)]), (2, [(ZZ, 33, 7)])]]
C['celebra'] = [dict(cuerpo=2, ojo='feliz'), dict(alto=3, ala='arriba', ojo='feliz', pico='abierto', patas='salto', fx=[(CHISPA, 3, 9)]),
  dict(alto=6, ala='media', ojo='feliz', pico='cantando', patas='salto', fx=[(CHISPA, 2, 7), (CHISPA, 34, 4)]), dict(alto=7, ala='arriba', ojo='feliz', pico='cantando', patas='salto', fx=[(PUNTO, 2, 6), (CHISPA, 34, 3), (CHISPA, 4, 18)]),
  dict(alto=4, ala='media', ojo='feliz', pico='abierto', patas='salto', fx=[(PUNTO, 36, 3), (CHISPA, 3, 17), (CHISPA, 33, 20)]), dict(alto=2, ala='arriba', ojo='feliz', patas='salto', fx=[(PUNTO, 4, 16), (CHISPA, 34, 19)]),
  dict(cuerpo=2, ojo='feliz', fx=[(POLVO, 11, 31), (POLVO, 25, 31)]), dict(cuerpo=1, ojo='feliz')]
# Humores
C['punk'] = [dict(cuerpo=2, ojo='rudo', cabeza=(1, 2)), dict(alto=4, ala='arriba', ojo='rudo', pico='abierto', patas='abiertas', cola=(-1, 1), fx=[(RAYO, 2, 8)]),
  dict(alto=7, ala='arriba', ojo='rudo', pico='cantando', patas='abiertas', cola=(-1, 2), fx=[(RAYO, 2, 6), (RAYO, 34, 5)]), dict(alto=3, ala='media', ojo='rudo', pico='abierto', patas='abiertas', fx=[(RAYO, 34, 7)]),
  dict(cuerpo=2, ojo='rudo', cabeza=(1, 3), fx=[(POLVO, 11, 31), (POLVO, 25, 31)]), dict(ojo='rudo', cabeza=(0, 0), cola=(1, 0)), dict(cuerpo=1, ojo='rudo', cabeza=(1, 3), cola=(-1, 1)), dict(ojo='rudo', cabeza=(0, 0), cola=(1, 0))]
C['tranquila'] = [dict(ojo='cerrado', ladeo=k, cuerpo=c, cola=t, fx=f) for k, c, t, f in
  [(0, 0, (0, 0), [(NOTA, 32, 12)]), (1, 0, (0, 0), [(NOTA, 33, 10)]), (2, 1, (0, 0), [(NOTA, 33, 8)]), (1, 0, (0, 0), [(NOTA, 34, 6)]), (0, 0, (0, 0), [(NOTA, 3, 9)]), (-1, 0, (1, 0), [(NOTA, 2, 7)]), (-2, 1, (1, 0), [(NOTA, 2, 5)]), (-1, 0, (0, 0), [(NOTA, 1, 3)])]]
C['bailable'] = [dict(patas=p, ala=a, ojo='feliz', cuerpo=c, gira=g, ladeo=l, fx=f) for p, a, c, g, l, f in
  [('paso1', 'media', 0, 0, 1, [(NOTA2, 33, 8)]), ('normal', 'abajo', 1, 0, 0, [(NOTA2, 34, 6)]), ('paso2', 'media', 0, 0, -1, [(NOTA2, 34, 4)]), ('normal', 'abajo', 1, 0, 0, ()),
   ('paso1', 'media', 0, 1, 1, [(NOTA, 2, 9)]), ('normal', 'abajo', 1, 1, 0, [(NOTA, 2, 7)]), ('paso2', 'media', 0, 1, -1, [(NOTA, 2, 5)]), ('normal', 'abajo', 1, 1, 0, ())]]
PAN = ["uuuu\nuQuu\nuuu.\nuu..", ".uuu\nuuQu\n.uuu\n..uu", "..uu\n.uuu\nuuQu\nuuu.", "uu..\nuuu.\nuQuu\n.uuu"]
C['folclor'] = [dict(ala='arriba', ojo=o, pico=p, patas=q, cuerpo=c, gira=g, cola=(0, 0), fx=[(PAN[k % 4], x, y)]) for k, (o, p, q, c, g, x, y) in enumerate(
  [('normal', 'cerrado', 'paso1', 0, 0, 5, 11), ('feliz', 'abierto', 'normal', 1, 0, 3, 13), ('normal', 'cerrado', 'paso2', 0, 0, 6, 9), ('feliz', 'abierto', 'normal', 1, 0, 8, 12),
   ('normal', 'cerrado', 'paso1', 0, 1, 31, 11), ('feliz', 'abierto', 'normal', 1, 1, 33, 13), ('normal', 'cerrado', 'paso2', 0, 1, 30, 9), ('feliz', 'abierto', 'normal', 1, 1, 28, 12)])]
# Trabajo: escarba, picotea y saca letras del suelo
C['busca'] = [dict(patas='paso1', cabeza=(1, 1)), dict(cuerpo=1, cabeza=(2, 4), cola=(1, -1), ojo='normal'), dict(cuerpo=2, cabeza=(3, 8), cola=(1, -2), ojo='pestaneo', fx=[(POLVO, 34, 29)]),
  dict(cuerpo=1, cabeza=(2, 5), cola=(1, -1), fx=[(POLVO, 35, 28), ("w", 33, 31)]), dict(cuerpo=2, cabeza=(3, 8), cola=(1, -2), ojo='pestaneo', fx=[(POLVO, 33, 29), ("W", 37, 27)]),
  dict(cuerpo=0, cabeza=(1, 2), ojo='normal', fx=[(NOTA, 31, 20)]), dict(ojo='feliz', cabeza=(0, 0), fx=[(NOTA, 31, 16)]), dict(ojo='feliz', cola=(1, 0), fx=[(NOTA, 32, 12), (CHISPA, 35, 7)])]
C['duda'] = [dict(ojo='duda', ladeo=l, cola=t, cuerpo=c, fx=f) for l, t, c, f in
  [(0, (0, 0), 0, ()), (-2, (0, 1), 0, [(DUDA, 32, 12)]), (-2, (0, 1), 0, [(DUDA, 32, 9)]), (-2, (0, 1), 0, [(DUDA, 32, 8), (GOTA, 13, 11)]), (-2, (0, 1), 0, [(DUDA, 32, 8), (GOTA, 12, 13)]), (0, (0, 0), 1, [(DUDA, 32, 8)]), (2, (0, 1), 0, [(DUDA, 33, 8)]), (2, (0, 1), 0, [(DUDA, 33, 9)])]]
C['carino'] = [dict(ojo='feliz', ladeo=l, cuerpo=c, fx=f) for l, c, f in [(0, 0, [(CORAZON, 32, 14)]), (1, 1, [(CORAZON, 33, 12)]), (0, 0, [(CORAZON, 32, 10)]), (-1, 1, [(CORAZON, 33, 8), (CORAZON, 4, 14)]), (0, 0, [(CORAZON, 32, 6), (CORAZON, 3, 12)]), (1, 1, [(CORAZON, 4, 10)]), (0, 0, [(CORAZON, 3, 8)]), (-1, 1, [(CORAZON, 4, 6)])]]

# ---------- Las etapas anteriores ----------
HUEVO = """
......qqqq......
....qquuqqqq....
...quuqqqqqqq...
..quuqqqmmqqqq..
..quqqqmmMqqqQ..
.quuqqqqmqqqqqQ.
.qqqqqqqqqqqqqQ.
qqmmqqqqqqmmqqQQ
qmmMqqqqqmmMMqQQ
qqMqqqqqqqMMqqQQ
qqqqqqmqqqqqqqQQ
.qqqqmmMqqqqqQQ.
.qqqqqMqqqqqQQQ.
..QqqqqqqqqQQQ..
...QQqqqqQQQQ...
.....QQQQQQ....."""
GRIETA = [[], [(8, 4), (9, 5), (8, 6)], [(8, 4), (9, 5), (8, 6), (7, 7), (6, 6), (5, 7), (4, 6)], [(8, 4), (9, 5), (8, 6), (7, 7), (6, 6), (5, 7), (4, 6), (3, 7), (2, 6), (10, 6), (11, 7), (12, 6), (13, 7), (1, 7)]]
def huevo(dx=0, ladeo=0, g=0, alto=0, abajo=0, fx=()):
    im = pon(lienzo(), HUEVO, 12, SUELO-15)
    for x, y in GRIETA[g]: im[SUELO-15+y, 12+x] = 'h'
    if ladeo: im = inclinar(im, ladeo*1.3, SUELO)
    im = correr(im, dx, -alto)
    for m, x, y in fx: im = pon(im, m, x, y)
    return im
CASCARA_ABAJO = "\n".join(HUEVO.strip('\n').split('\n')[8:])
CASCARA_ARRIBA = "\n".join(HUEVO.strip('\n').split('\n')[:6])
POLLUELO = """
......h.h.......
.....hFfh.......
....FFffffff....
...FfffffffffF..
..FffffffffffF..
..ffffffffkkff..
.fffffffffkkkf..
.ffffffffffkff..
.hfffffpppppff..
.hffffppppppp...
..hfffpppppp....
...hhffpppp.....
................"""
OJO_P = {'normal': (10, 4, "eEE\nEEE\nEEE"), 'pestaneo': (10, 6, "EEE"), 'feliz': (9, 4, ".EE.\nE..E"), 'cerrado': (9, 5, "E..E\n.EE.")}
def polluelo(ojo='normal', pico=0, ala=0, alto=0, abajo=0, ladeo=0, patas=1, gira=False, fx=(), x0=12, y0=None):
    y0 = SUELO-14 if y0 is None else y0
    im = lienzo()
    if patas: pon(im, "l..l\nLl.Ll", x0+6, y0+12)
    pon(im, POLLUELO, x0, y0+abajo)
    x, y, m = OJO_P[ojo]; pon(im, m, x0+x, y0+y+abajo)
    pon(im, ["yy\nz.", ".yy\nyr.\nrr.\n.zz"][pico], x0+14, y0+[6, 5][pico]+abajo)
    pon(im, ["hFh.\nhhFh\n.hh.", "hh..\nhFh.\n.hFh"][ala], x0+[3, 1][ala], y0+[7, 4][ala]+abajo)
    if ladeo: im = inclinar(im, ladeo, SUELO)
    if alto: im = correr(im, 0, -alto)
    if gira: im = espejo(im)
    for m, x, y in fx: im = pon(im, m, x, y)
    return im
VOLANTON = """
.........h.h........
........hbBh........
.......bbbbbbb......
......bbbbbcccb.....
......bbbbkkkkk.....
.t....bbbkkkkkkk....
.tt...bbbkkkkkkk....
.ttt.bbbbkokkkkk....
..tTbbbbbbkkokk.....
..bbbbbbbbkokkok....
.bbbbbbbbbwkkokw....
.bbbbbbbbwwwwwww....
.dbbbbbbwgwwgwww....
..dbbbbwwwwwwwW.....
...ddbbwwgwwgW......
.....ddwwwwW........"""
def volanton(ojo='normal', pico=0, ala=0, alto=0, abajo=0, ladeo=0, patas=0, gira=False, fx=()):
    x0, y0 = 10, SUELO-18; im = lienzo()
    pon(im, ["l..l\nl..l\nLl.Ll", "l..l\nl..Ll\nLl...", "l..l\nLl.l\n...Ll"][patas], x0+7, y0+16)
    pon(im, VOLANTON, x0, y0+abajo)
    x, y, m = {'normal': (12, 5, "eE\nEE"), 'pestaneo': (12, 6, "EE"), 'feliz': (11, 5, ".EE.\nE..E")}[ojo]; pon(im, m, x0+x, y0+y+abajo)
    pon(im, ["yyy\nzz.", ".yy\nyrr\nzr.\n.zz"][pico], x0+16, y0+[6, 5][pico]+abajo)
    pon(im, ["nNnn..\nnnNnn.\n.nnnNn\n...nn.", "nn....\nnNnn..\n.nNNnn\n..nnnn"][ala], x0+[2, 0][ala], y0+[9, 6][ala]+abajo)
    if ladeo: im = inclinar(im, ladeo, SUELO)
    if alto: im = correr(im, 0, -alto)
    if gira: im = espejo(im)
    for m, x, y in fx: im = pon(im, m, x, y)
    return im

def nacer(k):
    if k < 3: return huevo(dx=[0, 1, -1][k], g=k+1 if k else 1)
    if k == 3: return huevo(g=3, ladeo=1)
    im = lienzo()
    sube = [0, 3, 5, 5][k-4]
    p = polluelo(ojo=['pestaneo', 'normal', 'feliz', 'feliz'][k-4], pico=int(k >= 6), patas=0, y0=SUELO-11-sube, ala=int(k == 6))
    p[SUELO-6:] = '.'
    im = sobre(im, p); im = pon(im, CASCARA_ABAJO, 12, SUELO-7)
    for x in range(12, 28, 4): im[SUELO-7, x+1:x+3] = '.' if k > 4 else im[SUELO-7, x+1:x+3]
    dx, dy = [(1, -3), (4, -5), (7, -1), (9, 11)][k-4]
    if k < 7: im = pon(im, CASCARA_ARRIBA, 12+dx, max(0, SUELO-17-sube+dy))
    if k >= 6: im = pon(pon(im, CHISPA, 3, 12), CHISPA, 34, 24 if k == 6 else 10)
    return im

HOJA = {k: [adulto(**f) for f in v] for k, v in C.items()}
HOJA['huevo'] = [huevo(), huevo(), huevo(ladeo=1), huevo(), huevo(ladeo=-1), huevo(), huevo(), huevo(fx=[(CHISPA, 28, 17)])]
HOJA['huevo-musica'] = [huevo(ladeo=l, alto=a, fx=f) for l, a, f in [(2, 0, [(NOTA, 32, 14)]), (0, 1, [(NOTA, 33, 12)]), (-2, 0, [(NOTA, 33, 10)]), (0, 1, [(NOTA, 34, 8)]), (2, 0, [(NOTA, 4, 13)]), (0, 1, [(NOTA, 3, 11)]), (-2, 0, [(NOTA, 3, 9)]), (0, 1, [(NOTA, 2, 7)])]]
HOJA['nace'] = [nacer(k) for k in range(8)]
HOJA['polluelo'] = [polluelo(), polluelo(), polluelo(abajo=1), polluelo(abajo=1, ojo='pestaneo'), polluelo(), polluelo(pico=1), polluelo(), polluelo(ladeo=1)]
HOJA['polluelo-musica'] = [polluelo(ojo='feliz', abajo=1), polluelo(ojo='feliz', alto=3, ala=1, pico=1, fx=[(NOTA, 32, 12)]), polluelo(ojo='feliz', alto=4, ala=1, pico=1, fx=[(NOTA, 33, 10)]), polluelo(ojo='feliz', alto=1, fx=[(NOTA, 33, 8)]),
  polluelo(ojo='feliz', abajo=1, gira=True), polluelo(ojo='feliz', alto=3, ala=1, pico=1, gira=True, fx=[(NOTA, 3, 12)]), polluelo(ojo='feliz', alto=4, ala=1, pico=1, gira=True, fx=[(NOTA, 3, 10)]), polluelo(ojo='feliz', alto=1, gira=True, fx=[(NOTA, 2, 8)])]
HOJA['volanton'] = [volanton(), volanton(), volanton(abajo=1), volanton(abajo=1, ojo='pestaneo'), volanton(), volanton(ala=1, alto=1), volanton(ala=0, alto=1), volanton(ala=1)]
HOJA['volanton-musica'] = [volanton(ojo='feliz', patas=p, abajo=b, ala=a, gira=g, pico=q, fx=f) for p, b, a, g, q, f in
  [(1, 0, 1, 0, 1, [(NOTA, 32, 12)]), (0, 1, 0, 0, 0, [(NOTA, 33, 10)]), (2, 0, 1, 0, 1, [(NOTA, 33, 8)]), (0, 1, 0, 0, 0, ()), (1, 0, 1, 1, 1, [(NOTA, 3, 12)]), (0, 1, 0, 1, 0, [(NOTA, 3, 10)]), (2, 0, 1, 1, 1, [(NOTA, 2, 8)]), (0, 1, 0, 1, 0, ())]]
FILAS = list(HOJA)
MS = dict(quieto=3600, habla=1300, duerme=4000, celebra=880, punk=720, tranquila=3600, bailable=1300, folclor=1500, busca=1500, duda=2400, carino=1500,
          huevo=3200, nace=2400, polluelo=2800, volanton=2800, **{'huevo-musica': 1500, 'polluelo-musica': 1200, 'volanton-musica': 1300})

def guardar(cuadros, ruta):
    im = Image.new('RGBA', (W*N, H*len(FILAS)))
    px = im.load()
    for f, fila in enumerate(FILAS):
        for c, cu in enumerate(cuadros.get(fila, [])):
            for y, x in zip(*np.nonzero(cu != '.')): px[c*W+int(x), f*H+int(y)] = RGBA[str(cu[y, x])]
    im.save(ruta, optimize=True)
def main(sal):
    os.makedirs(sal, exist_ok=True)
    guardar(HOJA, f'{sal}/chucao.png')
    for r in ROPA: guardar({k: [adulto(**f, ropa=r) for f in v] for k, v in C.items()}, f'{sal}/{r}.png')
if __name__ == '__main__': main(sys.argv[1])
