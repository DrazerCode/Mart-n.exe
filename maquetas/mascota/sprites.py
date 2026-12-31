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
 'Y': '#F7DE50', 'X': '#C9A22E',                                   # el amarillo de Juanito, de peluche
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

# ---------- Lo que se pone solo en algunos humores: (mapa, x, y, a qué va pegado) ----------
GORRA = [("....RRRRR...\n...RsRRRRR..\n..RRRRRRRRR.\nSSSRRRRRRRR.\nSSS.........", 6, -1, 'cabeza')]
CADENA = [("a........a\n.a......a.\n..aa.aaa..\n....aa....\n....aa....", 9, 8, 'cuerpo')]
BOINA = [("......P.....\n..DDPPPPPP..\n.DDPPPPPPPP.\nPPPPPPPPPPP.\n.PPP........", 6, -2, 'cabeza')]
LENTES = [("KKKKKKKKK\n..KjKKjKK\n..KKKKKKK\n...KK.KK.", 9, 4, 'cabeza')]
PELO = [("....iiii....\n..iiiIiiii..\n.iiIiiiiIii.\niiIii...iii.\niIii........\niiIi........\niIi.........\niiI.........\n.ii.........\n.i..........", 6, 0, 'cabeza')]
PELO2 = [("....iiiiii..\n..iiiIiiiiii\n.iiIiiiiIiii\niiIii...iiIi\niIi......iIi\n.i.......iii\n.........iIi\n.........ii.\n.........i..", 6, 0, 'cabeza')]
SAXO = [("...aa\n..a..\n..a..\n.xa..\n.aa.a\n.xa.aa\n.aaaaa\n..aaa.", 17, 7, 'cabeza')]
CORBATIN = [("P...P\nPPDPP\nP...P", 13, 11, 'cuerpo')]
CINTA = [(".uuuuuuuu\nuuuuuuRuu\nuu.......\nu........", 8, 2, 'cabeza')]
AFRO = [("....PPPPPP....\n..PPPDPPPDPP..\n.PPDPPPDPPPPP.\n.PPPPDPPPPDPPP\nPPDPPPPPPPPPPP\nPPPPPDPPPDPPPP\nPDPPPPPP......\nPPPPDPP.......\nPPDPPP........\n.PPPPD........\n..PPP.........", 4, -5, 'cabeza')]
LENTES2 = [("KKKKKKKK\n.KaK.KaK\n.KKK.KKK", 10, 4, 'cabeza')]
LENTES3 = [(".u...u..\nuuuuuuuu\n.uPu.uPu\n.uuu.uuu", 10, 3, 'cabeza')]
BAJO = [("..................uH\n................HHu\n..............HHu..\n............HHu....\n...SS.....HHu......\n..SRRSSSHHH........\n..SRRRKKRS.........\n...SRRRRRRS........\n..SRRKKRRRS........\n..SRRRRRSS.........\n...SSSSS...........", 5, 7, 'cuerpo')]
TAM = [(".....RR.....\n..RRRRRRR...\n.aaaaaaaaaa.\naaaaaaaaaaa.\nvvvvvvvvvvv.\n.vvv........", 6, -2, 'cabeza')]
ROSA = [("..RR.\n.RsRR\n..RRS\nvvv..", 18, 4, 'cabeza')]

# ---------- Las formas adultas: otros colores, otra cola y un rasgo propio en la cabeza o el pecho ----------
FORMAS = {
 'rockero': dict(color=dict(b='#453C4B', B='#6A5D73', d='#322B37', n='#241E29', N='#524758', t='#241E29', T='#C2412F', o='#C2412F', O='#8E2C20', c='#F08A6C', l='#8C7A60', L='#66573F'),
   cola="\nt.....................\ntt..t.................\ntTt.t.................\n.tTttt................\n.ttTtt................\n..tTtt................\n..ttTtt...............\n...tTtt...............\n...ttt................", rasgo=[("...t...t....\n..tT..tT.t..\n..tTt.tTtTt.\n.tTTtTTTTTt.\ntT..........", 6, -2, 'cabeza')]),
 'trovador': dict(color=dict(b='#647A38', B='#8CA558', d='#4C5E2B', n='#3A4A20', N='#5C7032', t='#4C5E2B', T='#A3B77B', o='#DAA339', O='#B5820A', c='#F7E6B0'),
   cola="\n..tttt................\n.tT..Tt...............\ntT....................\ntT....................\ntTt...................\n.tTt..................\n..tTt.................\n..ttTt................\n...ttt................", rasgo=[("....tt....\n..tTTt....\n.tTTt.....\n..tt......\n...t......", 9, -3, 'cabeza')]),
 'explorador': dict(color=dict(b='#3F6B80', B='#6C9DB3', d='#2D4F60', n='#223C49', N='#4E7F96', t='#2D4F60', T='#6C9DB3', c='#F4F1E6'),
   cola="tt....................\n.ttt..................\n..tTtt................\n...tTtt...............\ntttttTt...............\n.tttTTtt..............\n...ttTtt..............\n....tTtt..............\n....ttt...............", rasgo=[("ttt.........\n.tTttt......\n..tTTttt....\n....tTTtt...", 3, 0, 'cabeza')]),
 'guardian': dict(color=dict(b='#85827A', B='#B3AFA3', d='#66635C', n='#504D47', N='#77746B', t='#66635C', T='#EFE7D6', o='#A74D39', O='#863C2B', c='#EFE7D6'),
   cola="\ntt.tt.................\ntTttTt................\ntTttTtt...............\n.tTtTTt...............\n.tTttTt...............\n..tTtTt...............\n..ttTtt...............\n...tttt...............", rasgo=[("..u..u..u..\nuuuuuuuuuu.\n.uQuuQuuQuu\n..u.uu.uu..", 7, 8, 'cuello')]),
 'nocturno': dict(color=dict(b='#51396B', B='#7D5C97', d='#3B2850', n='#2B1C3C', N='#604679', t='#3B2850', T='#DAA339', o='#B089C4', O='#865E9C', c='#EBDDF0', y='#C79A4A', z='#8E6A2C'),
   cola="\n......................\n.tt...................\nttTt..................\ntTtt..................\ntttTt.................\n.tTtt.................\n..ttTt................\n..tttt................", rasgo=[("tt......tt\ntTt....tTt\nttTt..tTtt\n.ttt..ttt.", 8, -2, 'cabeza'), ("x....x\n......\n..x...", 3, 11, 'cuerpo')]),
 'bailarin': dict(color=dict(b='#2F7A74', B='#5DB0A6', d='#215A55', n='#173F3C', N='#3C8F87', t='#215A55', T='#E57FA6', o='#E0689A', O='#B34E79', c='#F9D8A8'),
   cola="t..tt.................\ntT.tTt................\ntTttTt.tt.............\n.tTtTttTt.............\n.tTtTtTt..............\n..tTtTTt..............\n..tTtTt...............\n...tttt...............", rasgo=[("...T...T..\n..TTt.TTt.\n...t...t..\n...tt.tt..\n....ttt...", 7, -4, 'cabeza')]),
 'dorado': dict(color=dict(b='#D9A53A', B='#F5D67E', d='#B5820A', n='#8F6408', N='#C79322', t='#A87508', T='#FBE7A6', o='#F0C45C', O='#CF9A2B', c='#FFFBF0', l='#C2412F', L='#8E2C20'),
   cola="tT....................\nttT..tT...............\n.tT.tTt...............\n.tTttT................\n..tTtTt...............\n..tTtTt...............\n..ttTtt...............\n...tttt...............", rasgo=[("T...T...T\nTT.TTT.TT\nTTTTRTTTT\nttttttttt", 8, -3, 'cabeza'), ("T....T\n......\n..T...", 3, 11, 'cuerpo')]),
}

def con_fondo(r, fondo, fx):
    d = lienzo()
    for m, x, y in fondo: d = pon(d, m, x, y)
    r = sobre(d, r)
    for m, x, y in fx: r = pon(r, m, x, y)
    return r

