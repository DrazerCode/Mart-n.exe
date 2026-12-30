"""Mamerta y Bodoca, en píxel. Usan las mismas animaciones, accesorios y tamaño de hoja que el chucao (sprites.py):
la cabeza queda en el mismo lugar que la suya, y por eso todo lo que se le pone a él les calza a ellas.

    python3 perras.py <carpeta de salida>

Números = colores propios: 1 pelo, 2 luz, 3 sombra, 4 y 5 oreja, 6 nariz, 7 ropa, 8 espirales, 9 borde."""
import os, sys
import sprites as s
from sprites import pon, lienzo, sobre, correr, inclinar, espejo, OX, OY, SUELO, H, W, N
PELAJE = {
 'mamerta': {'1': '#DDB878', '2': '#F3DDAE', '3': '#B08A50', '4': '#C8924A', '5': '#9C6E32', '6': '#2A211C', '7': '#1F5A50', '8': '#EAF1E6', '9': '#0F2A26'},
 'bodoca': {'1': '#F0E7DA', '2': '#FFFCF5', '3': '#C8B49F', '4': '#F2CDB8', '5': '#B98867', '6': '#7A4A3A', '7': '#B8332B', '8': '#F8EEDF', '9': '#3A1512'}}
CABEZA = {'mamerta': """
.........22222........
.......221111122......
......2411111112......
.....444111111111.....
....4444111111111.....
....4445111111111.....
....4445111111122266..
....4445111111222266..
.....455111112222222..
......5.31111122222...
.........333111111....""", 'bodoca': """
.........2.222........
........22111122......
..2.2...21111112......
.22242221111111112....
..2444421111111112....
...22444111111111.....
....2..11111551122266.
........1111111122266.
........3111111222222.
.........311111122222.
..........33111111...."""}
TRONCO = {'mamerta': """
.
.
.
.
.
.
.
.
.
....7777779911111.....
..1178877787991111....
.111787787877991111...
.111778877788799111...
.111787787877899111...
.311778877788799111...
.311777777777799113...
..33311111111331133...""", 'bodoca': """
.
.
.
.
.
.
.
.
.
....7787779911111.....
...78877788799111.....
.1178778778779911.....
.1177887788779911.....
.1178778778779911.....
.3117887788779911.....
..399999999999113.....
...33111133331133....."""}
PATAS = {'normal': "11.33....11.33\n11.33....11.33\n21.33....21.33\n222333...222333", 'paso1': "11..33...11.33\n11..33...1133.\n21...33..2133.\n222..333.22333", 'paso2': ".1133....11..33\n.1133....11..33\n.2133...21...33\n.22333..222..333",
 'salto': ".11.33...11.33\n11.33.....11.33\n22.33......22.33", 'abiertas': "11...33..11..33\n11...33..11...33\n21...33..21...33\n222..333.222..333"}
PATA_ALA = {'arriba': (15, 9, "....22\n...112\n..111.\n1111..\n111..."), 'media': (15, 12, "...22\n11112\n1111.")}
COLA = {'mamerta': "..222...\n.21112..\n.21111..\n..3111..\n...3111.\n....3111", 'bodoca': "2.2.....\n.2222...\n221122..\n.2.1112.\n..231111\n....3311"}
HOCICO = {'cerrado': (16, 9, "555"), 'abierto': (15, 9, "KKKK\n.Kss\n..ss"), 'cantando': (14, 9, "KKKKK\nKKsss\n.Ksss\n..KK.")}
OJOS = {**s.OJOS, 'normal': (14, 4, "eK\nKK"), 'pestaneo': (14, 5, "KK")}
CASCO = [("...TTTT...\n.tTTTTTTt.\ntttttttttt", 8, -1, 'cabeza')]
PATITA = lambda m: m.replace('n', '3').replace('N', '1')
BAJA_HOCICO = lambda piezas: [(PATITA(m), x, y, d) if any(m is q[0] for q in s.MANOS) else (m, x+1, y+2, d) if any((m, x, y, d) == q for q in s.ROSA+s.SAXO+s.PINCEL) else (m, x, y, d) for m, x, y, d in piezas]