def adulto(ojo='normal', pico='cerrado', ala='abajo', patas='normal', cola=(0, 0), cabeza=(0, 0), cuerpo=0, alto=0, ladeo=0, gira=False, fx=(), lleva=(), ropa=None, forma=None, fondo=()):
    """Un cuadro. fondo = lo que va detrás. cuerpo = px que baja al agacharse; alto = px que salta; cabeza y cola = (dx, dy).
    Con ropa='nombre' devuelve solo ese accesorio, en la misma pose."""
    def capa(m, dx=0, dy=0): return pon(lienzo(), m, OX+dx, OY+dy)
    b = cuerpo; hx, hy = cabeza
    x, y, m = OJOS[ojo]; px, py, pm = PICOS[pico]
    alas = {'abajo': ALA, 'arriba': ALA_ARRIBA, 'media': ALA_MEDIA}
    tronco = CUERPO if hy < 4 else CUERPO.replace('o', 'b').replace('O', 'd').replace('bbwwbbbbdww', 'bbbbbbbbdww')
    piernas = capa(PATAS[patas], 9, 17)
    cola_ = FORMAS[forma]['cola'] if forma else COLA
    pegado = lambda piezas: [capa(m2, dx+(hx if d == 'cabeza' else 0), dy+b+(hy if d == 'cabeza' else 0)) for m2, dx, dy, d in piezas]
    partes = [capa(cola_, cola[0], cola[1]+b), capa(tronco, 0, b), *pegado([x for x in (FORMAS[forma]['rasgo'] if forma else ()) if x[3] == 'cuello']), capa(CABEZA, hx, hy+b), capa(m, x+hx, y+hy+b), capa(pm, px+hx, py+hy+b)]
    la = [capa(alas[ala], 0, b)] if ala else []
    if ropa is None: r = sobre(piernas, *partes, *la, *pegado([x for x in (FORMAS[forma]['rasgo'] if forma else ()) if x[3] != 'cuello']), *pegado(lleva))
    else:
        r = lienzo()
        if lleva and tapado(ropa, lleva): return r  # ese humor ya trae algo ahí
        if ropa in MANO_DE and cabeza[1] >= 4: return r  # come o baja la cabeza: lo deja a un lado
        r = sobre(r, *pegado(ROPA[ropa]))
        if ropa == 'guitarra': r = sobre(r, capa(["..nn\n.nNn\nnNn.", "..nn\n..Nn\n.nN.\n.nn."][ala == 'media'], 9, 11+b))
        if ropa in MANO_DE: m2, dx, dy = MANO_DE[ropa]; r = sobre(r, capa(m2, dx, dy+b))
        if ropa == 'bufanda' and ala == 'arriba': r = np.where(la[0] != '.', '.', r)
    if ladeo: r = inclinar(r, ladeo, SUELO)
    if alto: r = correr(r, 0, -alto)
    if gira: r = espejo(r)
    if ropa is None: r = con_fondo(r, fondo, fx)
    return r

# ---------- Accesorios: (mapa, x, y, a qué va pegado) sobre la rejilla del adulto ----------
ROPA = {
 'audifonos': [("..iiiII\n.iiI...\n.iI....", 9, 0, 'cabeza'), ("RRR\nRsRR\nRsRR\nRRRR\n.RR", 8, 3, 'cabeza')],
 'lentes': LENTES, 'gorra': GORRA, 'boina': BOINA, 'cadena': CADENA,
 'chupalla': [("....GGGGGG....\n....GxGGGH....\n....KKKKKK....\nGGxGGGGGGGGGHH\n.HHHHHHHHHHHH.", 5, -2, 'cabeza')],
 'cresta': [("......P..P...\n...P.DP.DP...\n.P.DPDPPDPP..\n.DPDPPPPPPDP.\nP.DPPPPPPPPD.\nDPPPP....PP..\n.DPP.........\nDPP..........", 6, -3, 'cabeza')],
 'bufanda': [("RRRRRRRRRR\nsRRsRRsRRs\n.SRRRRRRS.", 8, 8, 'cuerpo'), (".RRR\n.sRR\n.RRS\n.RsR\n.R.R", 8, 11, 'cuerpo')],
 'guitarra': [("................hH\n..............HHhH\n.............HH...\n............HH....\n....AAA...HHH.....\n...AaaaAAHHA......\n..AaaaKKaaaaA.....\n..AaaKKKKaaaA.....\n..AaaaKKaaaA......\n...AaaaaaAA.......\n....AAAAA.........", 5, 7, 'cuerpo')],
}
ROPA['guitarra'][0] = (ROPA['guitarra'][0][0].replace('h', 'N'), 5, 7, 'cuerpo')
# Los que se ganan escuchando a una banda
ROPA.update({
 # Chancho en Piedra: un Juanito de peluche a la espalda
 'peluche': [('..KKKKKK..\n.KYKVVVVK.\nKYYVVVVvvK\nKYYYYuKYYK\nKXYYYKKkkK\n.KXYYYYXK.\n.KKRVVRKK.\nKYRRRRRRYK\n.KRRRRRRK.\n.KYYKKYYK.\n..KK..KK..', -4, 3, 'cuerpo')],
 # Pearl Jam: camisa de franela a cuadros, abierta
 'franela': [("..RiRRiRR.....\n.RRiRRiRRi....\nRiiiiiiiiiiuR.\nRRiRRiRRiRuuiR\n.RiRRiRRiRuuR.\n.iiiiiiiiiui..\n..iRRiRRiR....", 2, 9, 'cuerpo')],
 # Los Jaivas: poncho andino con flecos
 'poncho': [("...RRRRRRRR...\n..RRRRRRRRRR..\n.aaaaaaaaaaaa.\n.uVuVuVuVuVuV.\n.VuVuVuVuVuVu.\naaaaaaaaaaaaaa\nRRRRRRRRRRRRRR\na.a.a.a.a.a.a.", 2, 9, 'cuerpo')],
 # Ska-P: trompeta con un banderín a cuadros
 'trompeta': [('...u.u.u...aa\n...a.a.a..aaA\nxaaaaaaaaaaaA\n..aAAAAAa.aaA\n..aaaaaaa..aA\n...KuKuKu....\n...uKuKuK....\n...KuKuKu....\n....K.K.K....', 18, 5, 'cabeza')],
 # blink-182: la tabla de skate a la espalda
 'skate': [('..iii..\n.isssi.\nisssssi\nuisssiu\nisuuusi\nisssssi\nisssssi\nisuuusi\nisssssi\nisssssi\nisuuusi\nuisssiu\nisssssi\n.isssi.\n..iii..', -3, 2, 'cuerpo')],
 # Los Jaivas, además del poncho: zampoña
 'zampona': [('GHGHGH\nGHGHGH\nRaRaRa\nGHGHG.\nGHGH..\nGHG...\nGH....', 21, 7, 'cabeza')],
 # Candelabro: uno de tres velas, encendido. La mano que lo sostiene es MANO_DE
 'candelabro': [('...x...\nx..a..x\na..o..a\no..u..o\nu..u..u\nu..a..u\naA.a.Aa\n.aaAaa.\n...a...\n..aAA..\n.aaaAA.', 22, 2, 'cuerpo')],
 # Digimon: las antiparras de los niños elegidos, en la frente
 'antiparras': [('....iiii.iii\n...iuZZiiuZi\n..IiZZZiiZZi\nIIIIiii..ii.\nII..........', 7, -1, 'cabeza')],
 # Mägo de Oz: violín con su arco
 'violin': [('................u\n...............u.\n..............u..\n.............u...\n.SSS..SS....u.SS.\nSOcOSSOcS..u.HaS.\nSOOKKaOOHHuHHHS..\nSOOOSSOOS.u......\n.SSS..SS.u.......\n........u........\n.......u.........', 10, 5, 'cuerpo')],
 # Kendrick Lamar: corona de espinas, plateada
 'espinas': [('...Z.....Z...\nZ...Z...Z...Z\n.Z..ZZ.ZZ..Z.\n.uZZuZZuZZuZ.\n.IIIIIIIIIII.\nI...I....I...', 6, -3, 'cabeza')],
 # The Beatles: chaqueta de Sgt. Pepper, con charreteras y alamares
 'pepper': [('..aaaPPPPPR...\n.aAaAaPPPPRRR.\nPaPaPaPaaaaaP.\nPPDPPPPPPaPPPP\nPPDPPPPaaaaaP.\n.RRDPPPPPaPPP.\n.RRPPPPaaaaaP.', 2, 9, 'cuerpo')],
})
# Bersuit Vergarabat: el pijama a rayas con que tocan. The Smashing Pumpkins: una calabaza rota, que es su nombre
def PRENDA(tela, encima=()):
    """Una prenda de cuerpo entero: tela(x, y) da el color de cada punto y encima son los detalles (mapa, x, y)."""
    forma = ['...########....', '.############..', '##############.', '###############', '.##############', '.#############.', '..###########..']
    m = [[tela(x, y) if c == '#' else '.' for x, c in enumerate(f)] for y, f in enumerate(forma)]
    for d, dx, dy in encima:
        for y, f in enumerate(d.split('\n')):
            for x, c in enumerate(f):
                if c != '.': m[dy+y][dx+x] = c
    return [('\n'.join(map(''.join, m)), 2, 9, 'cuerpo')]
ROPA.update({
 'pijama': PRENDA(lambda x, y: ('I' if y == 6 else 'j') if x % 4 < 2 else 'W' if y == 6 else 'u', [('uuu', 9, 0), ('uu', 11, 1), ('a', 13, 2), ('a', 13, 4)]),
 'calabaza': [(".......vv.....\n......vV......\n...cocOocOoo..\n..coOooOooOoo.\n.cooOoKoOooOoO\n.cooOKKoOooOoO\n.cooOoKKOoKOoO\n.oo.OooKOoKKoO\n..o..oK.o..O.O\n......K....O..", 5, -6, 'cabeza')],
})
# La mano (el ala o la pata) que sostiene lo que se lleva: (mapa, x, y sin la agachada).
MANO_DE = {'candelabro': ("..nnnnN\nnnNNnn.", 16, 13), 'violin': ("..nn\n.nNn\nnNn.", 14, 14)}

# Daft Punk: los cascos, el dorado y el plateado
ROPA.update({
 'casco-dorado': [("....aaaaaa...\n...axxaaaaa..\n..axxaaaaaaa.\n.aaxaaaaaaaaa\n.aaaaKKKKKKK.\n.aAAaKRavZDK.\n.aAAaKRavZDK.\n.aAAaKKKKKKK.\n..AAAAaaaaa..", 7, -2, 'cabeza')],
 'casco-plateado': [("...jjjjjjj...\n..juujjjjjj..\n.juujjjjjjjj.\n.jujjjjjjjjj.\n.jjKKKKKKKKK.\n.IIKRKRKRKRK.\n.IIKKKKKKKKK.\n.IIjjjjjjjjj.\n..IIIIjjjj...", 7, -2, 'cabeza')],
})
# Por género y por anime (Martin, 30-12-2026)
ROPA.update({
 # Ska y reggae: rastas con los colores de Jamaica
 'rastas': [('...RRRRRRR...\n..RRsRRRsRRR.\n.aaaaaaaaaaaa\n.vvVvvVvvVvvv\nTT.TT.....T.T\nRT.TT.......T\naa.RR........\nvT.aa........\nTT.vT........\nTT.TT........\nRR.TT........\naa.RR........\nvv.aa........\n...vv........', 5, -3, 'cabeza')],
 # Funk y disco: afro
 'afro': [('....KTTTTK.....\n..KTTNTTTNTTK..\n.KTNTTTNTTTNTK.\n.TTTTNTTTTNTTT.\nKTNTTTTNTTTTTNK\nTTTTNTTTTNTTTTT\nTNTTTTTNTTTTNTT\nTTTNTTTTTTNTTTK\nKTTTTNTT.....K.\nTTNTTTT........\nKTTTTNK........\n.KTNTT.........\n..KTK..........', 4, -6, 'cabeza')],
 # Metal: collar de tachas
 'tachas': [('.j..j..j..j\nKuKKuKKuKKu\n.KKKKKKKKK.', 8, 9, 'cuerpo')],
 # Electrónica: keytar
 'teclado': [('..................KK\n................KKPK\n..............KKPPK.\n............KKPPK...\n......KKKKKKDDPK....\n...KKKuKuuKuKDK.....\n..KDuuKuKuuKuK......\n..KDuKuuKuuKK.......\n..KPDDDaDvDK........\n...KKKKKKKK.........', 4, 8, 'cuerpo')],
 # One Piece: el sombrero de paja de Luffy
 'paja': [('....xxxxx.....\n...xaxaxaxa...\n..xaxaxaxaxa..\n..axaxaxaxaA..\n..RRRRRRRRRR..\n..SRRRRRRRRS..\nxaxaxaxaxaxaxa\n.AAAAAAAAAAAA.', 5, -5, 'cabeza')],
 # Naruto, en dos piezas: el chaleco verde de los jounin y la bandana
 'jounin': [('.......vvvvvv.\n..iiiivvvvvKv.\n.iiiivvvvvvKvv\niiIivuMuMuvKvv\niiIivMMMMMvKvv\niiiivvvvvvvKv.\n.iiivvvvvvvKv.\n..iiiiiiiiii..', 2, 7, 'cuerpo')],
 'bandana': [('....iiiiiiiii\n.iiiiijjjjjji\niIi.iijuKjjjj\n.Ii...jjjjjj.\niI...........\nI............', 5, 0, 'cabeza')],
 # Bleach: un espadón desproporcionado, como tiene que ser
 'espadon': [('...................jjj.\n.................jjuuuj\n...............jjuuuZZK\n.............jjuuuZZZK.\n...........jjuuuZZZZK..\n.........jjuuuZZZZKK...\n.......jjuuuZZZZKK.....\n......juuuZZZZKK.......\n......juuuZZKK.........\n......jjuuKK...........\n......ujKK.............\n....uZu................\n...uZu.................\n..uZu..................\n.jZu...................\njj.....................', 4, 5, 'cuerpo')],
})
MANO_DE.update(teclado=("..nn\n.nNn\nnNn.", 10, 13), espadon=("..nn\n.nNn\nnNn.", 8, 15))
SITIO = dict(pijama='cuello', calabaza='cabeza', audifonos='cabeza', chupalla='cabeza', cresta='cabeza', gorra='cabeza', boina='cabeza', lentes='cara', bufanda='cuello', cadena='cuello', guitarra='manos',
             trompeta='manos', zampona='manos', skate='espalda', franela='cuello', poncho='cuello', peluche='espalda',
             candelabro='manos', antiparras='cabeza', violin='manos', espinas='cabeza', pepper='cuello', **{'casco-dorado': 'cabeza', 'casco-plateado': 'cabeza'},
             rastas='cabeza', afro='cabeza', paja='cabeza', bandana='cabeza', tachas='cuello', jounin='cuello', teclado='manos', espadon='manos')
# Se toman con las manos o la boca, que cada mascota tiene en otro lugar: llevan una hoja por mascota.
POR_MASCOTA = ('guitarra', 'trompeta', 'zampona', 'candelabro', 'violin', 'teclado', 'espadon')
def tapado(ropa, lleva):
    """¿El baile ya trae algo en ese lugar? La calabaza va sobre la melena del grunge: es el baile de los Pumpkins."""
    if ropa == 'calabaza' and any(x is MELENA[0] or x is MELENA_ABAJO[0] for x in lleva): return False
    return SITIO[ropa] in ocupa(lleva)
def ocupa(lleva):
    q = {id(GORRA[0]): 'cabeza', id(BOINA[0]): 'cabeza', id(PELO[0]): 'cabeza', id(PELO2[0]): 'cabeza', id(CINTA[0]): 'cabeza', id(LENTES[0]): 'cara', id(CADENA[0]): 'cuello', id(CORBATIN[0]): 'cuello', id(SAXO[0]): 'manos',
         id(AFRO[0]): 'cabeza', id(FLORES[0]): 'cabeza', id(TAM[0]): 'cabeza', id(LENTES2[0]): 'cara', id(LENTES3[0]): 'cara', id(BAJO[0]): 'manos', id(ELECTRICA[0]): 'manos', id(CONTRABAJO[0]): 'manos', id(ACUSTICA[0]): 'manos', id(JOPO[0]): 'cabeza', id(CHASQUILLA[0]): 'cabeza', id(CHAQUETA[0]): 'cuello', id(CHALECO[0]): 'cuello', id(PANUELO[0]): 'cuello', id(PILUSO[0]): 'cabeza', id(MELENA[0]): 'cabeza', id(MELENA_ABAJO[0]): 'cabeza', id(FRANELA[0]): 'cuello', id(BAJA[0]): 'manos', id(ROPA['audifonos'][0]): 'cabeza'}
    return {q.get(id(x)) for x in lleva} | ({'manos'} if any(x is SAXO[0] for x in lleva) else set())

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
# Rap: la gorra, la radio y el cabeceo con el ala marcando
RADIO = ["IIIIIIIII\nIiiiaiiiI\nIjKiaiKjI\nIKKiiiKKI\nIjKiiiKjI\nIIIIIIIII", "IIIIIIIII\nIiaiaiaiI\nIKKiiiKKI\nIKjiaijKI\nIKKiiiKKI\nIIIIIIIII"]
C['rap'] = [dict(lleva=GORRA+CADENA, cabeza=h, cuerpo=c, ala=a, ojo=o, pico=p, cola=(-1, 0), patas='abiertas' if k in (0, 1, 2, 3) else 'normal', fx=[(RADIO[k % 2], 31, 27)]+f) for k, (h, c, a, o, p, f) in enumerate(
  [((0, 0), 0, 'media', 'medio', 'cerrado', []), ((1, 2), 1, 'media', 'medio', 'abierto', [(NOTA, 34, 20)]), ((0, 0), 0, 'abajo', 'medio', 'abierto', [(NOTA, 34, 17)]), ((1, 2), 1, 'media', 'medio', 'cerrado', [(NOTA, 35, 14)]),
   ((-1, 0), 0, 'arriba', 'medio', 'cantando', [(NOTA, 35, 11)]), ((0, 2), 1, 'arriba', 'medio', 'abierto', []), ((-1, 0), 0, 'arriba', 'medio', 'cantando', []), ((0, 2), 1, 'media', 'medio', 'cerrado', [])])]
# Reguetón: abajo, con la cola marcando el dembow
LUZ = "DD\nPD"
C['urbano'] = [dict(lleva=LENTES+CADENA, cuerpo=c, cola=t, patas='abiertas', ladeo=l, ala=a, gira=g, pico=p, fx=f) for c, t, l, a, g, p, f in
  [(1, (0, -1), 1, 'media', 0, 'cerrado', [(LUZ, 3, 8)]), (3, (-1, 1), 1, 'media', 0, 'abierto', [(LUZ, 35, 12)]), (2, (1, -2), 0, 'abajo', 0, 'cerrado', [(LUZ, 5, 4)]), (3, (-1, 1), -1, 'abajo', 0, 'cerrado', [(LUZ, 33, 5)]),
   (1, (0, -1), 1, 'media', 1, 'cerrado', [(LUZ, 34, 8)]), (3, (-1, 1), 1, 'media', 1, 'abierto', [(LUZ, 3, 12)]), (2, (1, -2), 0, 'abajo', 1, 'cerrado', [(LUZ, 33, 4)]), (3, (-1, 1), -1, 'abajo', 1, 'cerrado', [(LUZ, 5, 5)])]]