# Lo que se toca con la boca va a la altura del hocico, y no del pico.
AL_HOCICO = lambda ropa, dx=1, dy=2: [(m, x+dx-2*(ropa == 'zampona'), y+dy, d) if ropa in ('trompeta', 'zampona') and d == 'cabeza' else (m, x, y, d) for m, x, y, d in s.ROPA[ropa]]

def perra(quien, ojo='normal', pico='cerrado', ala='abajo', patas='normal', cola=(0, 0), cabeza=(0, 0), cuerpo=0, alto=0, ladeo=0, gira=False, fx=(), lleva=(), ropa=None, forma=None, fondo=()):
    """Igual que sprites.adulto, con los mismos nombres: ala = la pata de adelante; pico = el hocico."""
    def capa(m, dx=0, dy=0): return pon(lienzo(), m, OX+dx, OY+dy)
    b = cuerpo; hx, hy = cabeza
    pegado = lambda piezas: [capa(m, dx+(hx if d == 'cabeza' else 0), dy+b+(hy if d == 'cabeza' else 0)) for m, dx, dy, d in piezas]
    if ropa is not None:
        r = lienzo()
        if lleva and s.SITIO[ropa] in s.ocupa(lleva): return r
        if ropa in s.MANO_DE and cabeza[1] >= 4: return r  # come o baja la cabeza: lo deja a un lado
        r = sobre(r, *pegado(AL_HOCICO(ropa)))
        if ropa == 'guitarra': r = sobre(r, capa("..11\n.112\n22..", 9, 11+b+(ala == 'media')))
        if ropa in s.MANO_DE: m, dx, dy = s.MANO_DE[ropa]; r = sobre(r, capa(m.replace('n', '1').replace('N', '2'), dx, dy+b))
    else:
        x, y, m = OJOS[ojo]; m = m.replace('e', '6') if quien == 'bodoca' and ojo == 'normal' else m; px, py, pm = HOCICO[pico]
        rasgo = [q for q in (s.FORMAS[forma]['rasgo'] if forma else ()) if q[3] == 'cabeza'] + (CASCO if forma == 'guardian' else [])
        partes = [capa(COLA[quien], -5+cola[0], 5+cola[1]+b), capa(PATAS[patas], 2, 16), capa(TRONCO[quien], 0, b)]
        if ala in PATA_ALA: ax, ay, am = PATA_ALA[ala]; partes.append(capa(am, ax, ay+b))
        ojera = [capa("5", 13+hx, 6+hy+b)] if quien == 'bodoca' and ojo in ('normal', 'arriba', 'duda') else []
        r = sobre(*partes, capa(CABEZA[quien], hx, hy+b), *ojera, capa(m, x+hx, y+hy+b), capa(pm, px+hx, py+hy+b), *pegado(rasgo), *pegado(BAJA_HOCICO(lleva)))
    if ladeo: r = inclinar(r, ladeo, SUELO)
    if alto: r = correr(r, 0, -alto)
    if gira: r = espejo(r)
    if ropa is None: r = s.con_fondo(r, fondo, fx)
    return r