# Electrónica: piso de luces y movimientos de robot
PISO = lambda k: ''.join('aRPZv'[(i+k) % 5]*4 for i in range(10))
C['electronica'] = [dict(ala=a, cabeza=h, gira=g, patas=p, ojo='normal' if k % 4 else 'pestaneo', fx=[(PISO(k), 0, 33), (["Z\nZ\nZ", "a\na\na", "R\nR\nR", "v\nv\nv"][k % 4], [3, 36, 6, 33][k % 4], 4)]) for k, (a, h, g, p) in enumerate(
  [('arriba', (0, 0), 0, 'normal'), ('arriba', (1, 1), 0, 'paso1'), ('abajo', (1, 1), 0, 'normal'), ('media', (0, 0), 0, 'paso2'), ('arriba', (0, 0), 1, 'normal'), ('arriba', (1, 1), 1, 'paso1'), ('abajo', (1, 1), 1, 'normal'), ('media', (0, 0), 1, 'paso2')])]
# Funk: afro, lentes redondos y bajo con slap
SLAP = [("..nn\n.nNn\nnNn.", 10, 10, 'cuerpo'), ("..nn\n..Nn\n.nN.\n.nn.", 10, 12, 'cuerpo')]
C['funk'] = [dict(lleva=AFRO+LENTES2+BAJO+[SLAP[k % 2]], cabeza=h, cuerpo=c, cola=t, pico=p, patas=q, ladeo=l, fx=f) for k, (h, c, t, p, q, l, f) in enumerate(
  [((0, 0), 0, (0, 0), 'cerrado', 'normal', 0, []), ((1, 1), 1, (-1, 1), 'cerrado', 'abiertas', 0, [(NOTA, 35, 14)]), ((0, 0), 0, (0, 0), 'abierto', 'paso1', 1, [(NOTA, 35, 11)]), ((1, 1), 2, (-1, 1), 'cerrado', 'abiertas', 0, [(NOTA, 35, 8)]),
   ((-1, 0), 0, (0, 0), 'cerrado', 'normal', -1, [(NOTA2, 1, 9)]), ((0, 1), 1, (1, -1), 'cerrado', 'abiertas', 0, [(NOTA2, 0, 6)]), ((-1, 0), 0, (0, 0), 'cantando', 'paso2', -1, [(NOTA2, 0, 3)]), ((0, 1), 2, (1, -1), 'cerrado', 'abiertas', 0, [])])]
# Disco: bola de espejos, luces que giran y ala arriba
def BOLA(k):
    m = [list(f) for f in ["...I...", "..xxx..", ".xxxxx.", "xxxxxxx", "xxxxxxx", "xxxxxxx", ".xxxxx.", "..xxx.."]]
    return '\n'.join(''.join(c if c != 'x' else 'uZjIZjZI'[(x+y*3+k) % 8] for x, c in enumerate(f)) for y, f in enumerate(m))