# ---------- Las crías ----------
CACHORRA = {'mamerta': """
.....2222.......
...22111122.....
..4411111112....
.444111111111...
.445111111111...
.445111111122266
.44511111112226.
..4551111122222.
...333111111133.
...111111111....
...1111122211...
...3111122213...""", 'bodoca': """
.....2.22.......
2.2.2111122.....
.22211111112....
2444111111111...
.244411111111...
..22111111112266
.....1111111226.
.....3111122222.
....33111111133.
...111111111....
...1111122211...
...3111122213..."""}
def cachorra(quien, ojo='normal', pico=0, ala=0, alto=0, abajo=0, ladeo=0, patas=1, gira=False, fx=(), x0=12, y0=None):
    y0 = SUELO-14 if y0 is None else y0
    im = lienzo()
    pon(im, ["2.\n12\n.1", "22.\n.12\n..1"][ala], x0, y0+8+abajo)
    if patas: pon(im, "11.33.11.33\n22.33.22.33", x0+2, y0+12)
    pon(im, CACHORRA[quien], x0, y0+abajo)
    x, y, m = {'normal': (9, 3, "eK\nKK\nKK"), 'pestaneo': (9, 5, "KK"), 'feliz': (8, 4, ".EE.\nE..E"), 'cerrado': (8, 4, "E..E\n.EE.")}[ojo]; m = m.replace('e', '6') if quien == 'bodoca' else m; pon(im, m, x0+x, y0+y+abajo)
    pon(im, ["55", "KKK\n.ss"][pico], x0+12, y0+8+abajo)
    if ladeo: im = inclinar(im, ladeo, SUELO)
    if alto: im = correr(im, 0, -alto)
    if gira: im = espejo(im)
    for m, x, y in fx: im = pon(im, m, x, y)
    return im
JOVEN = {q: '\n'.join(f[:0]+f for f in t.split('\n')) for q, t in {'mamerta': """
.
.
.
.
.
.
.
.
.
......2111111111......
....2111111111111.....
...11111111111111.....
...11111111112211.....
...31111111112213.....
....33111133331133....""", 'bodoca': """
.
.
.
.
.
.
.
.
.
......221111111.......
....22111111111.......
...1111111111111......
...1111111111221......
...3111111111221......
....331113333113......"""}.items()}
def joven(quien, ojo='normal', pico=0, ala=0, alto=0, abajo=0, ladeo=0, patas=0, gira=False, fx=()):
    im = lienzo(); y0 = OY+3; x0 = OX
    pon(im, COLA[quien], x0-3+ala, y0+4-ala+abajo)
    pon(im, ["11.33...11.33\n11.33...11.33\n222333..222333", "11..33..1133\n11..33..1133\n222..33.22333", ".1133...11..33\n.1133...11..33\n.22333..222.333"][patas], x0+4, y0+14)
    pon(im, JOVEN[quien], x0, y0+abajo); pon(im, CABEZA[quien], x0, y0+abajo)
    x, y, m = OJOS[ojo]; m = m.replace('e', '6') if quien == 'bodoca' else m; pon(im, m, x0+x, y0+y+abajo)
    x, y, m = HOCICO[['cerrado', 'abierto'][pico]]; pon(im, m, x0+x, y0+y+abajo)
    if ladeo: im = inclinar(im, ladeo, SUELO)
    if alto: im = correr(im, 0, -alto)
    if gira: im = espejo(im)
    for m, x, y in fx: im = pon(im, m, x, y)
    return im

def hoja(quien):
    """Las mismas filas del chucao, con ella en vez de él."""
    p, v = s.polluelo, s.volanton
    h = {k: [perra(quien, **c) for c in x] for k, x in s.C.items()}
    s.polluelo = lambda **k: cachorra(quien, **k); s.volanton = lambda **k: joven(quien, **k)
    try: h.update(s.crias())
    finally: s.polluelo, s.volanton = p, v
    return h
def ropa_de(quien, forma):
    c = s.FORMAS[forma]['color']
    return {**PELAJE[quien], '7': c['b'], '8': c['T'], '9': c['n'], **{l: c[l] for l in 'tT'}}
def main(sal):
    os.makedirs(sal, exist_ok=True)
    for q in PELAJE:
        s.guardar(hoja(q), f'{sal}/{q}.png', PELAJE[q])
        for f in s.FORMAS: s.guardar({k: [perra(q, **c, forma=f) for c in x] for k, x in s.C.items()}, f'{sal}/{q}-{f}.png', ropa_de(q, f))
        for r in s.POR_MASCOTA: s.guardar({k: [perra(q, **c, ropa=r) for c in x] for k, x in s.C.items()}, f'{sal}/{q}-{r}.png', PELAJE[q])
if __name__ == '__main__': main(sys.argv[1])