PISTA = lambda k: ''.join('aDsZ'[(i+k//2) % 4]*4 for i in range(10))
LUCES = [(2, 4, 's'), (34, 7, 'a'), (5, 11, 'Z'), (36, 15, 'D'), (1, 18, 'a'), (33, 22, 's')]
C['disco'] = [dict(lleva=LENTES3, ojo='feliz', ala=a, cuerpo=c, cola=t, ladeo=l, patas=q, pico=p, gira=g, fx=[(BOLA(k), 16, 0), (PISTA(k), 0, 33)] + [(f"{m}{m}\n{m}{m}", x, y) for j, (x, y, m) in enumerate(LUCES) if (j+k) % 3 == 0]) for k, (a, c, t, l, q, p, g) in enumerate(
  [('arriba', 0, (0, 0), -1, 'paso1', 'abierto', 0), ('media', 1, (0, 1), 0, 'normal', 'cerrado', 0), ('arriba', 0, (0, 0), -1, 'paso1', 'abierto', 0), ('abajo', 2, (-1, 1), 1, 'abiertas', 'cerrado', 0),
   ('arriba', 0, (0, 0), -1, 'paso1', 'abierto', 1), ('media', 1, (0, 1), 0, 'normal', 'cerrado', 1), ('arriba', 0, (0, 0), -1, 'paso1', 'abierto', 1), ('abajo', 2, (-1, 1), 1, 'abiertas', 'cerrado', 1)])]
# Ska y reggae: gorro tejido, pasitos en el puesto y piso a cuadros
CUADROS = ["KKuu"*10, "uuKK"*10]
C['ska'] = [dict(lleva=TAM, ojo='feliz', patas=q, ala=a, cuerpo=c, alto=h, ladeo=l, cabeza=(0, c), pico=p, fx=[(CUADROS[0], 0, 33)]+f) for q, a, c, h, l, p, f in
  [('paso1', 'media', 0, 1, 1, 'cerrado', [(NOTA, 33, 14)]), ('normal', 'abajo', 1, 0, 0, 'cerrado', [(NOTA, 34, 12)]), ('paso2', 'media', 0, 1, -1, 'abierto', [(NOTA, 34, 9)]), ('normal', 'abajo', 1, 0, 0, 'cerrado', [(NOTA, 34, 6)]),
   ('paso1', 'arriba', 0, 1, 1, 'cantando', [(NOTA, 2, 12)]), ('normal', 'media', 1, 0, 0, 'cerrado', [(NOTA, 1, 9)]), ('paso2', 'arriba', 0, 1, -1, 'cantando', [(NOTA, 1, 6)]), ('normal', 'abajo', 1, 0, 0, 'cerrado', [])]]
# Metal: melena al viento
C['metal'] = [dict(lleva=PELO2 if h[1] > 2 else PELO, cabeza=h, cuerpo=c, ojo='rudo' if h[1] < 3 else 'cerrado', ala=a, patas='abiertas', pico=p, cola=t, fx=f) for h, c, a, p, t, f in
  [((0, 0), 0, 'arriba', 'cantando', (0, 0), [(RAYO, 34, 6)]), ((1, 2), 1, 'media', 'abierto', (0, 0), []), ((2, 5), 2, 'abajo', 'cerrado', (-1, 1), [(POLVO, 11, 31)]), ((1, 2), 1, 'media', 'cerrado', (0, 0), []),
   ((0, 0), 0, 'arriba', 'cantando', (0, 0), [(RAYO, 2, 7)]), ((1, 2), 1, 'media', 'abierto', (0, 0), []), ((2, 5), 2, 'abajo', 'cerrado', (-1, 1), [(POLVO, 25, 31)]), ((1, 2), 1, 'media', 'cerrado', (0, 0), [])]]
C['jazz'] = [dict(lleva=BOINA+SAXO, ojo='cerrado', ladeo=l, cabeza=h, cuerpo=c, cola=t, fx=f) for l, h, c, t, f in
  [(0, (0, 0), 0, (0, 0), [(NOTA, 34, 10)]), (1, (0, -0), 0, (0, 0), [(NOTA, 35, 8)]), (1, (0, 1), 1, (0, 1), [(NOTA, 34, 6)]), (0, (0, 1), 1, (0, 1), [(NOTA2, 34, 4)]), (0, (0, 0), 0, (0, 0), [(NOTA2, 33, 2)]), (-1, (0, 0), 0, (1, 0), []), (-1, (0, 1), 1, (1, 0), [(NOTA, 33, 13)]), (0, (0, 1), 1, (0, 0), [(NOTA, 34, 12)])]]
C['clasica'] = [dict(lleva=CORBATIN, ojo=o, ala=a, ladeo=l, cola=(0, 0), pico='cerrado', fx=f) for o, a, l, f in
  [('cerrado', 'arriba', 0, [("u.\n.u\n.u\n..u", 6, 12)]), ('cerrado', 'arriba', 1, [("...u\n..u.\n.u..", 11, 11)]), ('normal', 'media', 1, [("uuuu", 3, 20), (NOTA, 33, 12)]), ('normal', 'media', 0, [("u...\n.uuu", 3, 20), (NOTA, 34, 9)]),
   ('cerrado', 'arriba', 0, [("..u\n.u.\nu..", 10, 11), (NOTA2, 34, 6)]), ('cerrado', 'arriba', -1, [("u.\n.u\n.u\n..u", 4, 12), (NOTA2, 33, 3)]), ('normal', 'media', -1, [("uuuu", 1, 20)]), ('normal', 'media', 0, [("u...\n.uuu", 3, 20)])]]
# Anime: cinta en la cabeza y barras de luz
BARRA = ["ZZ..\n.ZZ.\n..ZZ", "ssssss", "..ZZ\n.ZZ.\nZZ..", "s\ns\ns\ns\ns"]
C['anime'] = [dict(lleva=CINTA, ojo='feliz' if k % 2 else 'normal', pico='abierto' if k % 2 else 'cerrado', ala='arriba' if k % 4 < 2 else 'media', alto=[0, 2, 0, 0][k % 4], cuerpo=[1, 0, 1, 0][k % 4], patas='salto' if k % 4 == 1 else 'normal', gira=k > 3,
  fx=[(BARRA[k % 4], [5, 3, 4, 7][k % 4] if k < 4 else [31, 31, 32, 32][k % 4], [10, 9, 19, 14][k % 4]), (BARRA[(k+2) % 4], [32, 32, 33, 33][k % 4] if k < 4 else [3, 3, 4, 5][k % 4], [20, 12, 14, 8][k % 4])]) for k in range(8)]
C['romantica'] = [dict(lleva=ROSA, ojo='cerrado' if 2 <= k <= 5 else 'normal', ladeo=[0, 1, 1, 0, 0, -1, -1, 0][k], cuerpo=[0, 0, 1, 1, 0, 0, 1, 1][k], cola=(0, 0), fx=[(CORAZON, 32+k % 2, 13-k)] + ([(CORAZON, 3, 16-k)] if k > 3 else [])) for k in range(8)]
PAN = ["uuuu\nuQuu\nuuu.\nuu..", ".uuu\nuuQu\n.uuu\n..uu", "..uu\n.uuu\nuuQu\nuuu.", "uu..\nuuu.\nuQuu\n.uuu"]
C['folclor'] = [dict(ala='arriba', ojo=o, pico=p, patas=q, cuerpo=c, gira=g, cola=(0, 0), fx=[(PAN[k % 4], x, y)]) for k, (o, p, q, c, g, x, y) in enumerate(
  [('normal', 'cerrado', 'paso1', 0, 0, 5, 11), ('feliz', 'abierto', 'normal', 1, 0, 3, 13), ('normal', 'cerrado', 'paso2', 0, 0, 6, 9), ('feliz', 'abierto', 'normal', 1, 0, 8, 12),
   ('normal', 'cerrado', 'paso1', 0, 1, 31, 11), ('feliz', 'abierto', 'normal', 1, 1, 33, 13), ('normal', 'cerrado', 'paso2', 0, 1, 30, 9), ('feliz', 'abierto', 'normal', 1, 1, 28, 12)])]
# La despedida: aletea en el aire, y la pantalla lo lleva hacia arriba
C['vuela'] = [dict(ala='arriba' if k % 2 else 'media', alto=[3, 5, 4, 6][k % 4], ojo='feliz', pico='cantando' if k % 4 == 1 else 'cerrado', patas='salto', cola=(-1, 1), fx=[(CHISPA, [2, 34, 4, 33][k % 4], [24, 20, 28, 27][k % 4])]) for k in range(8)]
# Cuidados: come, se baña y juega
def PLATO(n): return (["", "...c...\n", "..csc..\n", ".s.s.s.\nscscscs\n"][n]) + "IIIIIII\niIIIIIi\n.iiiii."
C['come'] = [dict(cabeza=h, cuerpo=c, cola=t, ojo=o, pico=p, fx=[(PLATO(n), 30, 31-[0, 1, 1, 2][n])]+f) for h, c, t, o, p, n, f in
  [((0, 0), 0, (0, 0), 'normal', 'abierto', 3, []), ((3, 7), 2, (1, -2), 'pestaneo', 'cerrado', 3, []), ((1, 2), 1, (1, -1), 'feliz', 'abierto', 2, [("s\nc", 34, 23)]), ((3, 7), 2, (1, -2), 'pestaneo', 'cerrado', 2, []),
   ((1, 2), 1, (1, -1), 'feliz', 'cerrado', 1, []), ((3, 7), 2, (1, -2), 'pestaneo', 'cerrado', 1, []), ((0, 0), 0, (0, 0), 'feliz', 'cerrado', 0, [(CORAZON, 32, 12)]), ((0, 0), 1, (1, 0), 'feliz', 'cerrado', 0, [(CORAZON, 33, 9)])]]
TINA = "uIIIIIIIIIIIIIIIIIIIIIIIu\n.jjjjjjjjjjjjjjjjjjjjjjj.\n.jjjjjjjjjjjjjjjjjjjjjjj.\n.IjjjjjjjjjjjjjjjjjjjjjI.\n..IIIIIIIIIIIIIIIIIIIII..\n...ii...............ii..."
ESPUMA = "..uu...uuu...uu...uu.\n.uuuu.uuZuu.uuuu.uuZu\nuuZuuuuuuuuuuuZuuuuuu"; BURBUJA = [".Z.\nZ.u\n.Z.", "Z"]
C['bano'] = [dict(ojo=o, pico=p, cuerpo=c, ala=a, ladeo=l, fx=[(TINA, 6, 28), (ESPUMA, 8+k % 2, 25), (".uu.\nuuuu", 20, 11+c), (BURBUJA[k % 2], [2, 35, 4, 33, 1, 36, 3, 34][k], [20, 17, 12, 9, 15, 12, 7, 4][k]), (BURBUJA[(k+1) % 2], [34, 3, 36, 2, 33, 4, 35, 1][k], [22, 9, 18, 5, 20, 8, 15, 11][k])]) for k, (o, p, c, a, l) in enumerate(
  [('feliz', 'cerrado', 0, 'abajo', 0), ('feliz', 'cerrado', 1, 'media', 1), ('cerrado', 'cerrado', 1, 'arriba', 1), ('feliz', 'abierto', 0, 'media', 0), ('feliz', 'cerrado', 0, 'abajo', 0), ('cerrado', 'cerrado', 1, 'media', -1), ('feliz', 'abierto', 1, 'arriba', -1), ('feliz', 'cerrado', 0, 'media', 0)])]
PELOTA = ".RRR.\nRsRaa\nRRaaa\nRaaaA\n.aAA."
C['juega'] = [dict(ojo=o, pico=p, cuerpo=c, alto=h, cabeza=cb, patas=q, ala=a, cola=t, fx=[(PELOTA, x, y)]) for o, p, c, h, cb, q, a, t, x, y in
  [('normal', 'cerrado', 1, 0, (0, 0), 'normal', 'abajo', (0, 0), 34, 12), ('normal', 'cerrado', 2, 0, (1, 1), 'normal', 'abajo', (1, -1), 32, 20), ('feliz', 'abierto', 0, 2, (1, 0), 'salto', 'media', (0, 0), 30, 9), ('feliz', 'abierto', 0, 3, (0, 0), 'salto', 'arriba', (0, 1), 31, 2),
   ('normal', 'cerrado', 0, 0, (0, 0), 'normal', 'abajo', (0, 0), 33, 0), ('normal', 'cerrado', 0, 0, (0, 0), 'paso1', 'abajo', (1, 0), 34, 7), ('feliz', 'cerrado', 1, 0, (1, 1), 'normal', 'media', (1, -1), 34, 28), ('feliz', 'cerrado', 0, 0, (0, 0), 'normal', 'abajo', (0, 0), 35, 22)]]
# Tareas: ordena cajas, pinta carátulas, mira con lupa y escucha con audífonos
CAJA = "GGGGGGGG\nGxGGHGGG\nGGGaaGGG\nGGGaaGGH\nHHHHHHHH"
C['ordena'] = [dict(ojo=o, pico='abierto' if ca else 'cerrado', cabeza=h, cuerpo=c, patas=q, cola=t, ala=a, fx=[(CAJA, 32, y) for y in pila]+([(CAJA, 27+h[0], 20+h[1])] if ca else [])) for o, ca, h, c, q, t, a, pila in
  [('normal', 1, (0, 0), 0, 'paso1', (0, 0), 'media', []), ('normal', 1, (1, 1), 1, 'normal', (1, -1), 'media', []), ('normal', 1, (2, 6), 2, 'normal', (1, -2), 'abajo', []), ('feliz', 0, (0, 0), 0, 'normal', (0, 0), 'abajo', [28]),
   ('normal', 1, (0, -1), 0, 'paso2', (0, 0), 'media', [28]), ('normal', 1, (2, 2), 0, 'normal', (1, -1), 'media', [28]), ('feliz', 0, (0, 0), 1, 'normal', (0, 0), 'abajo', [28, 23]), ('feliz', 0, (0, 0), 0, 'normal', (1, 0), 'arriba', [28, 23])]]
def ATRIL(n):
    m = [list("HHHHHHHHH")] + [list("HuuuuuuuH") for _ in range(7)] + [list("HHHHHHHHH")] + [list(".H.....H."), list("H.......H"), list("H.......H")]
    dib = ["PPPPPPP", "PPaaaPP", "PPaaaPP", "PPPPPPP", "RRPPPRR", "RRRRRRR", "RRRRRRR"]
    for i, (y, x) in enumerate([(y, x) for y in range(7) for x in range(7)]):
        if i < n: m[y+1][x+1] = dib[y][x]
    return '\n'.join(''.join(f) for f in m)
PINCEL = [("HHHHa", 20, 8, 'cabeza')]
C['pinta'] = [dict(lleva=PINCEL, ojo=o, cabeza=h, cuerpo=c, cola=t, fx=[(ATRIL(n), 31, 22)]+f) for o, h, c, t, n, f in
  [('normal', (0, 0), 0, (0, 0), 7, []), ('normal', (1, 3), 1, (1, -1), 14, []), ('normal', (0, 1), 0, (0, 0), 21, []), ('normal', (1, 4), 1, (1, -1), 28, []), ('normal', (0, 2), 0, (0, 0), 35, []), ('normal', (1, 5), 1, (1, -1), 42, []), ('feliz', (-1, 0), 0, (0, 0), 49, [(CHISPA, 34, 17)]), ('feliz', (0, 0), 1, (1, 0), 49, [(CHISPA, 31, 18)])]]
LUPA = "..aaa..\n.aZZZa.\naZuZZZa\naZZZZZa\naZZZZZa\n.aZZZa.\n..aaa..\n...H...\n...H..."; FICHA = ["uuuuuuuu\nuKKKKuuu\nuuuuuuuu\nuiiiiiuu\nuuuuuuuu\nuiiiuuuu\nuuuuuuuu", "uuuuuuuu\nuKKKKuuu\nuuuuuuuu\nuiiiiivu\nuuuuuuvv\nuiiiuuuu\nuuuuuuuu"]
C['lupa'] = [dict(ojo=o, cabeza=h, cuerpo=c, ladeo=l, cola=(k % 2, 0), fx=[(FICHA[k > 5], 31, 26), (LUPA, x, y)]) for k, (o, h, c, l, x, y) in enumerate(
  [('normal', (0, 1), 0, 0, 27, 16), ('normal', (1, 2), 1, 0, 28, 18), ('normal', (1, 3), 1, 0, 30, 20), ('normal', (2, 3), 1, 0, 32, 20), ('arriba', (1, 2), 1, 0, 31, 22), ('pestaneo', (1, 2), 1, 0, 29, 21), ('feliz', (0, 0), 0, 0, 30, 15), ('feliz', (0, 0), 1, 0, 30, 14)])]
CASCO = list(ROPA['audifonos'])
def ONDA(k): return '\n'.join(''.join('av'[(x//2) % 2] if x % 2 == 0 and 9-y <= [2, 5, 8, 4, 7, 3][(x//2+k) % 6] else '.' for x in range(11)) for y in range(1, 9))
C['escucha'] = [dict(lleva=CASCO, ojo='cerrado' if k % 4 else 'normal', cabeza=(0, k % 2), cuerpo=k % 2, cola=(k % 2, 0), fx=[(ONDA(k), 29, 25)]+([(NOTA, 32+k % 2, 16-k)] if k > 2 else [])) for k in range(8)]
# Regalona: el baile que solo hace si la cuidas bien. Corona de flores, saltos y corazones.
FLORES = [("..D...a..D.\n.DaD.aDaDaD\nmmDmmmamDmm.", 6, -1, 'cabeza')]
C['regalon'] = [dict(lleva=FLORES, ojo='feliz', alto=h, cuerpo=c, ala=a, patas=q, pico=p, gira=g, ladeo=l, cola=(-1, 1) if k % 2 else (1, 0), fx=[(CORAZON, [33, 2][g], 16-3*(k % 4)), (CORAZON, [1, 34][g], 9+2*(k % 4))] + ([(CHISPA, [34, 3][g], 24)] if h > 3 else [])) for k, (h, c, a, q, p, g, l) in enumerate(
  [(0, 2, 'abajo', 'normal', 'cerrado', 0, 0), (4, 0, 'arriba', 'salto', 'abierto', 0, 1), (5, 0, 'media', 'salto', 'cantando', 0, 0), (0, 1, 'arriba', 'paso1', 'cerrado', 0, -1),
   (0, 2, 'abajo', 'normal', 'cerrado', 1, 0), (4, 0, 'arriba', 'salto', 'abierto', 1, 1), (5, 0, 'media', 'salto', 'cantando', 1, 0), (0, 1, 'arriba', 'paso2', 'cerrado', 1, -1)])]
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
GRIETA.append(GRIETA[2][:5])  # la cuarta es un paso entre la primera y la segunda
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
    x, y, m = {'normal': (12, 5, "eE\nEE"), 'pestaneo': (12, 6, "EE"), 'feliz': (11, 5, ".EE.\nE..E"), 'cerrado': (11, 5, "E..E\n.EE.")}[ojo]; pon(im, m, x0+x, y0+y+abajo)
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

def crias():
    HOJA = {}
    HOJA['huevo'] = [huevo(), huevo(), huevo(ladeo=1), huevo(), huevo(ladeo=-1), huevo(), huevo(), huevo(fx=[(CHISPA, 28, 17)])]
    HOJA['huevo-musica'] = [huevo(ladeo=l, alto=a, fx=f) for l, a, f in [(2, 0, [(NOTA, 32, 14)]), (0, 1, [(NOTA, 33, 12)]), (-2, 0, [(NOTA, 33, 10)]), (0, 1, [(NOTA, 34, 8)]), (2, 0, [(NOTA, 4, 13)]), (0, 1, [(NOTA, 3, 11)]), (-2, 0, [(NOTA, 3, 9)]), (0, 1, [(NOTA, 2, 7)])]]
    for n, g in enumerate([1, 4, 2, 3], 1):  # una grieta más por cada canción
        HOJA[f'huevo-{n}'] = [huevo(g=g, ladeo=l, dx=d, fx=f) for l, d, f in [(0, 0, ()), (1, 0, [(NOTA, 32, 14)]), (0, 0, [(NOTA, 33, 11)]), (-1, 0, [(NOTA, 33, 8)]), (0, 0, ()), (0, int(n > 2), ()), (0, -int(n > 2), ()), (0, 0, ())]]
    HOJA['nace'] = [nacer(k) for k in range(8)]
    HOJA['polluelo'] = [polluelo(), polluelo(), polluelo(abajo=1), polluelo(abajo=1, ojo='pestaneo'), polluelo(), polluelo(pico=1), polluelo(), polluelo(ladeo=1)]
    HOJA['polluelo-musica'] = [polluelo(ojo='feliz', abajo=1), polluelo(ojo='feliz', alto=3, ala=1, pico=1, fx=[(NOTA, 32, 12)]), polluelo(ojo='feliz', alto=4, ala=1, pico=1, fx=[(NOTA, 33, 10)]), polluelo(ojo='feliz', alto=1, fx=[(NOTA, 33, 8)]),
      polluelo(ojo='feliz', abajo=1, gira=True), polluelo(ojo='feliz', alto=3, ala=1, pico=1, gira=True, fx=[(NOTA, 3, 12)]), polluelo(ojo='feliz', alto=4, ala=1, pico=1, gira=True, fx=[(NOTA, 3, 10)]), polluelo(ojo='feliz', alto=1, gira=True, fx=[(NOTA, 2, 8)])]
    HOJA['volanton'] = [volanton(), volanton(), volanton(abajo=1), volanton(abajo=1, ojo='pestaneo'), volanton(), volanton(ala=1, alto=1), volanton(ala=0, alto=1), volanton(ala=1)]
    HOJA['volanton-musica'] = [volanton(ojo='feliz', patas=p, abajo=b, ala=a, gira=g, pico=q, fx=f) for p, b, a, g, q, f in
      [(1, 0, 1, 0, 1, [(NOTA, 32, 12)]), (0, 1, 0, 0, 0, [(NOTA, 33, 10)]), (2, 0, 1, 0, 1, [(NOTA, 33, 8)]), (0, 1, 0, 0, 0, ()), (1, 0, 1, 1, 1, [(NOTA, 3, 12)]), (0, 1, 0, 1, 0, [(NOTA, 3, 10)]), (2, 0, 1, 1, 1, [(NOTA, 2, 8)]), (0, 1, 0, 1, 0, ())]]
    HOJA.update(bailes_de_cria())
    return HOJA
# ---------- Los bailes de las crías: cuatro familias de música, además de su salto de siempre ----------
OLLA = ["jjjjjjj\n.IIIII.\n.IjIII.\n.IIIII.\n..III..", "ZZZZZZZ\n.IIIII.\n.IjIII.\n.IIIII.\n..III.."]  # quieta y al golpearla
HOJITA = ["vv.\n.Vv", ".vv\nvV."]
def bailes_de_cria():
    """Los dos bailan lo mismo, cada uno con su cuerpo. Cada baile trae un juguete y un paso propio."""
    H_ = {}
    for quien, baila in (('polluelo', polluelo), ('volanton', volanton)):
        joven = quien == 'volanton'; p = lambda a, b: a if joven else b
        # Rock: toca una olla como si fuera un tambor, cabeceando.
        H_[f'{quien}-rock'] = [baila(ojo='feliz' if k % 4 == 1 else 'normal', abajo=[0, 2, 0, 2, 0, 2, 0, 1][k], ala=(k+1) % 2, pico=int(k in (1, 5)), ladeo=[0, 1, 0, 1, 0, 1, 0, 0][k], alto=[0, 0, 0, 0, 0, 0, 3, 0][k], patas=p([0, 1][k == 6], 1),
          fx=[(OLLA[k % 2], 29, 28)]+([(CHISPA, 34, 24), (RAYO, 3, [8, 12][k % 4 == 3])] if k % 2 else [])) for k in range(8)]
        # Ritmo (rap, urbano): se balancea de lado a lado junto a la radio.
        H_[f'{quien}-ritmo'] = [baila(ojo=['normal', 'normal', 'pestaneo', 'normal'][k % 4], abajo=[0, 1, 2, 1][k % 4], ladeo=[-2, -3, 0, 2, 3, 2, 0, -1][k], ala=int(k in (1, 4)), patas=p([1, 1, 0, 2, 2, 2, 0, 1][k], 1),
          fx=[(RADIO[k % 2], 31, 27)]+[(NOTA, [5, 4, 3, 2][k % 4], [14, 11, 8, 5][k % 4])]) for k in range(8)]
        # Fiesta (electrónica, disco, funk, ska, anime): da vueltas sobre una pista que se prende.
        H_[f'{quien}-fiesta'] = [baila(ojo='feliz', gira=bool(k//2 % 2), abajo=[1, 0][k % 2], alto=[0, 2][k % 2], ala=k % 2, pico=int(k % 4 == 3), patas=p([0, 1, 0, 2][k % 4], 1),
          fx=[(PISTA(k), 0, 33)]+[("ZZ\nZZ".replace('Z', c), x, y) for i, (x, y, c) in enumerate(LUCES) if (i+k//2) % 2]) for k in range(8)]
        # Calma (jazz, clásica, romántica, tranquila): se mece con los ojos cerrados mientras caen hojas.
        H_[f'{quien}-calma'] = [baila(ojo='cerrado', ladeo=[0, 1, 2, 1, 0, -1, -2, -1][k], abajo=[1, 1, 0, 1, 1, 1, 0, 1][k], patas=p(0, 1),
          fx=[(HOJITA[k//2 % 2], 33+[0, 1, 1, 0, 0, -1, -1, 0][k], (4*k) % 32), (HOJITA[(k//2+1) % 2], 3+[0, -1, -1, 0, 0, 1, 1, 0][k], (4*k+16) % 32)]) for k in range(8)]
    return H_
# ---------- Concepción: rock chileno, rocanrol de bar y rock indie chileno ----------
CAMPANIL = """
...QQ...
..QuuW..
.QuuuuW.
.QuuuuW.
QuuuuuuW
.QKuuKW.
.QKuuKW.
.QKuuKW.
QQuuuuWW
.QuKKuW.
.QKaaKW.
.QKaaKW.
.QuKKuW.
.QuuuuW.
.QuKKuW.
.QuKKuW.
.QuuuuW.
.QuKKuW.
.QuKKuW.
.QuuuuW.
.QuKKuW.
.QuKKuW.
.QuuuuW.
.QuKKuW.
.QKKKKW.
.QKKKKW.
QQKKKKWW"""
def LLUVIA(k, gotas, m="j\nI", paso=5): return [(m, x, (y+paso*k) % 40-3) for x, y in gotas]
def RIO(k): return [(''.join('IjIIZIIj'[(x+k*v) % 8] for x in range(40)), 0, y) for y, v in ((32, 1), (33, -1))]
CHARCO = ["....II....IjI.....III......II....IjI....", "...IjjI....I.....IjjjI....IjI.....I....."]
CHAQUETA = [("..iiiiIii.....\n.iiIiiiiIi....\niiiIiiiiiIiuI.\niiiiIiiiiiIIi.\n.iiiiiiiiiaii.\n..iiiiiiiiii..\n...iiiiiiai...", 2, 9, 'cuerpo')]
ELECTRICA = [("...................aK\n.................KKKa\n................KKK..\n..............HHa....\n............HHa......\n..R.......HHa........\n.RsRR.RSHHa..........\n.RsRRRuuRR...........\n..RRuuKuRS...........\n..RRKuuRRRS..........\n.RRRuuKRRRRS.........\n.RRaRRRRRRS..........\n..SSRRSSS............", 5, 6, 'cuerpo')]
JOPO = [(".........KKKK...\n.......KKIIIKKK.\n......KKIKKKIIKK\n.....KKIKKKKKKIK\n....KKIKKK..KKKK\n...KKKKKK....KK.\n..KKKKK.........\n..KKKK..........\n..KKnK..........\n...KnK..........\n....nK..........\n....KK..........", 5, -4, "cabeza")]
PANUELO = [("RRRRRRRR\n.sRRsRS.\n...RS...\n..RS....", 10, 9, 'cuerpo')]
CONTRABAJO = [("....KK..\n...aKKa.\n....KK..\n...aKKa.\n....Ku..\n....Ku..\n....Ku..\n....Ku..\n....Ku..\n...kKuO.\n..kOKuOS\n..kOKuOS\n.kOOKuOOS\n.kOKKuKOS\n..OKKuKS.\n..OOKuOS.\n.kOKKuKOS\nkOOKKuKOOS\nkOOOuuOOOS\nkOOOOaOOOS\n.OOOOaOOS.\n..SSSSSS..\n.....K....", 20, -3, "cuerpo")]
CHASQUILLA = [('...KKKKKK...\n.KKnnKnnnKK.\nKnnKnnnKnnnK\nKnKnnnKnnKnn\nKnKnnKnnnKnK\nKnKnKnnKnnKn\nKnK.KnK.Kn.K\nKnK..K...K..\n.nK.........\n.K..........', 7, -1, 'cabeza')]
CHALECO = [("..vvvvvvvv....\n.VuVuVuVuVuV..\nuVuVuVuVuVuVuV\naaaaaaaaaaaaaa\n.RaRaRaRaRaRa.\n.aaaaaaaaaaaa.\n..VuVuVuVuV...", 2, 9, 'cuerpo')]
ACUSTICA = [(ROPA['guitarra'][0][0], 4, 9, 'cuerpo')]
PULSA = [('nn...\n.nNnn\n...nN', 15, 12, 'cuerpo'), ('nn..\n.nNn\n..Nn\n...n', 15, 12, 'cuerpo')]
RASGA = [("..nn\n.nNn\nnNn.", 10, 11, 'cuerpo'), ("..nn\n..Nn\n.nN.\n.nn.", 10, 12, 'cuerpo')]
MANOS = PULSA + RASGA + SLAP  # las perras las llevan de su color
G1 = [(3, 2), (12, 21), (20, 9), (27, 30), (34, 15), (38, 34), (8, 36), (31, 1)]; G2 = [(1, 12), (15, 33), (24, 3), (36, 24)]
C['rock-chileno'] = [dict(lleva=CHAQUETA+ELECTRICA+[RASGA[k % 2]], cabeza=h, cuerpo=c, patas=q, ojo=o, pico=p, ladeo=l, cola=t,
  fondo=LLUVIA(k, G1)+[(CAMPANIL, 0, 7), (CHARCO[k//2 % 2], 0, 33)], fx=LLUVIA(k, G2, "Z\nj")+f) for k, (h, c, q, o, p, l, t, f) in enumerate(
  [((0, 0), 0, 'normal', 'rudo', 'cerrado', 0, (0, 0), []), ((1, 2), 1, 'paso1', 'rudo', 'cerrado', 0, (-1, 1), []), ((0, 0), 0, 'normal', 'rudo', 'abierto', 0, (0, 0), [(RAYO, 34, 5)]), ((1, 2), 1, 'paso1', 'rudo', 'cerrado', 0, (-1, 1), []),
   ((-1, 0), 0, 'normal', 'feliz', 'cantando', -1, (0, 0), []), ((0, 2), 1, 'paso1', 'rudo', 'abierto', -1, (-1, 1), []), ((-1, 0), 0, 'normal', 'feliz', 'cantando', -1, (0, 0), [(RAYO, 34, 5)]), ((1, 2), 1, 'paso1', 'rudo', 'cerrado', 0, (-1, 1), [])])]
TABLAS = "GGGGHGGGGGGHGGGGGHGGGGGGGHGGGGHGGGGGGHGG"
C['rocanrol'] = [dict(lleva=PANUELO+JOPO+CONTRABAJO+([] if a == 'arriba' else [PULSA[k % 2]]), ala=a, patas=q, cuerpo=c, ladeo=l, ojo=o, pico=p, cabeza=h, cola=(0, 0),
  fondo=[(TABLAS, 0, 33)], fx=([(PAN[k % 4], x, y)] if a == 'arriba' else [])+f) for k, (a, q, c, l, o, p, h, x, y, f) in enumerate(
  [('abajo', 'normal', 0, 0, 'medio', 'cerrado', (0, 0), 0, 0, []), ('media', 'paso1', 1, 0, 'medio', 'cerrado', (0, 1), 0, 0, [(NOTA, 34, 3)]), ('abajo', 'normal', 0, 1, 'medio', 'abierto', (0, 0), 0, 0, []), ('media', 'paso2', 1, 1, 'medio', 'cerrado', (0, 1), 0, 0, [(NOTA, 35, 1)]),
   ('arriba', 'paso1', 0, 0, 'feliz', 'cantando', (0, 0), 5, 11, []), ('arriba', 'normal', 1, 0, 'feliz', 'abierto', (0, 1), 3, 9, []), ('arriba', 'paso2', 0, -1, 'feliz', 'cantando', (0, 0), 6, 8, []), ('arriba', 'normal', 1, 0, 'feliz', 'cerrado', (0, 1), 4, 12, [])])]
C['rock-indie'] = [dict(lleva=CHALECO+CHASQUILLA+ACUSTICA+[RASGA[k//2 % 2]], ojo='cerrado', cabeza=(0, [0, 0, 1, 1, 0, 0, 1, 1][k]), ladeo=[0, 1, 1, 0, 0, -1, -1, 0][k], cuerpo=[0, 0, 1, 1, 0, 0, 1, 1][k], cola=(-1, 1),
  fondo=LLUVIA(k, G1)+RIO(k), fx=LLUVIA(k, G2, "Z\nj")) for k in range(8)]
CONCE = ['rock-chileno', 'rocanrol', 'rock-indie']

# ---------- Rock argentino: recital en la cancha (Martin, 30-12-2026) ----------
PILUSO = [("....iiiiii....\n...iIIiiiii...\n...uuuuuuuW...\n...uuuuuuuW...\n...iiiiiiii...\n..iIIiiiiiii..\n.iIiiIiiIiiIi.", 5, -4, 'cabeza')]
ONDA8 = [0, 1, 1, 1, 0, -1, -1, -1]
def TRAPO(k):
    """El trapo colgado al fondo, columna por columna para que flamee. El sol va al medio."""
    sol = {13: ".aa.", 14: "aaaa", 15: "aaaa", 16: ".aa."}
    return [("j" + ("jj" if ONDA8[(x//2+k) % 8] < 0 else "ZZ") + (sol.get(x, "....").replace('.', 'q' if ONDA8[(x//2+k) % 8] < 0 else 'u')) + ("jj" if ONDA8[(x//2+k) % 8] < 0 else "ZZ") + "I", x+5, 1+ONDA8[(x//2+k) % 8]) for x in range(30)]
def TRAPO_PIEZAS(k): return [('\n'.join(m), x, y) for m, x, y in TRAPO(k)]
PUBLICO = [(-1, 0, 1), (5, 1, 0), (10, 0, 0), (15, 1, 1), (20, 0, 0), (25, 1, 0), (30, 0, 1), (35, 1, 1)]  # x, a qué tiempo salta, si alza el brazo
def GENTE(k): return [(m.replace('i', 'I') if n % 2 else m, x, 25+n % 2*2-(2 if (k//2) % 2 == t else 0)) for n, (x, t, b) in enumerate(PUBLICO)
  for m in [("....i\n....i\n.ii.i\niiiii\n.iii.\niiiii\niiiii\niiiii\niiiii" if b else ".....\n.....\n.ii..\niiii.\n.ii..\niiii.\niiiii\niiiii\niiiii")]]
PAPELES = [(3, 2, 'u'), (9, 11, 'Z'), (14, 6, 'a'), (22, 14, 'u'), (27, 3, 'Z'), (32, 9, 'u'), (37, 0, 'a'), (18, 1, 'u')]
def PAPELITOS(k): return [(m, x+[0, 1, 1, 0, 0, -1, -1, 0][(k+x) % 8], (y+2*k) % 16+16*j) for x, y, m in PAPELES for j in (0, 1)]
C['rock-argentino'] = [dict(lleva=PILUSO, ala=a, alto=h, cuerpo=c, ladeo=l, patas=q, ojo='feliz', pico=p, cabeza=(0, 0), cola=t,
  fondo=TRAPO_PIEZAS(k)+GENTE(k), fx=PAPELITOS(k)) for k, (a, h, c, l, q, p, t) in enumerate(
  [('media', 0, 2, 1, 'normal', 'cerrado', (0, 0)), ('arriba', 3, 0, 2, 'abiertas', 'abierto', (-1, 1)), ('arriba', 5, 0, 3, 'abiertas', 'cantando', (-1, 2)), ('arriba', 2, 0, 2, 'abiertas', 'cantando', (0, 1)),
   ('media', 0, 2, -1, 'normal', 'cerrado', (0, 0)), ('arriba', 3, 0, -2, 'abiertas', 'abierto', (-1, 1)), ('arriba', 5, 0, -3, 'abiertas', 'cantando', (-1, 2)), ('arriba', 2, 0, -2, 'abiertas', 'cantando', (0, 1))])]

# ---------- Grunge: melena en la cara, franela y la guitarra colgada muy abajo ----------
def MECHONES(largo, x, y):
    """La melena, mechón por mechón: largo = hasta qué fila cae cada columna."""
    arriba = [4, 2, 1, 1, 0, 0, 0, 0, 0, 1, 1, 2, 4]
    col = lambda c, f: '.' if f < arriba[c] or f > largo[c] else 'x' if f == arriba[c]+1 and 3 <= c <= 5 else 'GHTGGHGTHGHTG'[c] if f > arriba[c]+1 else 'G'
    return [('\n'.join(''.join(col(c, f) for c in range(13)) for f in range(max(largo)+1)), x, y, 'cabeza')]
MELENA = MECHONES([10, 13, 12, 13, 11, 8, 4, 3, 5, 8, 6, 4, 6], 5, -1)
MELENA_ABAJO = MECHONES([6, 8, 7, 9, 10, 9, 12, 11, 14, 12, 14, 13, 11], 6, -1)
FRANELA = ROPA['franela']
BAJA = [("................jI.\n..............IIIj.\n.............HH....\n...........HHj.....\n..jj.....HH........\n.jZZj.jHHj.........\n.jZuuuHHj..........\n..jZKuuKZj.........\n..jZuKuZZZj........\n..jZZZZZZj.........\n...jjjjjj..........", 4, 10, 'cuerpo')]
RASGA_BAJO = [(m, x-1, y+4, d) for m, x, y, d in RASGA]
AGUJA = "....j....\n....j....\n....j....\n...jZj...\n..jZZZI..\njZZZZZZZI\n.IaaaaaI.\n..IjjjI..\n...jZI...\n...jZI...\n...jZI...\n...jZI...\n...jZI...\n...jZI...\n...jZI...\n..jIZjI..\n..jIZjI..\n..jIZjI..\n..j.Z.I..\n..j.Z.I..\n.jj.Z.II.\n.j..Z..I.\n.j..Z..I.\njj..Z..II"
def GRUNGE(fondo, fx): return [dict(lleva=FRANELA+BAJA+[RASGA_BAJO[(k//2) % 2]]+(MELENA_ABAJO if h[1] >= 2 else MELENA), cabeza=h, cuerpo=c, ladeo=l, patas='abiertas', ojo='cerrado', pico=p, cola=(-1, 1+c//2),
  fondo=fondo(k), fx=fx(k)) for k, (h, c, l, p) in enumerate(
  [((0, 0), 0, 0, 'cerrado'), ((1, 2), 1, 0, 'cerrado'), ((2, 4), 2, 1, 'cerrado'), ((2, 4), 2, 1, 'cerrado'), ((1, 2), 1, 0, 'cerrado'), ((0, 0), 0, 0, 'abierto'), ((-1, -1), 0, -1, 'cantando'), ((-1, -1), 0, -1, 'cantando')])]
C['grunge'] = GRUNGE(lambda k: LLUVIA(k, G1)+[(AGUJA, 0, 9), (CHARCO[k//2 % 2], 0, 33)], lambda k: LLUVIA(k, G2, "Z\nj"))
ROCK_NUEVO = ['rock-argentino', 'grunge']

HOJA = {k: [adulto(**f) for f in v] for k, v in C.items()}
HOJA.update(crias())
DE_CRIA = [f'{q}-{b}' for q in ('polluelo', 'volanton') for b in ('rock', 'ritmo', 'fiesta', 'calma')]
HOJA.update({k: HOJA.pop(k) for k in CONCE+DE_CRIA+ROCK_NUEVO})  # al final, para no correr las filas de antes
FILAS = list(HOJA)
MS = dict(**{'rock-argentino': 1280, 'grunge': 2000, 'rock-chileno': 1280, 'rocanrol': 1280, 'rock-indie': 2560}, quieto=3600, habla=1300, duerme=4000, celebra=880, punk=720, tranquila=3600, bailable=1300, folclor=1500, rap=1500, urbano=1280, electronica=1400, metal=900, funk=1150, disco=1050, ska=1150, vuela=900, come=2200, bano=2400, juega=1500, ordena=2600, pinta=3000, lupa=3000, escucha=2000, jazz=3000, clasica=3000, anime=1200, romantica=3200, busca=1500, duda=2400, carino=1500, regalon=1300,
          huevo=3200, nace=2400, polluelo=2800, volanton=2800, **{f'huevo-{n}': 1800 for n in (1, 2, 3, 4)}, **{'huevo-musica': 1500, 'polluelo-musica': 1200, 'volanton-musica': 1300}, **{f'{q}-{b}': ms for q in ('polluelo', 'volanton') for b, ms in (('rock', 1000), ('ritmo', 1600), ('fiesta', 1150), ('calma', 3200))})

def guardar(cuadros, ruta, otros={}):
    """otros = colores que cambian respecto a COLOR (las formas adultas)."""
    tinta = {**RGBA, **{k: tuple(int(v[i:i+2], 16) for i in (1, 3, 5)) + (255,) for k, v in otros.items()}}
    im = Image.new('RGBA', (W*N, H*len(FILAS)))
    px = im.load()
    for f, fila in enumerate(FILAS):
        for c, cu in enumerate(cuadros.get(fila, [])):
            for y, x in zip(*np.nonzero(cu != '.')): px[c*W+int(x), f*H+int(y)] = tinta[str(cu[y, x])]
    im.save(ruta, optimize=True)
def main(sal):
    os.makedirs(sal, exist_ok=True)
    guardar(HOJA, f'{sal}/chucao.png')
    for f in FORMAS: guardar({k: [adulto(**c, forma=f) for c in v] for k, v in C.items()}, f'{sal}/{f}.png', FORMAS[f]['color'])
    for r in ROPA: guardar({k: [adulto(**f, ropa=r) for f in v] for k, v in C.items()}, f'{sal}/{r}.png')
if __name__ == '__main__': main(sys.argv[1])
